import { getSupabaseClient } from '../../../config/supabase.js';
import { RPCS, TABLES } from '../../../config/schema.js';
import { createHttpError } from '../../../utils/httpError.js';
import { deballer } from '../../../utils/resultat.js';

const supabase = () => getSupabaseClient();

const STATUTS_MODIFIABLES = ['PLANIFIEE', 'CONVOQUEE'];

const COLONNES_THESE = `
    id, numero_dossier, titre, statut,
    doctorant:profile!theses_doctorant_id_fkey (nom, prenom),
    jury_member!jury_member_these_id_fkey (membre_id, email, nom_complet, qualite, rapport_statut),
    soutenance!soutenances_these_id_fkey (id, statut)
`;

const COLONNES_SEANCE = `
    *,
    these:these!soutenances_these_id_fkey (
        id, numero_dossier, titre,
        doctorant:profile!theses_doctorant_id_fkey (nom, prenom)
    ),
    salle:salle!soutenances_salle_id_fkey (id, numero, bloc, localisation)
`;

// Selon la relation, Supabase renvoie un objet ou un tableau
const premier = (valeur) => (Array.isArray(valeur) ? valeur[0] : valeur) ?? null;

// "09:30" -> 570
function enMinutes(heure) {
    const [h, m] = heure.split(':').map(Number);
    return h * 60 + m;
}

function seChevauchent(a, b) {
    const debutA = enMinutes(a.heure_debut);
    const debutB = enMinutes(b.heure_debut);
    return (
        debutA < debutB + (b.duree_minutes ?? 180) &&
        debutB < debutA + (a.duree_minutes ?? 180)
    );
}

const clesMembre = (m) => [m.membre_id, m.email?.toLowerCase()].filter(Boolean);

/** Thèses au jury validé, sans séance active et dont tous les rapports sont rendus. */
export async function getThesesAPlanifier() {
    const theses = deballer(
        await supabase().from(TABLES.THESE).select(COLONNES_THESE).eq('statut', 'VALIDE')
    );

    return (theses || []).filter((these) => {
        const seance = premier(these.soutenance);
        if (seance && seance.statut !== 'ANNULEE') return false;

        const rapporteurs = (these.jury_member || []).filter((m) => m.qualite === 'RAPPORTEUR');
        return (
            rapporteurs.length > 0 &&
            rapporteurs.every((r) => ['FAVORABLE', 'RESERVES'].includes(r.rapport_statut))
        );
    });
}

export async function listerSeances() {
    return deballer(
        await supabase()
            .from(TABLES.SOUTENANCE)
            .select(COLONNES_SEANCE)
            .order('date_soutenance')
            .order('heure_debut')
    );
}

async function salleOccupee(seance, ignoreId) {
    return deballer(
        await supabase().rpc(RPCS.VERIFIER_CONFLIT_SALLE, {
            p_salle_id: seance.salle_id,
            p_date: seance.date_soutenance,
            p_heure_debut: seance.heure_debut,
            p_duree_min: seance.duree_minutes ?? 180,
            p_ignore_soutenance_id: ignoreId,
        })
    );
}

/** Noms des membres du jury déjà pris par une autre séance au même moment. */
async function membresOccupes(seance, ignoreId) {
    const jury = deballer(
        await supabase()
            .from(TABLES.JURY_MEMBER)
            .select('membre_id, email, nom_complet')
            .eq('these_id', seance.these_id)
    );

    const autres = deballer(
        await supabase()
            .from(TABLES.SOUTENANCE)
            .select(
                `id, heure_debut, duree_minutes,
                 these:these!soutenances_these_id_fkey (
                     jury_member!jury_member_these_id_fkey (membre_id, email)
                 )`
            )
            .eq('date_soutenance', seance.date_soutenance)
            .neq('statut', 'ANNULEE')
    );

    const occupes = new Set(
        autres
            .filter((s) => s.id !== ignoreId && seChevauchent(seance, s))
            .flatMap((s) => (s.these?.jury_member || []).flatMap(clesMembre))
    );

    return jury
        .filter((m) => clesMembre(m).some((cle) => occupes.has(cle)))
        .map((m) => m.nom_complet);
}

export async function verifierCreneau(seance, ignoreId = null) {
    const [salle, jury] = await Promise.all([
        salleOccupee(seance, ignoreId),
        membresOccupes(seance, ignoreId),
    ]);
    return { salleOccupee: salle === true, membresOccupes: jury };
}

async function exigerCreneauLibre(seance, ignoreId = null) {
    const { salleOccupee: prise, membresOccupes: noms } = await verifierCreneau(seance, ignoreId);

    if (prise) throw createHttpError(409, 'Conflit de salle détecté sur ce créneau.');
    if (noms.length) {
        throw createHttpError(409, `Conflit d'emploi du temps du jury : ${noms.join(', ')}.`);
    }
}

async function exigerSalleDisponible(salleId) {
    const salle = deballer(
        await supabase().from(TABLES.SALLE).select('id, est_active').eq('id', salleId).maybeSingle()
    );
    if (!salle) throw createHttpError(404, 'Salle introuvable.');
    if (!salle.est_active) throw createHttpError(409, 'Cette salle est en maintenance.');
}

async function chargerSeance(id) {
    const seance = deballer(
        await supabase().from(TABLES.SOUTENANCE).select('*').eq('id', id).maybeSingle()
    );
    if (!seance) throw createHttpError(404, 'Soutenance introuvable.');
    return seance;
}

function exigerStatut(seance, statuts) {
    if (!statuts.includes(seance.statut)) {
        throw createHttpError(409, `Action impossible : la séance est au statut ${seance.statut}.`);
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

async function majThese(id, statut) {
    deballer(await supabase().from(TABLES.THESE).update({ statut }).eq('id', id));
}

async function supprimerConvocations(soutenanceId) {
    deballer(
        await supabase().from(TABLES.CONVOCATION).delete().eq('soutenance_id', soutenanceId)
    );
}

export async function planifier(donnees) {
    const these = deballer(
        await supabase()
            .from(TABLES.THESE)
            .select('id, statut')
            .eq('id', donnees.these_id)
            .maybeSingle()
    );
    if (!these) throw createHttpError(404, 'Thèse introuvable.');
    if (these.statut !== 'VALIDE') {
        throw createHttpError(409, 'Seule une thèse au jury validé peut être planifiée.');
    }

    const existante = deballer(
        await supabase()
            .from(TABLES.SOUTENANCE)
            .select('id, statut')
            .eq('these_id', donnees.these_id)
            .maybeSingle()
    );
    if (existante && existante.statut !== 'ANNULEE') {
        throw createHttpError(409, 'Une soutenance active existe déjà pour cette thèse.');
    }

    await exigerSalleDisponible(donnees.salle_id);
    await exigerCreneauLibre(donnees);

    // these_id est unique : on réutilise la ligne d'une séance annulée
    if (existante) {
        return majSeance(existante.id, { ...donnees, statut: 'PLANIFIEE' });
    }

    return deballer(
        await supabase()
            .from(TABLES.SOUTENANCE)
            .insert({ ...donnees, statut: 'PLANIFIEE' })
            .select()
            .single()
    );
}

export async function modifier(id, changements) {
    const actuelle = await chargerSeance(id);
    exigerStatut(actuelle, STATUTS_MODIFIABLES);

    if (changements.salle_id) await exigerSalleDisponible(changements.salle_id);
    await exigerCreneauLibre({ ...actuelle, ...changements }, id);

    // Les convocations déjà émises ne sont plus valables
    const seance = await majSeance(id, { ...changements, statut: 'PLANIFIEE' });
    await majThese(seance.these_id, 'VALIDE');
    await supprimerConvocations(id);
    return seance;
}

export async function annuler(id) {
    exigerStatut(await chargerSeance(id), STATUTS_MODIFIABLES);

    const seance = await majSeance(id, { statut: 'ANNULEE' });
    await majThese(seance.these_id, 'VALIDE');
    await supprimerConvocations(id);
    return seance;
}

export async function convoquer(id) {
    exigerStatut(await chargerSeance(id), ['PLANIFIEE']);

    const seance = await majSeance(id, { statut: 'CONVOQUEE' });
    await majThese(seance.these_id, 'CONVOQUE');
    return seance;
}
