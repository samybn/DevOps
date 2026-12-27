import { TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { createHttpError } from '../../utils/httpError.js';

export async function listerNotifications(
    userId,
    { limit = 20 } = {},
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();
    const safeLimit = Math.min(Math.max(Number(limit) || 20, 1), 100);

    const { data, error } = await supabase
        .from(TABLES.NOTIFICATION)
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(safeLimit);

    if (error) {
        throw createHttpError(
            500,
            'Impossible de charger les notifications.'
        );
    }

    const { count, error: countErr } = await supabase
        .from(TABLES.NOTIFICATION)
        .select('*', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('lu', false);

    if (countErr) {
        throw createHttpError(
            500,
            'Impossible de compter les notifications non lues.'
        );
    }

    return {
        notifications: data || [],
        unreadCount: count || 0,
    };
}

export async function marquerNotificationLue(
    userId,
    notificationId,
    supabaseClient
) {
    const supabase = supabaseClient || getSupabaseClient();

    const { data, error } = await supabase
        .from(TABLES.NOTIFICATION)
        .update({ lu: true })
        .eq('id', notificationId)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();

    if (error) {
        throw createHttpError(
            500,
            'Impossible de mettre à jour la notification.'
        );
    }
    if (!data) {
        throw createHttpError(404, 'Notification introuvable.');
    }

    return data;
}

export async function marquerToutesNotificationsLues(userId, supabaseClient) {
    const supabase = supabaseClient || getSupabaseClient();

    const { error } = await supabase
        .from(TABLES.NOTIFICATION)
        .update({ lu: true })
        .eq('user_id', userId)
        .eq('lu', false);

    if (error) {
        throw createHttpError(
            500,
            'Impossible de marquer les notifications comme lues.'
        );
    }

    return { ok: true };
}
