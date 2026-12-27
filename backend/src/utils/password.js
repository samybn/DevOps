import crypto from 'node:crypto';
import legacySha256Hash from './hash.js';
import { MIN_PASSWORD_LENGTH } from '../config/auth.js';

const SCRYPT_PREFIX = 'scrypt';
const SCRYPT_KEY_LENGTH = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };
const SHA256_HEX_REGEX = /^[a-f0-9]{64}$/i;

function timingSafeHexEqual(aHex, bHex) {
    if (typeof aHex !== 'string' || typeof bHex !== 'string') return false;
    if (aHex.length !== bHex.length) return false;
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    if (a.length !== b.length || a.length === 0) return false;
    return crypto.timingSafeEqual(a, b);
}

/**
 * Hashe un mot de passe avec scrypt (natif Node.js) + sel aléatoire unique.
 * Format stocké : scrypt$<saltHex>$<derivedHex>
 */
export function hashPassword(password) {
    if (typeof password !== 'string' || password.length === 0) {
        throw new Error('Le mot de passe est requis pour le hashage.');
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto
        .scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS)
        .toString('hex');
    return `${SCRYPT_PREFIX}$${salt}$${derived}`;
}

export function isLegacySha256Hash(storedHash) {
    return typeof storedHash === 'string' && SHA256_HEX_REGEX.test(storedHash);
}

/**
 * Vérifie un mot de passe contre :
 * - le format scrypt salé (recommandé)
 * - l'ancien format SHA-256 de hash.js (PR #3), avec needsRehash=true pour migration automatique au login
 */
export function verifyPassword(password, storedHash) {
    if (
        typeof password !== 'string' ||
        password.length === 0 ||
        typeof storedHash !== 'string' ||
        storedHash.length === 0
    ) {
        return { valid: false, needsRehash: false };
    }

    if (storedHash.startsWith(`${SCRYPT_PREFIX}$`)) {
        const parts = storedHash.split('$');
        if (parts.length !== 3) {
            return { valid: false, needsRehash: false };
        }
        const [, salt, expectedHex] = parts;
        const derivedHex = crypto
            .scryptSync(password, salt, SCRYPT_KEY_LENGTH, SCRYPT_PARAMS)
            .toString('hex');
        return {
            valid: timingSafeHexEqual(derivedHex, expectedHex),
            needsRehash: false,
        };
    }

    if (isLegacySha256Hash(storedHash)) {
        const candidateHex = legacySha256Hash(password);
        const valid = timingSafeHexEqual(
            candidateHex.toLowerCase(),
            storedHash.toLowerCase()
        );
        return {
            valid,
            needsRehash: valid,
        };
    }

    return { valid: false, needsRehash: false };
}

export function validatePasswordStrength(password) {
    if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
        return {
            ok: false,
            error: `Le mot de passe doit contenir au moins ${MIN_PASSWORD_LENGTH} caractères.`,
        };
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
        return {
            ok: false,
            error: 'Le mot de passe doit contenir au moins une lettre et un chiffre.',
        };
    }
    return { ok: true };
}
