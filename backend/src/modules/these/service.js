import { TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';

const supabase = () => getSupabaseClient()
const TABLE = TABLES.THESE;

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

/** Profils actifs sélectionnables pour créer une thèse (champs minimaux uniquement). */
export async function getActeursPourThese(supabaseClient) {
    const db = supabaseClient || supabase();
    const [docRes, dirRes] = await Promise.all([
        db
            .from(TABLES.PROFILE)
            .select('id, nom, prenom, role, matricule, departement, laboratoire')
            .eq('role', 'doctorant')
            .eq('actif', true)
            .order('nom'),
        db
            .from(TABLES.PROFILE)
            .select('id, nom, prenom, role, grade, departement, laboratoire')
            .in('role', ['directeur', 'jury'])
            .eq('actif', true)
            .order('nom'),
    ]);

    if (docRes.error) return { data: null, error: docRes.error };
    if (dirRes.error) return { data: null, error: dirRes.error };

    const directeurs = (dirRes.data || []).filter((p) => p.role === 'directeur');
    const coDirecteurs = dirRes.data || [];

    return {
        data: {
            doctorants: docRes.data || [],
            directeurs,
            coDirecteurs,
        },
        error: null,
    };
}