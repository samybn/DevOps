import { getSupabaseClient } from '../config/supabase.js';
import { TABLES } from '../config/schema.js';

export const TYPES_NOTIFICATION = Object.freeze([
    'info',
    'success',
    'warning',
    'error',
]);

/**
 * Crée une notification pour un utilisateur dans la table `notification`.
 */
export async function creerNotification(
    { userId, theseId = null, titre, message, type = 'info', lien = null },
    supabaseClient
) {
    if (!userId) {
        throw new Error('userId est requis pour créer une notification.');
    }
    if (!titre || !String(titre).trim()) {
        throw new Error('titre est requis pour créer une notification.');
    }
    if (!message || !String(message).trim()) {
        throw new Error('message est requis pour créer une notification.');
    }
    if (!TYPES_NOTIFICATION.includes(type)) {
        throw new Error(
            `Type de notification invalide : "${type}". Valeurs autorisées : ${TYPES_NOTIFICATION.join(', ')}.`
        );
    }

    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase
        .from(TABLES.NOTIFICATION)
        .insert({
            user_id: userId,
            these_id: theseId,
            titre: String(titre).trim(),
            message: String(message).trim(),
            type,
            lien,
            lu: false,
        })
        .select('*')
        .single();

    if (error) {
        throw new Error(
            `Erreur lors de la création de la notification : ${error.message}`
        );
    }

    return data;
}

/**
 * Crée la même notification pour plusieurs utilisateurs (dédupliqués).
 */
export async function creerNotificationsPourPlusieurs(
    userIds,
    { theseId = null, titre, message, type = 'info', lien = null },
    supabaseClient
) {
    const idsUniques = [...new Set((userIds || []).filter(Boolean))];
    if (idsUniques.length === 0) {
        return [];
    }
    if (!titre || !String(titre).trim()) {
        throw new Error('titre est requis pour créer des notifications.');
    }
    if (!message || !String(message).trim()) {
        throw new Error('message est requis pour créer des notifications.');
    }
    if (!TYPES_NOTIFICATION.includes(type)) {
        throw new Error(
            `Type de notification invalide : "${type}". Valeurs autorisées : ${TYPES_NOTIFICATION.join(', ')}.`
        );
    }

    const supabase = supabaseClient || getSupabaseClient();

    const rows = idsUniques.map((userId) => ({
        user_id: userId,
        these_id: theseId,
        titre: String(titre).trim(),
        message: String(message).trim(),
        type,
        lien,
        lu: false,
    }));

    const { data, error } = await supabase
        .from(TABLES.NOTIFICATION)
        .insert(rows)
        .select('*');

    if (error) {
        throw new Error(
            `Erreur lors de la création des notifications : ${error.message}`
        );
    }

    return data || [];
}

/**
 * Variante non bloquante : une notification en échec ne doit jamais annuler
 * l'action métier déjà enregistrée (validation, avis, soumission...).
 */
export async function notifierSansBloquer(userIds, contenu, supabaseClient) {
    try {
        return await creerNotificationsPourPlusieurs(userIds, contenu, supabaseClient);
    } catch (err) {
        console.warn('Notification ignorée :', err.message);
        return [];
    }
}
