import path from 'node:path';
import QRCode from 'qrcode';
import { getAppUrl } from '../../config/auth.js';
import { BUCKETS, COLUMNS, TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { enregistrerAudit } from '../../services/audit.js';
import { creerNotificationsPourPlusieurs } from '../../services/notifications.js';
import {
    SIGNED_URL_TTL_SECONDS,
    creerUrlSignee,
    supprimerFichier,
    telechargerFichier,
    uploaderFichier,
} from '../../services/storage.js';
import { createHttpError } from '../../utils/httpError.js';
import {
    EMBARGOS_VALIDES,
    analyserPdf,
    calculerDateFinEmbargo,
    genererAttestationPdf,
} from '../../utils/pdf.js';

const STATUTS_ORDRE = ['PROPOSE', 'VALIDE', 'CONVOQUE', 'SOUTENU', 'CLOS'];
const STATUT_LABELS = {
    PROPOSE: 'Proposé',
    VALIDE: 'Validé',
    CONVOQUE: 'Convoqué',
    SOUTENU: 'Soutenu',
    CLOS: 'Clos',
};

function sanitizeProfileSummary(profile) {
    if (!profile) return null;
    return {
        id: profile.id,
        nom: profile.nom,
        prenom: profile.prenom,
        nom_complet: `${profile.prenom || ''} ${profile.nom || ''}`.trim(),
        email: profile.email,
        grade: profile.grade || null,
        hdr: Boolean(profile[COLUMNS.PROFILE_HDR]),
        etablissement: profile.etablissement || null,
        departement: profile.departement || null,
        laboratoire: profile.laboratoire || null,
    };
}

function formaterSalle(salle) {
    if (!salle) return null;
    const parts = [];
    if (salle.numero !== null && salle.numero !== undefined) {
        parts.push(`Salle ${salle.numero}`);
    }
    if (salle.bloc) parts.push(`Bloc ${salle.bloc}`);
    if (salle.localisation) parts.push(salle.localisation);
    return {
        id: salle.id,
        numero: salle.numero,
        bloc: salle.bloc,
        localisation: salle.localisation,
        capacite: salle.capacite,
        visioconference: Boolean(salle.visioconference),
        label: parts.join(' · ') || 'Salle à préciser',
    };
}

function sanitizeFilename(name, fallback = 'manuscrit.pdf') {
    const base = path.basename(String(name || fallback));
    const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (!cleaned.toLowerCase().endsWith('.pdf')) {
        return `${cleaned || 'manuscrit'}.pdf`;
    }
    return cleaned.slice(0, 120);
}

function getNextVersion(manuscrits = []) {
    let maxNum = 0;
    for (const m of manuscrits) {
        const match = String(m.version || '').match(/^v(\d+)/i);
        if (match) {
            const num = Number(match[1]);
            if (num > maxNum) maxNum = num;
        }
    }
    return `v${maxNum + 1}`;
}

export function peutDeposerManuscrit(these, soutenance = null) {
    if (!these) {
        return {
            autorise: false,
            mode: null,
            raison: 'Aucun dossier de thèse associé à votre compte.',
        };
    }

    if (
        soutenance?.decision === 'ADMIS_AVEC_CORRECTIONS' &&
        soutenance?.statut_corrections !== 'VALIDE' &&
        these.statut !== 'CLOS'
    ) {
        return {
            autorise: true,
            mode: 'corrections',
            raison: null,
        };
    }

    if (['CONVOQUE', 'SOUTENU', 'CLOS'].includes(these.statut)) {
        return {
            autorise: false,
            mode: null,
            raison:
                'Le dépôt de manuscrit est verrouillé une fois le jury convoqué ou la thèse clôturée.',
        };
    }

    return {
        autorise: true,
        mode: 'initial',
        raison: null,
    };
}

function buildTimeline(these) {
    if (!these) return [];
    // Un jury rejeté ramène le dossier à l'étape « Proposé »
    const currentIdx = STATUTS_ORDRE.indexOf(
        these.statut === 'REJETE' ? 'PROPOSE' : these.statut
    );
    return STATUTS_ORDRE.map((code, idx) => ({
        step: String(idx + 1).padStart(2, '0'),
        code,
        label: STATUT_LABELS[code],
        state:
            currentIdx === -1
                ? 'pending'
                : idx < currentIdx
                  ? 'done'
                  : idx === currentIdx
                    ? 'current'
                    : 'pending',
    }));
}

function normaliserCheminStorage(bucket, chemin) {
    const clean = String(chemin || '').trim().replaceAll('\\', '/').replace(/^\/+/, '');
    const prefix = `${bucket}/`;
    // Si un enregistrement de seed préfixe déjà par le nom du bucket, on teste tel quel d'abord
    return {
        raw: clean,
        stripped: clean.startsWith(prefix) ? clean.slice(prefix.length) : clean,
    };
}

async function creerUrlSigneeSecurisee({ bucket, chemin, filename }, supabase) {
    if (!chemin) {
        throw createHttpError(404, 'Aucun fichier associé à cet élément.');
    }

    const { raw, stripped } = normaliserCheminStorage(bucket, chemin);
    const candidats = raw === stripped ? [raw] : [raw, stripped];

    let lastErr = null;
    for (const candidate of candidats) {
        try {
            const signed = await creerUrlSignee(
                { bucket, chemin: candidate, expiresInSeconds: SIGNED_URL_TTL_SECONDS },
                supabase
            );
            return {
                url: signed.url,
                expiresIn: signed.expiresIn,
                filename,
            };
        } catch (err) {
            lastErr = err;
        }
    }

    const msg = String(lastErr?.message || '').toLowerCase();
    if (msg.includes('not found') || msg.includes('object not found')) {
        throw createHttpError(
            404,
            "Le fichier n'est pas encore disponible dans le stockage sécurisé."
        );
    }
    throw createHttpError(
        404,
        "Impossible de générer le lien sécurisé pour ce fichier (fichier introuvable dans le stockage)."
    );
}

async function chargerTheseDoctorant(doctorantId, supabase) {
    const { data: these, error } = await supabase
        .from(TABLES.THESE)
        .select('*')
        .eq('doctorant_id', doctorantId)
        .order('updated_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (error) {
        throw createHttpError(
            500,
            'Impossible de charger votre dossier de thèse.'
        );
    }

    return these || null;
}

async function chargerProfilsParIds(ids, supabase) {
    const uniques = [...new Set((ids || []).filter(Boolean))];
    if (uniques.length === 0) return new Map();

    const { data, error } = await supabase
        .from(TABLES.PROFILE)
        .select(
            `id, nom, prenom, email, grade, ${COLUMNS.PROFILE_HDR}, etablissement, departement, laboratoire`
        )
        .in('id', uniques);

    if (error) {
        throw createHttpError(500, 'Impossible de charger les profils liés.');
    }

    return new Map((data || []).map((p) => [p.id, sanitizeProfileSummary(p)]));
}

export async function getDoctorantDashboard(user, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(user.id, supabase);

    const [{ data: notifs, error: nErr }, { count: unreadCount }] =
        await Promise.all([
            supabase
                .from(TABLES.NOTIFICATION)
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(6),
            supabase
                .from(TABLES.NOTIFICATION)
                .select('*', { count: 'exact', head: true })
                .eq('user_id', user.id)
                .eq('lu', false),
        ]);

    if (nErr) {
        throw createHttpError(
            500,
            'Impossible de charger les notifications.'
        );
    }

    if (!these) {
        return {
            user,
            these: null,
            directeur: null,
            dernierManuscrit: null,
            timeline: [],
            soutenance: null,
            notifications: notifs || [],
            unreadCount: unreadCount || 0,
            depot: peutDeposerManuscrit(null),
        };
    }

    const [profilsMap, { data: dernierManuscrit }, { data: soutenance }] =
        await Promise.all([
            chargerProfilsParIds([these.directeur_id, these.co_directeur_id], supabase),
            supabase
                .from(TABLES.MANUSCRIT)
                .select('*')
                .eq('these_id', these.id)
                .order('created_at', { ascending: false })
                .limit(1)
                .maybeSingle(),
            supabase
                .from(TABLES.SOUTENANCE)
                .select('*')
                .eq('these_id', these.id)
                .maybeSingle(),
        ]);

    return {
        user,
        these,
        directeur: profilsMap.get(these.directeur_id) || null,
        coDirecteur: these.co_directeur_id
            ? profilsMap.get(these.co_directeur_id) || null
            : null,
        dernierManuscrit: dernierManuscrit || null,
        timeline: buildTimeline(these),
        soutenance: soutenance || null,
        notifications: notifs || [],
        unreadCount: unreadCount || 0,
        depot: peutDeposerManuscrit(these, soutenance),
    };
}

export async function getDoctorantThese(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);

    if (!these) {
        return {
            these: null,
            directeur: null,
            coDirecteur: null,
            soutenance: null,
        };
    }

    const [profilsMap, { data: soutenance }] = await Promise.all([
        chargerProfilsParIds([these.directeur_id, these.co_directeur_id], supabase),
        supabase
            .from(TABLES.SOUTENANCE)
            .select('id, date_soutenance, heure_debut, statut, decision, mention')
            .eq('these_id', these.id)
            .maybeSingle(),
    ]);

    return {
        these,
        directeur: profilsMap.get(these.directeur_id) || null,
        coDirecteur: these.co_directeur_id
            ? profilsMap.get(these.co_directeur_id) || null
            : null,
        soutenance: soutenance || null,
    };
}

export async function listDoctorantManuscrits(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);

    if (!these) {
        return {
            these: null,
            manuscrits: [],
            depot: peutDeposerManuscrit(null),
        };
    }

    const [{ data: manuscrits, error: mErr }, { data: soutenance }] =
        await Promise.all([
            supabase
                .from(TABLES.MANUSCRIT)
                .select('*')
                .eq('these_id', these.id)
                .order('created_at', { ascending: false }),
            supabase
                .from(TABLES.SOUTENANCE)
                .select('id, statut, decision, statut_corrections, echeance_corrections')
                .eq('these_id', these.id)
                .maybeSingle(),
        ]);

    if (mErr) {
        throw createHttpError(
            500,
            "Impossible de charger l'historique des manuscrits."
        );
    }

    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            statut: these.statut,
        },
        manuscrits: manuscrits || [],
        depot: peutDeposerManuscrit(these, soutenance),
    };
}

export async function deposerDoctorantManuscrit(
    {
        user,
        fileBuffer,
        mimeType,
        originalName,
        embargo = 'aucun',
        ipAddress = null,
    },
    deps = {}
) {
    const cleanEmbargo = String(embargo || 'aucun').trim().toLowerCase();
    if (!EMBARGOS_VALIDES.includes(cleanEmbargo)) {
        throw createHttpError(
            400,
            `Option d'embargo invalide. Valeurs autorisées : ${EMBARGOS_VALIDES.join(', ')}.`
        );
    }

    const supabase = deps.supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(user.id, supabase);
    if (!these) {
        throw createHttpError(
            404,
            'Aucun dossier de thèse associé à votre compte.'
        );
    }

    const { data: soutenance } = await supabase
        .from(TABLES.SOUTENANCE)
        .select('id, statut, decision, statut_corrections')
        .eq('these_id', these.id)
        .maybeSingle();

    const droitDepot = peutDeposerManuscrit(these, soutenance);
    if (!droitDepot.autorise) {
        throw createHttpError(403, droitDepot.raison);
    }

    // Contrôle MIME + magic bytes %PDF- + non chiffré + taille <= 50 Mo + pages + SHA-256
    const analysePdf = await analyserPdf(fileBuffer, mimeType);
    const dateFinEmbargo = calculerDateFinEmbargo(cleanEmbargo);

    const { data: existants, error: exErr } = await supabase
        .from(TABLES.MANUSCRIT)
        .select('id, version')
        .eq('these_id', these.id);

    if (exErr) {
        throw createHttpError(
            500,
            'Impossible de calculer la version du manuscrit.'
        );
    }

    const version = getNextVersion(existants || []);
    const nomFichier = sanitizeFilename(originalName, `${these.numero_dossier}_${version}.pdf`);
    const safeDossier = String(these.numero_dossier || these.id).replace(/[^a-zA-Z0-9_-]/g, '_');
    const cheminStockage = `${safeDossier}/${version}.pdf`;

    const uploadFn = deps.uploadFn || uploaderFichier;
    const removeFn = deps.removeFn || supprimerFichier;

    await uploadFn(
        {
            bucket: BUCKETS.MANUSCRITS,
            chemin: cheminStockage,
            buffer: fileBuffer,
            contentType: 'application/pdf',
            upsert: false,
        },
        supabase
    );

    const { data: inserted, error: insErr } = await supabase
        .from(TABLES.MANUSCRIT)
        .insert({
            these_id: these.id,
            version,
            nom_fichier: nomFichier,
            [COLUMNS.MANUSCRIT_STORAGE_PATH]: cheminStockage,
            taille_octets: analysePdf.tailleOctets,
            nb_pages: analysePdf.nbPages,
            sha256: analysePdf.sha256,
            mime_type: 'application/pdf',
            est_verrouille: false,
            embargo: cleanEmbargo,
            date_fin_embargo: dateFinEmbargo,
            statut: 'propose',
            depose_par: user.id,
        })
        .select('*')
        .single();

    if (insErr) {
        // Rollback best-effort du fichier uploadé dans Storage
        await removeFn({ bucket: BUCKETS.MANUSCRITS, chemin: cheminStockage }, supabase).catch(() => {});
        throw createHttpError(
            500,
            "Impossible d'enregistrer les métadonnées du manuscrit."
        );
    }

    if (droitDepot.mode === 'corrections' && soutenance?.id) {
        const { error: corrErr } = await supabase
            .from(TABLES.SOUTENANCE)
            .update({
                statut_corrections: 'DEPOSE',
                updated_at: new Date().toISOString(),
            })
            .eq('id', soutenance.id);
        if (corrErr) {
            console.warn(
                'Mise à jour statut_corrections ignorée :',
                corrErr.message
            );
        }
    }

    // Notification au directeur (et co-directeur) — non bloquant
    try {
        const destinataires = [these.directeur_id, these.co_directeur_id].filter(Boolean);
        if (destinataires.length > 0) {
            await creerNotificationsPourPlusieurs(
                destinataires,
                {
                    theseId: these.id,
                    titre:
                        droitDepot.mode === 'corrections'
                            ? `Version corrigée déposée (${version})`
                            : `Nouveau manuscrit déposé (${version})`,
                    message: `${user.prenom} ${user.nom} a déposé ${nomFichier} (${analysePdf.nbPages} pages).`,
                    type: 'info',
                    lien: `/directeur/these/${these.id}`,
                },
                supabase
            );
        }
    } catch (notifErr) {
        console.warn('Notification directeur ignorée :', notifErr.message);
    }

    await enregistrerAudit(
        {
            userId: user.id,
            action:
                droitDepot.mode === 'corrections'
                    ? 'DEPOT_CORRECTIONS'
                    : 'DEPOT_MANUSCRIT',
            entite: TABLES.MANUSCRIT,
            entiteId: inserted.id,
            details: {
                these_id: these.id,
                version,
                nb_pages: analysePdf.nbPages,
                sha256: analysePdf.sha256,
                embargo: cleanEmbargo,
            },
            ipAddress,
        },
        supabase
    );

    return {
        ok: true,
        mode: droitDepot.mode,
        manuscrit: inserted,
    };
}

export async function getManuscritDownloadUrl(
    userId,
    manuscritId,
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);
    if (!these) {
        throw createHttpError(
            404,
            'Aucun dossier de thèse associé à votre compte.'
        );
    }

    const { data: manuscrit, error } = await supabase
        .from(TABLES.MANUSCRIT)
        .select('*')
        .eq('id', manuscritId)
        .eq('these_id', these.id)
        .maybeSingle();

    if (error) {
        throw createHttpError(500, 'Impossible de récupérer le manuscrit.');
    }
    if (!manuscrit) {
        throw createHttpError(404, 'Manuscrit introuvable.');
    }

    return creerUrlSigneeSecurisee(
        {
            bucket: BUCKETS.MANUSCRITS,
            chemin: manuscrit[COLUMNS.MANUSCRIT_STORAGE_PATH],
            filename: manuscrit.nom_fichier,
        },
        supabase
    );
}

export async function getDoctorantJury(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);

    if (!these) {
        return {
            these: null,
            juryValidation: null,
            membres: [],
            soutenance: null,
            salle: null,
            convocation: null,
        };
    }

    const [
        { data: juryValidation },
        { data: membres, error: jErr },
        { data: soutenance },
    ] = await Promise.all([
        supabase
            .from(TABLES.JURY_VALIDATION)
            .select('*')
            .eq('these_id', these.id)
            .order('created_at', { ascending: false })
            .limit(1)
            .maybeSingle(),
        supabase
            .from(TABLES.JURY_MEMBER)
            .select(
                'id, these_id, membre_id, nom_complet, grade, hdr, qualite, etablissement, est_externe, presence, rapport_statut, rapport_signe, rapport_depose_le'
            )
            .eq('these_id', these.id)
            .order('created_at', { ascending: true }),
        supabase
            .from(TABLES.SOUTENANCE)
            .select('*')
            .eq('these_id', these.id)
            .maybeSingle(),
    ]);

    if (jErr) {
        throw createHttpError(500, 'Impossible de charger la composition du jury.');
    }

    let salle = null;
    let convocation = null;
    if (soutenance) {
        const [salleRes, convRes] = await Promise.all([
            soutenance.salle_id
                ? supabase
                      .from(TABLES.SALLE)
                      .select('*')
                      .eq('id', soutenance.salle_id)
                      .maybeSingle()
                : Promise.resolve({ data: null }),
            supabase
                .from(TABLES.CONVOCATION)
                .select('*')
                .eq('soutenance_id', soutenance.id),
        ]);

        salle = formaterSalle(salleRes.data);
        const convList = convRes.data || [];
        convocation =
            convList.find((c) => c.destinataire_id === userId) ||
            convList.find((c) => /doctor|candidat/i.test(String(c.role_destinataire || ''))) ||
            null;
    }

    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            statut: these.statut,
        },
        juryValidation: juryValidation || null,
        membres: membres || [],
        soutenance: soutenance
            ? {
                  id: soutenance.id,
                  date_soutenance: soutenance.date_soutenance,
                  heure_debut: soutenance.heure_debut,
                  duree_minutes: soutenance.duree_minutes,
                  huit_clos: soutenance.huit_clos,
                  statut: soutenance.statut,
              }
            : null,
        salle,
        convocation: convocation
            ? {
                  id: convocation.id,
                  statut_envoi: convocation.statut_envoi,
                  date_envoi: convocation.date_envoi,
                  hasFile: Boolean(convocation.lettre_convocation_url),
              }
            : null,
    };
}

export async function getConvocationDownloadUrl(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);
    if (!these) {
        throw createHttpError(404, 'Aucun dossier de thèse associé.');
    }

    const { data: soutenance } = await supabase
        .from(TABLES.SOUTENANCE)
        .select('id')
        .eq('these_id', these.id)
        .maybeSingle();

    if (!soutenance) {
        throw createHttpError(404, 'Aucune soutenance planifiée pour le moment.');
    }

    const { data: convList } = await supabase
        .from(TABLES.CONVOCATION)
        .select('*')
        .eq('soutenance_id', soutenance.id);

    const convocation =
        (convList || []).find((c) => c.destinataire_id === userId) ||
        (convList || []).find((c) => /doctor|candidat/i.test(String(c.role_destinataire || ''))) ||
        null;

    if (!convocation || !convocation.lettre_convocation_url) {
        throw createHttpError(
            404,
            "Votre convocation officielle n'est pas encore disponible."
        );
    }

    return creerUrlSigneeSecurisee(
        {
            bucket: BUCKETS.DOCUMENTS_OFFICIELS,
            chemin: convocation.lettre_convocation_url,
            filename: `convocation_${these.numero_dossier}.pdf`,
        },
        supabase
    );
}

export async function getDoctorantDecision(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);

    if (!these) {
        return {
            these: null,
            soutenance: null,
            president: null,
            attestationDisponible: false,
            depotCorrectionsAutorise: false,
        };
    }

    const [{ data: soutenance }, { data: attestation }] = await Promise.all([
        supabase
            .from(TABLES.SOUTENANCE)
            .select('*')
            .eq('these_id', these.id)
            .maybeSingle(),
        supabase
            .from(TABLES.ATTESTATION)
            .select('id, code_verification, statut')
            .eq('these_id', these.id)
            .maybeSingle(),
    ]);

    let president = null;
    if (soutenance?.president_signataire_id) {
        const map = await chargerProfilsParIds([soutenance.president_signataire_id], supabase);
        president = map.get(soutenance.president_signataire_id) || null;
    }

    const droit = peutDeposerManuscrit(these, soutenance);

    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            statut: these.statut,
        },
        soutenance: soutenance
            ? {
                  id: soutenance.id,
                  date_soutenance: soutenance.date_soutenance,
                  heure_debut: soutenance.heure_debut,
                  statut: soutenance.statut,
                  decision: soutenance.decision,
                  mention: soutenance.mention,
                  pv_texte: soutenance.pv_texte,
                  pv_signe_le: soutenance.pv_signe_le,
                  hasPvFile: Boolean(soutenance.pv_url),
                  recommandations: soutenance.recommandations,
                  statut_corrections: soutenance.statut_corrections,
                  echeance_corrections: soutenance.echeance_corrections,
                  corrections_description: soutenance.corrections_description,
                  corrections_validees_le: soutenance.corrections_validees_le,
              }
            : null,
        president,
        attestationDisponible: Boolean(attestation && attestation.statut === 'VALIDE'),
        depotCorrectionsAutorise: droit.autorise && droit.mode === 'corrections',
    };
}

export async function getPvDownloadUrl(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(userId, supabase);
    if (!these) {
        throw createHttpError(404, 'Aucun dossier de thèse associé.');
    }

    const { data: soutenance } = await supabase
        .from(TABLES.SOUTENANCE)
        .select('id, pv_url')
        .eq('these_id', these.id)
        .maybeSingle();

    if (!soutenance || !soutenance.pv_url) {
        throw createHttpError(
            404,
            "Le fichier PDF du procès-verbal signé n'est pas encore disponible."
        );
    }

    return creerUrlSigneeSecurisee(
        {
            bucket: BUCKETS.PROCES_VERBAUX,
            chemin: soutenance.pv_url,
            filename: `pv_soutenance_${these.numero_dossier}.pdf`,
        },
        supabase
    );
}

export async function getDoctorantAttestation(
    user,
    supabaseClient,
    options = {}
) {
    const supabase = supabaseClient || getSupabaseClient();
    const these = await chargerTheseDoctorant(user.id, supabase);

    if (!these) {
        return {
            these: null,
            soutenance: null,
            attestation: null,
            verificationUrl: null,
            apiVerificationUrl: null,
            qrDataUrl: null,
        };
    }

    const [{ data: attestation }, { data: soutenance }] = await Promise.all([
        supabase
            .from(TABLES.ATTESTATION)
            .select(
                'id, these_id, code_verification, numero_attestation, date_delivrance, attestation_pdf_url, statut, created_at'
            )
            .eq('these_id', these.id)
            .maybeSingle(),
        supabase
            .from(TABLES.SOUTENANCE)
            .select('id, date_soutenance, decision, mention')
            .eq('these_id', these.id)
            .maybeSingle(),
    ]);

    if (!attestation) {
        return {
            these: {
                id: these.id,
                numero_dossier: these.numero_dossier,
                titre: these.titre,
                specialite: these.specialite,
                laboratoire: these.laboratoire,
                regime: these.regime,
                statut: these.statut,
            },
            soutenance: soutenance || null,
            attestation: null,
            verificationUrl: null,
            apiVerificationUrl: null,
            qrDataUrl: null,
        };
    }

    const baseUrl = (options.baseUrl || getAppUrl()).replace(/\/+$/, '');
    const verificationUrl = `${baseUrl}/verification/${encodeURIComponent(attestation.code_verification)}`;
    const apiVerificationUrl = `/api/public/attestations/${encodeURIComponent(attestation.code_verification)}`;
    const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
        width: 220,
        margin: 1,
        errorCorrectionLevel: 'M',
    });

    return {
        these: {
            id: these.id,
            numero_dossier: these.numero_dossier,
            titre: these.titre,
            specialite: these.specialite,
            laboratoire: these.laboratoire,
            regime: these.regime,
            statut: these.statut,
        },
        doctorant: {
            nom: user.nom,
            prenom: user.prenom,
            matricule: user.matricule,
            date_naissance: user.date_naissance,
            etablissement: user.etablissement,
        },
        soutenance: soutenance || null,
        attestation: {
            id: attestation.id,
            code_verification: attestation.code_verification,
            numero_attestation: attestation.numero_attestation,
            date_delivrance: attestation.date_delivrance,
            statut: attestation.statut,
            hasStoredPdf: Boolean(attestation.attestation_pdf_url),
        },
        verificationUrl,
        apiVerificationUrl,
        qrDataUrl,
    };
}

export async function getDoctorantAttestationPdf(
    user,
    supabaseClient,
    options = {}
) {
    const supabase = supabaseClient || getSupabaseClient();
    const data = await getDoctorantAttestation(user, supabase, options);

    if (!data.attestation) {
        throw createHttpError(
            404,
            "Aucune attestation de succès n'a encore été délivrée pour votre dossier."
        );
    }

    const filename = `attestation_${data.attestation.numero_attestation}.pdf`;

    // Si un PDF officiel existe réellement dans Storage, on le renvoie ; sinon on génère le PDF certifié avec QR code
    const { data: rawAtt } = await supabase
        .from(TABLES.ATTESTATION)
        .select('attestation_pdf_url')
        .eq('id', data.attestation.id)
        .maybeSingle();

    if (rawAtt?.attestation_pdf_url) {
        const downloadFn = options.downloadFn || telechargerFichier;
        const { raw, stripped } = normaliserCheminStorage(
            BUCKETS.DOCUMENTS_OFFICIELS,
            rawAtt.attestation_pdf_url
        );
        for (const candidate of raw === stripped ? [raw] : [raw, stripped]) {
            try {
                const stored = await downloadFn(
                    { bucket: BUCKETS.DOCUMENTS_OFFICIELS, chemin: candidate },
                    supabase
                );
                if (stored && stored.length > 0) {
                    return { buffer: stored, filename, source: 'storage' };
                }
            } catch {
                // Fichier non présent dans Storage -> fallback génération PDF avec QR code
            }
        }
    }

    const buffer = await genererAttestationPdf({
        attestation: data.attestation,
        these: data.these,
        doctorant: data.doctorant,
        soutenance: data.soutenance,
        verificationUrl: data.verificationUrl,
    });

    return { buffer, filename, source: 'generated' };
}
