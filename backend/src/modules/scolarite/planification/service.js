import { getSupabaseClient } from '../../../config/supabase.js';
import { RPCS, TABLES } from '../../../config/schema.js';
import { getTheseById, getThesesByStatut, updateThese } from '../../these/service.js';
import { updateSoutenance } from '../../soutenance/service.js'

const supabase = () => getSupabaseClient();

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


export async function getThesesAPlanifier() {
    const { data: theses, error: theseErr } = await getThesesByStatut('VALIDE');
    if (theseErr) return { data: null, error: theseErr };

    const resultat = (theses || []).filter((these) => {
        const soutenance = these.soutenance?.[0] ?? these.soutenance ?? null;
        if (soutenance && soutenance.statut !== 'ANNULEE') return false;

        const rapporteurs = (these.jury_member || []).filter(
            (m) => m.qualite === 'RAPPORTEUR'
        );
        if (rapporteurs.length === 0) return false;

        return rapporteurs.every((r) =>
            ['FAVORABLE', 'DEFAVORABLE', 'RESERVES'].includes(r.rapport_statut)
        ) && !rapporteurs.some((r) => r.rapport_statut === 'DEFAVORABLE');
    });

    return { data: resultat, error: null };
}


export async function conflitSalle(soutenance, ignoreId = null) {
    const { data, error } = await supabase().rpc(RPCS.VERIFIER_CONFLIT_SALLE, {
        p_salle_id: soutenance.salle_id,
        p_date: soutenance.date_soutenance,
        p_heure_debut: soutenance.heure_debut,
        p_duree_min: soutenance.duree_minutes ?? 180,
        p_ignore_soutenance_id: ignoreId,
    });

    return { data, error };
}


export async function conflitsJury(soutenance, ignoreId = null) {
    const { data: these, error: erreurThese } = await getTheseById(soutenance.these_id);
    if (erreurThese || !these) {
        return { data: null, error: erreurThese ?? new Error('Thèse introuvable') };
    }

    const { data: seances, error } = await supabase()
        .from(TABLES.SOUTENANCE)
        .select(
            `id, heure_debut, duree_minutes,
             these:these!soutenances_these_id_fkey (
                 jury_member!jury_member_these_id_fkey (membre_id, email)
             )`
        )
        .eq('date_soutenance', soutenance.date_soutenance)
        .neq('statut', 'ANNULEE');

    if (error) return { data: null, error };

    const occupes = new Set(
        seances
            .filter((s) => s.id !== ignoreId && seChevauchent(soutenance, s))
            .flatMap((s) => (s.these?.jury_member || []).flatMap(clesMembre))
    );

    const noms = (these.jury_member || [])
        .filter((m) => clesMembre(m).some((cle) => occupes.has(cle)))
        .map((m) => m.nom_complet);

    return { data: noms, error: null };
}



export async function updatePlanification(id, changements) {
    const { data: seance, error } = await updateSoutenance(id, { ...changements, statut: 'PLANIFIEE' })

    if (error || !seance) return { data: null, error };

    const { error: erreurThese } = await updateThese(seance.these_id, { statut: 'VALIDE' });

    await supabase().from(TABLES.CONVOCATION).delete().eq('soutenance_id', id);

    return { data: seance, error: erreurThese };
}


export async function annulerPlanification(id) {
    const { data: seance, error } = await updateSoutenance(id, { statut: 'ANNULEE' })

    if (error || !seance) 
        return { data: null, error };

    const { error: erreurThese } = await updateThese(seance.these_id, { statut: 'VALIDE' });

    await supabase().from(TABLES.CONVOCATION).delete().eq('soutenance_id', id);

    return { data: seance, error: erreurThese };
}



export async function convoquerPlanification(id) {
    const { data: seance, error } = await updateSoutenance(id, { statut: 'CONVOQUEE' })

    if (error || !seance) return { data: null, error };

    const { error: erreurThese } = await updateThese(seance.these_id, { statut: 'CONVOQUE' });

    return { data: seance, error: erreurThese };
}