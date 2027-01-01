import { getSupabaseClient } from '../../config/supabase.js';

const supabase = () => getSupabaseClient()
const TABLE = 'these';

// La these + noms du doctorant + des directeurs
const COLONNES = `
    *,
    doctorant:profile!theses_doctorant_id_fkey (id, nom, prenom, email),
    directeur:profile!theses_directeur_id_fkey (id, nom, prenom, grade),
    co_directeur:profile!theses_co_directeur_id_fkey (id, nom, prenom, grade)
`;


export async function getAllTheses() {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .order('created_at', { ascending: false });

    return { data, error };
}

export async function getTheseByDirecteur(directeurId) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('directeur_id', directeurId);

    return { data, error };
}

export async function getTheseByDoctorant(doctorantId) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('doctorant_id', doctorantId);

    return { data, error };
}

export async function getTheseById(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('id', id)
        .maybeSingle();

    return { data, error };
}


export async function createThese(these) {
    const { data, error } = await supabase()
        .from(TABLE)
        .insert(these)
        .select()
        .single();

    return { data, error };
}


export async function updateThese(id, changements) {
    const { data, error } = await supabase()
        .from(TABLE)
        .update(changements)
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}

// supprime aussi soutenance + manuscrits + jury
export async function deleteThese(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .delete()
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}

export async function getThesesByStatut(statut) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select(COLONNES)
        .eq('statut', statut);

    return { data, error }
}