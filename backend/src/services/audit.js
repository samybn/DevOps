import { getSupabaseClient } from '../config/supabase.js';
import { TABLES } from '../config/schema.js';

/**
 * Extrait l'adresse IP client depuis une requête Express (supporte Nginx x-forwarded-for).
 */
export function getClientIp(req) {
    if (!req) return null;
    const forwarded = req.headers?.['x-forwarded-for'];
    if (typeof forwarded === 'string' && forwarded.trim()) {
        return forwarded.split(',')[0].trim();
    }
    return req.ip || req.socket?.remoteAddress || null;
}

/**
 * Enregistre une entrée de traçabilité dans la table `audit_logs`.
 * Retourne { ok, data, error } pour éviter de bloquer une action métier en cas d'échec mineur d'audit.
 */
export async function enregistrerAudit(
    {
        userId = null,
        action,
        entite,
        entiteId = null,
        details = null,
        ipAddress = null,
    },
    supabaseClient
) {
    if (!action || !String(action).trim()) {
        throw new Error('action est requise pour enregistrer un audit.');
    }
    if (!entite || !String(entite).trim()) {
        throw new Error('entite est requise pour enregistrer un audit.');
    }

    try {
        const supabase = supabaseClient || getSupabaseClient();

        const { data, error } = await supabase
            .from(TABLES.AUDIT_LOGS)
            .insert({
                user_id: userId,
                action: String(action).trim().toUpperCase(),
                entite: String(entite).trim(),
                entite_id: entiteId,
                details,
                ip_address: ipAddress,
            })
            .select('*')
            .single();

        if (error) {
            console.error('Échec écriture audit_logs :', error.message);
            return { ok: false, data: null, error: error.message };
        }

        return { ok: true, data, error: null };
    } catch (err) {
        console.error('Échec écriture audit_logs :', err.message);
        return { ok: false, data: null, error: err.message };
    }
}
