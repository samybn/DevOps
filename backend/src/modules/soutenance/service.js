import { getSupabaseClient } from '../../config/supabase.js';

const TABLE = 'soutenance';
const supabase = () => getSupabaseClient()

// La soutenance + sa these + sa salle
const COLONNES = `
    *,
    these (id, numero_dossier, titre),
    salle (id, numero, bloc, localisation)
`;

// par date et heure
export async function getAllSoutenances() {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .order('date_soutenance')
        .order('heure_debut');

    return { data, error };
}

export async function getSoutenanceById(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('id', id)
        .maybeSingle();

    return { data, error };
}

export async function createSoutenance(soutenance) {
    const { data, error } = await supabase()
        .from(TABLE)
        .insert(soutenance)
        .select()
        .single();

    return { data, error };
}

export async function updateSoutenance(id, changements) {
    const { data, error } = await supabase()
        .from(TABLE)
        .update(changements)
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}

export async function deleteSoutenance(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .delete()
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}

export async function getSoutenanceByThese(these) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('these_id', these)
        .maybeSingle();

    return { data, error }
}