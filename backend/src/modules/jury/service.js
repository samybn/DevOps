import { TABLES, BUCKETS } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { creerUrlSignee, uploaderFichier } from '../../services/storage.js';
import { notifierSansBloquer } from '../../services/notifications.js';
import { enregistrerAudit } from '../../services/audit.js';
import { createHttpError } from '../../utils/httpError.js';
import { analyserPdf } from '../../utils/pdf.js';

export const MAX_RAPPORT_PDF_SIZE_BYTES = 15 * 1024 * 1024; // 15 Mo
const rapportAvis = ['FAVORABLE', 'DEFAVORABLE', 'RESERVES'];
const client = (c) => c || getSupabaseClient();

function gererErreurLectureCommission(error) {
    if (!error) return;
    if (error.code === '22P02') {
        throw createHttpError(400, 'Identifiant de commission invalide.');
    }
    throw createHttpError(500, 'Chargement de la commission impossible.');
}

export async function listerMesTheses(userId, supabaseClient) {
    const db = client(supabaseClient);
    const { data, error } = await db
        .from(TABLES.JURY_MEMBER)
        .select(
            'id,these_id,membre_id,nom_complet,qualite,rapport_statut,rapport_appreciation,rapport_url,rapport_signe,rapport_depose_le,these:these!jury_member_these_id_fkey(id,numero_dossier,titre,doctorant_id,doctorant:profile!theses_doctorant_id_fkey(nom,prenom,email),soutenance:soutenance!soutenances_these_id_fkey(id,date_soutenance,heure_debut,statut,salle:salle!soutenances_salle_id_fkey(numero,bloc,localisation)))'
        )
        .eq('membre_id', userId)
        .order('created_at', { ascending: false });
    if (error) {
        throw createHttpError(500, `Chargement des commissions impossible: ${error.message}`);
    }
    const rows = data || [];
    const theseIds = [...new Set(rows.map((r) => r.these_id))];
    let manuscrits = [];
    if (theseIds.length) {
        const res = await db
            .from(TABLES.MANUSCRIT)
            .select(
                'id,these_id,version,nom_fichier,chemin_stockage,sha256,nb_pages,created_at,statut,est_verrouille,date_fin_embargo'
            )
            .in('these_id', theseIds)
            .eq('statut', 'valide')
            .order('created_at', { ascending: false });
        if (res.error) throw createHttpError(500, 'Chargement des manuscrits impossible.');
        manuscrits = res.data || [];
    }
    return rows.map((row) => ({
        ...row,
        manuscrit: manuscrits.find((m) => m.these_id === row.these_id) || null,
    }));
}

export async function obtenirManuscrit(userId, juryMemberId, supabaseClient) {
    const db = client(supabaseClient);
    const { data: member, error } = await db
        .from(TABLES.JURY_MEMBER)
        .select('id,these_id,qualite')
        .eq('id', juryMemberId)
        .eq('membre_id', userId)
        .maybeSingle();
    gererErreurLectureCommission(error);
    if (!member) {
        throw createHttpError(404, 'Commission introuvable pour cet utilisateur.');
    }

    const { data: manuscript, error: mErr } = await db
        .from(TABLES.MANUSCRIT)
        .select('*')
        .eq('these_id', member.these_id)
        .eq('statut', 'valide')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
    if (mErr) {
        throw createHttpError(500, 'Chargement du manuscrit impossible.');
    }
    if (!manuscript) {
        throw createHttpError(404, 'Manuscrit validé introuvable.');
    }

    // L'embargo bloque uniquement la diffusion publique, pas la lecture par les membres du jury.
    const signed = await creerUrlSignee(
        { bucket: BUCKETS.MANUSCRITS, chemin: manuscript.chemin_stockage, expiresInSeconds: 60 },
        db
    );
    return {
        manuscrit: {
            id: manuscript.id,
            nom_fichier: manuscript.nom_fichier,
            version: manuscript.version,
            sha256: manuscript.sha256,
            nb_pages: manuscript.nb_pages,
        },
        url: signed.url,
        expiresIn: 60,
    };
}

export async function deposerRapport(
    {
        userId,
        juryMemberId,
        avis,
        appreciation,
        pdfBuffer,
        pdfMimeType = 'application/pdf',
        pdfName,
        ipAddress,
    },
    supabaseClient
) {
    if (!rapportAvis.includes(avis)) {
        throw createHttpError(
            400,
            'Avis invalide. Valeurs acceptées: FAVORABLE, DEFAVORABLE, RESERVES.'
        );
    }
    if (typeof appreciation !== 'string' || appreciation.trim().length < 10) {
        throw createHttpError(
            400,
            'Une appréciation détaillée est obligatoire (10 caractères minimum).'
        );
    }

    const db = client(supabaseClient);
    const { data: member, error } = await db
        .from(TABLES.JURY_MEMBER)
        .select('id,these_id,qualite,rapport_url,rapport_signe')
        .eq('id', juryMemberId)
        .eq('membre_id', userId)
        .maybeSingle();
    gererErreurLectureCommission(error);
    if (!member) throw createHttpError(404, 'Commission introuvable.');
    if (member.qualite !== 'RAPPORTEUR') {
        throw createHttpError(403, 'Seuls les rapporteurs peuvent déposer un rapport.');
    }
    if (!pdfBuffer && !member.rapport_url) {
        throw createHttpError(
            400,
            'Le rapport signé au format PDF est obligatoire lors du premier dépôt (requis pour l’archivage final).'
        );
    }

    let rapportUrl = null;
    if (pdfBuffer) {
        if (!Buffer.isBuffer(pdfBuffer)) {
            throw createHttpError(400, 'Le fichier joint doit être un PDF valide.');
        }
        if (pdfBuffer.length > MAX_RAPPORT_PDF_SIZE_BYTES) {
            throw createHttpError(
                413,
                'Le rapport PDF dépasse la taille maximale autorisée (15 Mo).'
            );
        }
        await analyserPdf(pdfBuffer, pdfMimeType);
        const safeName = String(pdfName || 'rapport.pdf').replace(/[^\w.-]/g, '_');
        const path = `${member.these_id}/${member.id}/${Date.now()}-${safeName}`;
        const uploaded = await uploaderFichier(
            {
                bucket: BUCKETS.RAPPORTS_JURY,
                chemin: path,
                buffer: pdfBuffer,
                contentType: 'application/pdf',
            },
            db
        );
        rapportUrl = uploaded.path;
    }

    const update = {
        rapport_statut: avis,
        rapport_appreciation: appreciation.trim(),
        rapport_depose_le: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };
    if (rapportUrl) {
        update.rapport_url = rapportUrl;
        update.rapport_signe = true;
    }

    const { data, error: updateError } = await db
        .from(TABLES.JURY_MEMBER)
        .update(update)
        .eq('id', member.id)
        .select('*')
        .single();
    if (updateError) {
        throw createHttpError(500, 'Enregistrement du rapport impossible.');
    }

    const { data: rapporteurs, error: readError } = await db
        .from(TABLES.JURY_MEMBER)
        .select('id,membre_id,rapport_statut,qualite')
        .eq('these_id', member.these_id)
        .eq('qualite', 'RAPPORTEUR');

    if (
        !readError &&
        rapporteurs?.length &&
        rapporteurs.every((r) => rapportAvis.includes(r.rapport_statut))
    ) {
        const [{ data: thesis }, { data: scolariteProfiles }] = await Promise.all([
            db
                .from(TABLES.THESE)
                .select('directeur_id,co_directeur_id,doctorant_id,titre')
                .eq('id', member.these_id)
                .maybeSingle(),
            db
                .from(TABLES.PROFILE)
                .select('id')
                .eq('role', 'scolarite')
                .eq('actif', true),
        ]);

        if (thesis) {
            const contenu = {
                theseId: member.these_id,
                titre: 'Rapports d’expertise reçus',
                message: `Les ${rapporteurs.length} rapports de la thèse « ${thesis.titre} » ont été déposés.`,
                type: 'success',
            };
            const rapporteurIds = rapporteurs.map((r) => r.membre_id).filter(Boolean);
            const scolariteIds = (scolariteProfiles || []).map((p) => p.id).filter(Boolean);

            await Promise.all([
                notifierSansBloquer(
                    scolariteIds,
                    { ...contenu, lien: '/scolarite/convocations' },
                    db
                ),
                notifierSansBloquer(
                    [thesis.doctorant_id],
                    { ...contenu, lien: '/doctorant/jury' },
                    db
                ),
                notifierSansBloquer(
                    [thesis.directeur_id, thesis.co_directeur_id],
                    { ...contenu, lien: `/directeur/these/${member.these_id}` },
                    db
                ),
                notifierSansBloquer(
                    rapporteurIds,
                    { ...contenu, lien: '/jury/theses' },
                    db
                ),
            ]);
        }
    }

    await enregistrerAudit(
        {
            userId,
            action: 'DEPOT_RAPPORT_JURY',
            entite: TABLES.JURY_MEMBER,
            entiteId: member.id,
            details: { avis, pdf: Boolean(pdfBuffer) },
            ipAddress,
        },
        db
    );
    return data;
}

export async function obtenirSeance(userId, juryMemberId, supabaseClient) {
    const db = client(supabaseClient);
    const { data: member, error } = await db
        .from(TABLES.JURY_MEMBER)
        .select('these_id')
        .eq('id', juryMemberId)
        .eq('membre_id', userId)
        .maybeSingle();
    gererErreurLectureCommission(error);
    if (!member) throw createHttpError(404, 'Commission introuvable.');

    const { data, error: se } = await db
        .from(TABLES.SOUTENANCE)
        .select('*,salle:salle_id(numero,bloc,localisation,visioconference)')
        .eq('these_id', member.these_id)
        .maybeSingle();
    if (se) throw createHttpError(500, 'Chargement de la séance impossible.');
    return data;
}

export async function getRapporteurs(theseId) {
    const db = () => getSupabaseClient();

    const { data, error } = await db()
        .from(TABLES.JURY_MEMBER)
        .select('id, nom_complet, rapport_url, rapport_statut')
        .eq('these_id', theseId)
        .eq('qualite', 'RAPPORTEUR');

    return { data, error };
}
