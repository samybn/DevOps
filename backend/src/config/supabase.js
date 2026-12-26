import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { TABLES } from './schema.js';

dotenv.config({
    path: new URL('../../../.env', import.meta.url),
});

let supabaseInstance = null;

export function getSupabaseClient() {
    const url = process.env.SUPABASE_URL;
    const secretKey = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secretKey) {
        throw new Error(
            'Variables SUPABASE_URL ou SUPABASE_SECRET_KEY manquantes.'
        );
    }

    if (!supabaseInstance) {
        supabaseInstance = createClient(url, secretKey, {
            auth: {
                autoRefreshToken: false,
                persistSession: false,
                detectSessionInUrl: false,
            },
        });
    }

    return supabaseInstance;
}

export async function testerConnexion() {
    try {
        const supabase = getSupabaseClient();

        const { error } = await supabase
            .from(TABLES.USERS)
            .select('id')
            .limit(1);

        if (error) {
            return {
                ok: false,
                error: error.message,
            };
        }

        return { ok: true };
    } catch (err) {
        return {
            ok: false,
            error: err.message,
        };
    }
}