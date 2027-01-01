import { getSupabaseClient } from "../../config/supabase.js";
import { TABLES } from "../../config/schema.js";

const supabase = () => getSupabaseClient()


export async function getManuscritFinal(theseId) {
    const { data, error } = await supabase()
        .from(TABLES.MANUSCRIT)
        .select('*')
        .eq('these_id', theseId)
        .eq('statut', 'valide')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
        
    return { data, error };
}