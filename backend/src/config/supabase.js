import 'dotenv/config';
import { createAdminClient } from '@supabase/server/core';

export const supabase = createAdminClient();


export async function testerConnexion() {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SECRET_KEY;

    if (!url || !key) {
        return { ok: false, error: 'Variables SUPABASE_URL ou SUPABASE_SECRET_KEY manquantes.' };
    }

    try {
        // Requête HEAD sur la racine REST : vérifie l'URL et la clé
        const response = await fetch(`${url}/rest/v1/`, {
            method: 'HEAD',
            headers: {
                'apikey': key,
                'Authorization': `Bearer ${key}`,
            },
        });

        if (response.ok) {
            return { ok: true };
        } else {
            return { ok: false, error: `HTTP ${response.status}` };
        }
    } catch (err) {
        return { ok: false, error: err.message };
    }
}