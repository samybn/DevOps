import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
    ACTIVATION_TTL,
    JWT_ISSUER,
    RESET_TTL,
    getAppUrl,
    getJwtSecret,
} from '../config/auth.js';
import { envoyerEmail, getEmailProvider } from '../services/email.js';
import { createHttpError } from './httpError.js';

const PURPOSES = Object.freeze({
    ACTIVATION: 'activation',
    RESET: 'reset',
});

/**
 * Empreinte courte du password_hash actuel (ou 'EMPTY' si le compte n'est pas encore activé).
 * Permet d'invalider automatiquement le lien dès que le mot de passe change (usage unique sans migration BDD).
 */
export function getPasswordFingerprint(passwordHash) {
    if (!passwordHash) return 'EMPTY';
    return crypto
        .createHash('sha256')
        .update(String(passwordHash))
        .digest('hex')
        .slice(0, 16);
}

/**
 * Génère un JWT signé d'activation (48 h) ou de réinitialisation de mot de passe (30 min).
 */
export function creerTokenMotDePasse(user, purpose = PURPOSES.RESET, options = {}) {
    if (!user?.id || !user?.email) {
        throw new Error('user (id, email) requis pour créer le lien mot de passe.');
    }
    if (purpose !== PURPOSES.ACTIVATION && purpose !== PURPOSES.RESET) {
        throw new Error(`Type de lien invalide : "${purpose}".`);
    }

    const secret = options.secret || getJwtSecret();
    const expiresIn =
        options.expiresIn ||
        (purpose === PURPOSES.ACTIVATION ? ACTIVATION_TTL : RESET_TTL);

    const token = jwt.sign(
        {
            sub: user.id,
            email: user.email,
            purpose,
            fp: getPasswordFingerprint(user.password_hash),
        },
        secret,
        { expiresIn, issuer: JWT_ISSUER }
    );

    return { token, purpose, expiresIn };
}

/**
 * Vérifie la signature et l'expiration du token (sans encore le comparer au password_hash en base).
 */
export function decoderTokenMotDePasse(token, options = {}) {
    if (!token || typeof token !== 'string') {
        throw createHttpError(400, 'Jeton de réinitialisation manquant.');
    }

    const secret = options.secret || getJwtSecret();
    let payload;
    try {
        payload = jwt.verify(token, secret, { issuer: JWT_ISSUER });
    } catch {
        throw createHttpError(
            400,
            'Ce lien est invalide ou a expiré. Veuillez en demander un nouveau.'
        );
    }

    if (
        !payload?.sub ||
        (payload.purpose !== PURPOSES.ACTIVATION &&
            payload.purpose !== PURPOSES.RESET)
    ) {
        throw createHttpError(400, 'Ce lien est invalide.');
    }

    return payload;
}

/**
 * Vérifie que le token correspond bien à l'utilisateur ET n'a pas déjà été consommé.
 */
export function verifierTokenMotDePasse(token, user, options = {}) {
    const payload = decoderTokenMotDePasse(token, options);

    if (!user || payload.sub !== user.id) {
        throw createHttpError(400, 'Ce lien ne correspond à aucun compte valide.');
    }

    const currentFp = getPasswordFingerprint(user.password_hash);
    if (payload.fp !== currentFp) {
        throw createHttpError(
            400,
            'Ce lien a déjà été utilisé. Veuillez en demander un nouveau si nécessaire.'
        );
    }

    return payload;
}

export function construireLienMotDePasse(token, purpose = PURPOSES.RESET, baseUrl) {
    const base = (baseUrl || getAppUrl()).replace(/\/+$/, '');
    return `${base}/reset-password?token=${encodeURIComponent(token)}&mode=${encodeURIComponent(purpose)}`;
}

/**
 * Génère un lien signé à usage unique (activation 48 h ou reset 30 min) et l'envoie via services/email.js.
 */
export async function envoyerLienMotDePasse(
    user,
    purpose = PURPOSES.RESET,
    options = {}
) {
    const { token, expiresIn } = creerTokenMotDePasse(user, purpose, options);
    const url = construireLienMotDePasse(token, purpose, options.baseUrl);
    const estActivation = purpose === PURPOSES.ACTIVATION;
    const nomAffiche =
        [user.prenom, user.nom].filter(Boolean).join(' ').trim() || user.email;
    const dureeTexte = estActivation ? '48 heures' : '30 minutes';

    const subject = estActivation
        ? 'Activation de votre compte — Soutenances de Doctorat'
        : 'Réinitialisation de votre mot de passe — Soutenances de Doctorat';

    const text = estActivation
        ? `Bonjour ${nomAffiche},\n\nVotre compte sur le portail Soutenances de Doctorat a été créé.\nDéfinissez votre mot de passe via ce lien (valable ${dureeTexte}) :\n${url}\n\nCe lien est à usage unique.`
        : `Bonjour ${nomAffiche},\n\nVous avez demandé la réinitialisation de votre mot de passe.\nChoisissez un nouveau mot de passe via ce lien (valable ${dureeTexte}) :\n${url}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez ce message.`;

    const html = estActivation
        ? `<p>Bonjour <strong>${nomAffiche}</strong>,</p><p>Votre compte sur le portail <em>Soutenances de Doctorat</em> a été créé par l'administration.</p><p><a href="${url}">Activer mon compte et définir mon mot de passe</a></p><p>Ce lien est personnel, à usage unique et valable <strong>${dureeTexte}</strong>.</p>`
        : `<p>Bonjour <strong>${nomAffiche}</strong>,</p><p>Vous avez demandé la réinitialisation de votre mot de passe sur le portail <em>Soutenances de Doctorat</em>.</p><p><a href="${url}">Réinitialiser mon mot de passe</a></p><p>Ce lien est à usage unique et valable <strong>${dureeTexte}</strong>. Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>`;

    const provider = options.provider || getEmailProvider();
    if (provider === 'mock') {
        console.info(
            `[LIEN ${purpose.toUpperCase()} - DEV] email=${user.email} | expire=${expiresIn} | url=${url}`
        );
    }

    const emailResult = await envoyerEmail(
        { to: user.email, subject, text, html },
        options
    );

    return {
        ok: true,
        purpose,
        expiresIn,
        token,
        url,
        emailResult,
    };
}

export { PURPOSES as PASSWORD_LINK_PURPOSES };
