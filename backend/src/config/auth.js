export const SESSION_COOKIE_NAME = 'soutenances_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 jours
export const ACTIVATION_TTL = '48h';
export const RESET_TTL = '30m';
export const MIN_PASSWORD_LENGTH = 8;
export const JWT_ISSUER = 'soutenances-api';

export const ROLES_VALIDES = Object.freeze([
    'doctorant',
    'directeur',
    'departement',
    'jury',
    'scolarite',
    'admin',
]);

export const ROLE_HOME_PATHS = Object.freeze({
    doctorant: '/doctorant',
    directeur: '/directeur/doctorants',
    departement: '/departement/validations',
    jury: '/jury/theses',
    scolarite: '/scolarite',
    admin: '/admin/utilisateurs',
});

export function getJwtSecret() {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 16) {
        throw new Error(
            'Variable JWT_SECRET manquante ou trop courte (minimum 16 caractères).'
        );
    }
    return secret;
}

export function getAppUrl() {
    const raw = process.env.APP_URL || 'http://localhost:5173';
    return raw.trim().replace(/\/+$/, '');
}

export function getSessionCookieOptions() {
    const forceSecure = String(process.env.COOKIE_SECURE || '')
        .trim()
        .toLowerCase();
    const isHttps = getAppUrl().startsWith('https://');
    const secure =
        forceSecure === 'true'
            ? true
            : forceSecure === 'false'
              ? false
              : process.env.NODE_ENV === 'production' && isHttps;

    return {
        httpOnly: true,
        sameSite: 'lax',
        secure,
        path: '/',
        maxAge: SESSION_TTL_SECONDS * 1000,
    };
}
