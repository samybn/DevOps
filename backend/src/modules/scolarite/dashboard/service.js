import { getSupabaseClient } from '../../../config/supabase.js';
import { TABLES } from '../../../config/schema.js';
import { deballer } from '../../../utils/resultat.js';
import { getThesesAPlanifier, listerSeances } from '../planification/service.js';

const supabase = () => getSupabaseClient();

export async function getTableauDeBord(maintenant = new Date()) {
    const [aPlanifier, seances, convocations, attestations] = await Promise.all([
        getThesesAPlanifier(),
        listerSeances(),
        supabase().from(TABLES.CONVOCATION).select('id').in('statut_envoi', ['A_ENVOYER', 'ECHEC']),
        supabase().from(TABLES.ATTESTATION).select('id').eq('statut', 'VALIDE'),
    ]);

    const mois = maintenant.toISOString().slice(0, 7); // AAAA-MM
    const dossiersRecents = [...seances]
        .sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))
        .slice(0, 5);

    return {
        compteurs: {
            aPlanifier: aPlanifier.length,
            convocationsAEnvoyer: deballer(convocations).length,
            soutenancesCeMois: seances.filter(
                (s) => s.statut !== 'ANNULEE' && s.date_soutenance.startsWith(mois)
            ).length,
            attestationsDelivrees: deballer(attestations).length,
        },
        dossiersRecents,
        aPlanifier: aPlanifier.slice(0, 5),
    };
}
