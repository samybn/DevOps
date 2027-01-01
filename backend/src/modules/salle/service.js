import { getSupabaseClient } from '../../config/supabase.js';

const supabase = () => getSupabaseClient()
const TABLE = 'salle';

export async function getAllSalles() {
    const { data, error } = await supabase()
        .from(TABLE)
        .select('*')
        .order('bloc')
        .order('numero');

    return { data, error }
}

export async function getSalleById(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .select('*')
        .eq('id', id)
        .maybeSingle();

    return { data, error }
}

export async function createSalle(salle) {
    const { data, error } = await supabase()
        .from(TABLE)
        .insert(salle)
        .select()
        .single();

    return { data, error }
}

export async function updateSalle(id, changements) {
    const { data, error } = await supabase()
        .from(TABLE)
        .update(changements)
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error }
}

// echoue si une soutenance utilise la salle
export async function deleteSalle(id) {
    const { data, error } = await supabase()
        .from(TABLE)
        .delete()
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error }
}


export async function getSallesActives() {
    const { data, error } = await supabase()
        .from(TABLE)
        .select('*')
        .eq('est_active', true)
        .order('bloc')
        .order('numero');

    return { data, error }
}