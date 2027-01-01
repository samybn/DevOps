/**
 * Rate limiter HTTP en mémoire (sans dépendance native ni externe).
 * S'appuie sur `req.ip` (nécessite `app.set('trust proxy', 1)` derrière Nginx).
 */
export function createRateLimiter({
    windowMs = 15 * 60 * 1000,
    max = 10,
    message = 'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
    keyGenerator = (req) => req.ip || req.socket?.remoteAddress || 'unknown',
} = {}) {
    const store = new Map();

    const cleanupTimer = setInterval(() => {
        const now = Date.now();
        for (const [key, entry] of store.entries()) {
            if (now >= entry.resetAt) {
                store.delete(key);
            }
        }
    }, Math.max(windowMs, 60 * 1000));
    if (typeof cleanupTimer.unref === 'function') {
        cleanupTimer.unref();
    }

    return function rateLimitMiddleware(req, res, next) {
        const now = Date.now();
        const key = String(keyGenerator(req) || 'unknown');
        let entry = store.get(key);

        if (!entry || now >= entry.resetAt) {
            entry = { count: 0, resetAt: now + windowMs };
            store.set(key, entry);
        }

        entry.count += 1;

        const remaining = Math.max(0, max - entry.count);
        const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

        res.setHeader('RateLimit-Limit', String(max));
        res.setHeader('RateLimit-Remaining', String(remaining));
        res.setHeader('RateLimit-Reset', String(resetSeconds));

        if (entry.count > max) {
            res.setHeader('Retry-After', String(resetSeconds));
            return res.status(429).json({ error: message });
        }

        return next();
    };
}

// Routes sensibles non authentifiées (anti brute-force / anti-spam)
export const authStrictLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 10,
    message: 'Trop de tentatives. Veuillez réessayer dans quelques minutes.',
});

// Routes d'authentification secondaires (connectées)
export const authGeneralLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 60,
    message: 'Trop de requêtes. Veuillez patienter quelques minutes.',
});
