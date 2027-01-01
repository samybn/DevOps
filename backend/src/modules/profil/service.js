import { TABLES } from '../../config/schema.js';
import { getSupabaseClient } from '../../config/supabase.js';
import { mapProfileToUser } from '../../middlewares/auth.js';
import { enregistrerAudit } from '../../services/audit.js';
import { createHttpError } from '../../utils/httpError.js';

const CHAMPS_INTERDITS = [
    'id',
    'email',
    'role',
    'actif',
    'grade',
    'hdr',
    'habiliation_diriger_rech',
    'matricule',
    'date_naissance',
    'etablissement',
    'departement',
    'laboratoire',
];

export async function modifierMonProfil(
    currentUser,
    payload = {},
    ipAddress = null,
    supabaseClient
) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
        throw createHttpError(400, 'Corps de requête invalide.');
    }

    const champsRefuses = CHAMPS_INTERDITS.filter((key) =>
        Object.prototype.hasOwnProperty.call(payload, key)
    );
    if (champsRefuses.length > 0) {
        throw createHttpError(
            403,
            `Modification non autorisée des champs : ${champsRefuses.join(', ')}.`
        );
    }

    const updates = {};

    if (Object.prototype.hasOwnProperty.call(payload, 'telephone')) {
        const rawTel = payload.telephone;
        if (rawTel === null || rawTel === '') {
            updates.telephone = null;
        } else if (typeof rawTel === 'string') {
            const cleanTel = rawTel.trim();
            if (cleanTel.length > 30) {
                throw createHttpError(
                    400,
                    'Le numéro de téléphone ne doit pas dépasser 30 caractères.'
                );
            }
            updates.telephone = cleanTel || null;
        } else {
            throw createHttpError(
                400,
                'Format de numéro de téléphone invalide.'
            );
        }
    }

    const supabase = supabaseClient || getSupabaseClient();

    if (
        payload.preferences &&
        typeof payload.preferences === 'object' &&
        Object.prototype.hasOwnProperty.call(
            payload.preferences,
            'notifications'
        )
    ) {
        if (typeof payload.preferences.notifications !== 'boolean') {
            throw createHttpError(
                400,
                'La préférence notifications doit être un booléen.'
            );
        }
        // Lire les préférences brutes en BDD pour préserver les métadonnées internes (ex. révocation de session)
        const { data: existingProfile } = await supabase
            .from(TABLES.PROFILE)
            .select('preferences')
            .eq('id', currentUser.id)
            .maybeSingle();
        updates.preferences = {
            ...(existingProfile?.preferences && typeof existingProfile.preferences === 'object'
                ? existingProfile.preferences
                : currentUser.preferences || {}),
            notifications: payload.preferences.notifications,
        };
    }

    if (Object.keys(updates).length === 0) {
        throw createHttpError(400, 'Aucune modification valide fournie.');
    }

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from(TABLES.PROFILE)
        .update(updates)
        .eq('id', currentUser.id)
        .select('*')
        .single();

    if (error) {
        throw createHttpError(
            500,
            'Impossible de mettre à jour votre profil.'
        );
    }

    await enregistrerAudit(
        {
            userId: currentUser.id,
            action: 'MODIFICATION_PROFIL',
            entite: TABLES.PROFILE,
            entiteId: currentUser.id,
            details: { champsModifies: Object.keys(updates).filter((k) => k !== 'updated_at') },
            ipAddress,
        },
        supabase
    );

    return mapProfileToUser(data);
}
