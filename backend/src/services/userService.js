import { getSupabaseClient } from '../config/supabase.js';

const TABLE = 'users';
const supabase = getSupabaseClient()


export async function getAllUsers() {
    const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .order('created_at', { ascending: true })

    return { data, error };
}


export async function getUserById(id) {
    const { data, error } = await supabase
        .from(TABLE)
        .select('*')
        .eq('id', id)
        .maybeSingle();

    return { data, error };
}


export async function createUser(user) {
    const { data, error } = await supabase
        .from(TABLE)
        .insert(user)
        .select()
        .single();

    return { data, error };
}


export async function updateUser(id, changements) {
    const { data, error } = await supabase
        .from(TABLE)
        .update(changements)
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}


export async function deleteUser(id) {
    const { data, error } = await supabase
        .from(TABLE)
        .delete()
        .eq('id', id)
        .select()
        .maybeSingle();

    return { data, error };
}