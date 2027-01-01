import jwt from 'jsonwebtoken';
import {
    JWT_ISSUER,
    SESSION_COOKIE_NAME,
    SESSION_TTL_SECONDS,
    getJwtSecret,
} from '../config/auth.js';
import { COLUMNS, TABLES } from '../config/schema.js';
import { getSupabaseClient } from '../config/supabase.js';
import { createHttpError } from '../utils/httpError.js';

const PREF_TOKENS_VALID_AFTER = 'tokens_valid_after_ms';

function sanitizePreferences(raw) {
    if (!raw || typeof raw !== 'object') {
        return {
            notifications: true,
            langue: 'fr',
            theme: 'clair',
        };
    }
    const clean = { ...raw };
    delete clean[PREF_TOKENS_VALID_AFTER];
    return clean;
}

/**
 * Formate un profil Supabase pour req.user et les réponses API.
 * Expose `hdr` à partir de la colonne exacte `habiliation_diriger_rech`
 * et masque les métadonnées internes de révocation de session.
 */
export function mapProfileToUser(profile) {
    if (!profile) return null;
    return {
        id: profile.id,
        email: profile.email,
        nom: profile.nom,
        prenom: profile.prenom,
        role: profile.role,
        grade: profile.grade || null,
        hdr: Boolean(profile[COLUMNS.PROFILE_HDR]),
        etablissement: profile.etablissement,
        departement: profile.departement,
        laboratoire: profile.laboratoire || null,
        matricule: profile.matricule,
        date_naissance: profile.date_naissance,
        telephone: profile.telephone || null,
        actif: Boolean(profile.actif),
        preferences: sanitizePreferences(profile.preferences),
        updated_at: profile.updated_at || null,
    };
}

export function signSessionToken(user, options = {}) {
    const secret = options.secret || getJwtSecret();
    return jwt.sign(
        {
            sub: user.id,
            role: user.role,
            email: user.email,
            typ: 'session',
            tv: options.issuedAtMs ?? Date.now(),
        },
        secret,
        {
            expiresIn: options.expiresIn || SESSION_TTL_SECONDS,
            issuer: JWT_ISSUER,
        }
    );
}

export function extractSessionToken(req) {
    const cookieToken = req.cookies?.[SESSION_COOKIE_NAME];
    if (cookieToken && typeof cookieToken === 'string') {
        return cookieToken;
    }

    const authHeader = req.headers?.authorization;
    if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
        const bearer = authHeader.slice(7).trim();
        if (bearer) return bearer;
    }

    return null;
}

/**
 * Révoque côté serveur les sessions actives d'un utilisateur lors du logout
 * (sans migration BDD : stocke un horodatage minimal dans profile.preferences).
 */
export async function revokerSessionsDepuisToken(
    token,
    { supabaseClient, jwtSecret, nowMs = Date.now() } = {}
) {
    if (!token) return { revoked: false };

    let payload;
    try {
        const secret = jwtSecret || getJwtSecret();
        payload = jwt.verify(token, secret, { issuer: JWT_ISSUER });
    } catch {
        return { revoked: false };
    }

    if (payload?.typ !== 'session' || !payload?.sub) {
        return { revoked: false };
    }

    try {
        const supabase = supabaseClient || getSupabaseClient();
        const { data: profile, error: readErr } = await supabase
            .from(TABLES.PROFILE)
            .select('preferences')
            .eq('id', payload.sub)
            .maybeSingle();

        if (readErr || !profile) {
            return { revoked: false };
        }

        const nextPrefs = {
            ...(profile.preferences && typeof profile.preferences === 'object'
                ? profile.preferences
                : {}),
            [PREF_TOKENS_VALID_AFTER]: nowMs,
        };

        const { error: updateErr } = await supabase
            .from(TABLES.PROFILE)
            .update({
                preferences: nextPrefs,
                updated_at: new Date(nowMs).toISOString(),
            })
            .eq('id', payload.sub);

        if (updateErr) {
            console.warn('Révocation session non persistée :', updateErr.message);
            return { revoked: false };
        }

        return { revoked: true, userId: payload.sub };
    } catch (err) {
        console.warn('Révocation session ignorée :', err.message);
        return { revoked: false };
    }
}

/**
 * Fabrique le middleware requireAuth (injectable pour les tests unitaires).
 */
export function createRequireAuth({ supabaseClient, jwtSecret } = {}) {
    return async function requireAuth(req, res, next) {
        try {
            const token = extractSessionToken(req);
            if (!token) {
                throw createHttpError(401, 'Authentification requise.');
            }

            const secret = jwtSecret || getJwtSecret();
            let payload;
            try {
                payload = jwt.verify(token, secret, { issuer: JWT_ISSUER });
            } catch {
                throw createHttpError(401, 'Session invalide ou expirée.');
            }

            if (payload?.typ !== 'session' || !payload?.sub) {
                throw createHttpError(401, 'Jeton de session invalide.');
            }

            const supabase = supabaseClient || getSupabaseClient();
            const { data: profile, error } = await supabase
                .from(TABLES.PROFILE)
                .select('*')
                .eq('id', payload.sub)
                .maybeSingle();

            if (error) {
                throw createHttpError(
                    500,
                    'Impossible de vérifier le compte utilisateur.'
                );
            }
            if (!profile) {
                throw createHttpError(401, 'Compte introuvable.');
            }
            if (!profile.actif) {
                throw createHttpError(
                    403,
                    'Votre compte a été désactivé par l’administration.'
                );
            }

            const validAfterMs = Number(profile.preferences?.[PREF_TOKENS_VALID_AFTER]);
            const tokenIssuedMs =
                typeof payload.tv === 'number'
                    ? payload.tv
                    : typeof payload.iat === 'number'
                      ? payload.iat * 1000
                      : 0;
            if (Number.isFinite(validAfterMs) && validAfterMs > 0 && tokenIssuedMs < validAfterMs) {
                throw createHttpError(
                    401,
                    'Session expirée ou déconnectée. Veuillez vous reconnecter.'
                );
            }

            req.user = mapProfileToUser(profile);
            return next();
        } catch (err) {
            return next(err);
        }
    };
}

export const requireAuth = createRequireAuth();

/**
 * Vérifie que l'utilisateur connecté possède l'un des rôles autorisés.
 */
export function requireRole(...allowedRoles) {
    const roles = new Set(allowedRoles.flat().filter(Boolean));
    return function checkRole(req, res, next) {
        if (!req.user) {
            return next(createHttpError(401, 'Authentification requise.'));
        }
        if (roles.size > 0 && !roles.has(req.user.role)) {
            return next(
                createHttpError(
                    403,
                    "Vous n'avez pas les droits nécessaires pour accéder à cette ressource."
                )
            );
        }
        return next();
    };
}
