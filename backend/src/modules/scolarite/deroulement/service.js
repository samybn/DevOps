import { getSupabaseClient } from '../../../config/supabase.js';
import { BUCKETS, TABLES } from '../../../config/schema.js';
import { enregistrerAudit } from '../../../services/audit.js';
import { notifierSansBloquer } from '../../../services/notifications.js';
import { uploaderFichier } from '../../../services/storage.js';
import { createHttpError } from '../../../utils/httpError.js';
import { analyserPdf } from '../../../utils/pdf.js';
import { deballer } from '../../../utils/resultat.js';
import { createAttestation, getDecisionById, calculerEcheance } from '../decision/service.js';

const supabase = () => getSupabaseClient();

const COLONNES = `
    *,
    these:these!soutenances_these_id_fkey (
        id, numero_dossier, titre, doctorant_id,
        doctorant:profile!theses_doctorant_id_fkey (nom, prenom),
        jury_member!jury_member_these_id_fkey (id, membre_id, nom_complet, grade, qualite, presence)
    ),
    salle:salle!soutenances_salle_id_fkey (numero, bloc, localisation)
`;

export async function getSeance(id) {
    const seance = deballer(
        await supabase().from(TABLES.SOUTENANCE).select(COLONNES).eq('id', id).maybeSingle()
    );
    if (!seance) throw createHttpError(404, 'Soutenance introuvable.');
    return seance;
}

/** La présence et le verdict ne se saisissent que pour une séance convoquée et non délibérée. */
function exigerSeanceOuverte(seance) {
    if (seance.decision) {
        throw createHttpError(409, 'Le verdict de cette séance est déjà enregistré.');
    }
    if (!['CONVOQUEE', 'EN_COURS'].includes(seance.statut)) {
        throw createHttpError(409, `La séance doit être convoquée (statut : ${seance.statut}).`);
    }
}

async function majSeance(id, changements) {
    return deballer(
        await supabase()
            .from(TABLES.SOUTENANCE)
            .update(changements)
            .eq('id', id)
            .select()
            .maybeSingle()
    );
}

export async function enregistrerPresence(id, membres) {
    const seance = await getSeance(id);
    exigerSeanceOuverte(seance);

    const jury = new Set((seance.these?.jury_member || []).map((m) => m.id));
    if (membres.some((m) => !jury.has(m.id))) {
        throw createHttpError(400, "Un membre n'appartient pas au jury de cette thèse.");
    }

    for (const { id: membreId, presence } of membres) {
        deballer(
            await supabase().from(TABLES.JURY_MEMBER).update({ presence }).eq('id', membreId)
        );
    }

    if (seance.statut === 'CONVOQUEE') await majSeance(id, { statut: 'EN_COURS' });
    return getSeance(id);
}

export async function deposerPv(id, fichier, { userId, ipAddress = null }) {
    if (!fichier) throw createHttpError(400, 'Veuillez joindre le PV signé (PDF).');

    const seance = await getSeance(id);
    if (['PLANIFIEE', 'ANNULEE'].includes(seance.statut)) {
        throw createHttpError(409, "La séance n'a pas encore eu lieu.");
    }
    // Un PV signé ne se remplace plus une fois le verdict enregistré
    if (seance.decision && seance.pv_url) {
        throw createHttpError(409, 'Le PV signé est déjà enregistré.');
    }

    await analyserPdf(fichier.buffer, fichier.mimetype);

    const chemin = `${seance.these_id}/pv-${Date.now()}.pdf`;
    await uploaderFichier({
        bucket: BUCKETS.PROCES_VERBAUX,
        chemin,
        buffer: fichier.buffer,
    });

    const maj = await majSeance(id, { pv_url: chemin, pv_signe_le: new Date().toISOString() });

    await enregistrerAudit({
        userId,
        action: 'DEPOT_PV',
        entite: TABLES.SOUTENANCE,
        entiteId: id,
        ipAddress,
    });
    return maj;
}

function verifierPresences(jury) {
    if (jury.some((m) => m.presence === 'NON_DEFINI')) {
        throw createHttpError(409, 'Complétez la feuille de présence avant le verdict.');
    }
    const president = jury.find((m) => m.qualite === 'PRESIDENT');
    if (!president || president.presence === 'ABSENT') {
        throw createHttpError(409, 'Le président du jury doit être présent.');
    }
    return president;
}

export async function enregistrerDecision(id, donnees, { userId, ipAddress = null }) {
    const seance = await getSeance(id);
    exigerSeanceOuverte(seance);
    const president = verifierPresences(seance.these?.jury_member || []);

    const corrections = donnees.decision === 'ADMIS_AVEC_CORRECTIONS';
    const maj = await majSeance(id, {
        decision: donnees.decision,
        mention: donnees.decision === 'AJOURNE' ? null : donnees.mention,
        pv_texte: donnees.pv_texte ?? null,
        recommandations: donnees.recommandations ?? null,
        corrections_description: corrections ? donnees.corrections_description : null,
        statut: 'SOUTENUE',
        statut_corrections: corrections ? 'EN_ATTENTE' : 'NON_REQUIS',
        // Délai réglementaire de 3 mois
        echeance_corrections: corrections
            ? calculerEcheance({ date_soutenance: seance.date_soutenance })
            : null,
        president_signataire_id: president.membre_id ?? null,
    });

    deballer(
        await supabase()
            .from(TABLES.THESE)
            .update({ statut: 'SOUTENU' })
            .eq('id', seance.these_id)
    );

    // Admission directe : attestation automatique (relançable depuis l'écran Décisions)
    let attestation = null;
    if (donnees.decision === 'ADMIS') {
        try {
            const complete = deballer(await getDecisionById(id));
            attestation = deballer(await createAttestation(complete, userId));
        } catch (err) {
            console.warn('Attestation non générée :', err.message);
        }
    }

    await notifierSansBloquer([seance.these?.doctorant_id], {
        theseId: seance.these_id,
        titre: 'Résultat de votre soutenance',
        message: 'La décision du jury a été enregistrée.',
        lien: '/doctorant/decision',
    });

    await enregistrerAudit({
        userId,
        action: 'ENREGISTREMENT_DECISION',
        entite: TABLES.SOUTENANCE,
        entiteId: id,
        details: { decision: donnees.decision },
        ipAddress,
    });

    return { soutenance: maj, attestation };
}
