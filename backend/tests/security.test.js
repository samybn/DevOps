import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { createRateLimiter } from '../src/middlewares/rateLimit.js';
import {
    createRequireAuth,
    mapProfileToUser,
    revokerSessionsDepuisToken,
    signSessionToken,
} from '../src/middlewares/auth.js';
import { modifierMonProfil } from '../src/modules/profil/service.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';

const TEST_SECRET = 'security_test_jwt_secret_key_123456';

function creerMockRes() {
    const headers = {};
    let statusCode = 200;
    let body = null;
    return {
        headers,
        getStatus: () => statusCode,
        getBody: () => body,
        setHeader: (k, v) => {
            headers[k.toLowerCase()] = v;
        },
        status: (code) => {
            statusCode = code;
            return {
                json: (payload) => {
                    body = payload;
                },
            };
        },
    };
}

test('app active trust proxy = 1 pour lire la vraie IP derrière Nginx', () => {
    assert.equal(app.get('trust proxy'), 1);
});

test('createRateLimiter autorise jusqu à max, bloque en 429 et isole chaque IP', () => {
    const limiter = createRateLimiter({ windowMs: 60_000, max: 2 });

    const reqA = { ip: '10.0.0.1' };
    const reqB = { ip: '10.0.0.2' };

    for (let i = 0; i < 2; i++) {
        let called = false;
        const res = creerMockRes();
        limiter(reqA, res, () => {
            called = true;
        });
        assert.equal(called, true);
        assert.equal(res.headers['ratelimit-limit'], '2');
    }

    let blockedNext = false;
    const resBlocked = creerMockRes();
    limiter(reqA, resBlocked, () => {
        blockedNext = true;
    });
    assert.equal(blockedNext, false);
    assert.equal(resBlocked.getStatus(), 429);
    assert.ok(resBlocked.headers['retry-after']);
    assert.equal(resBlocked.headers['ratelimit-remaining'], '0');

    let otherIpAllowed = false;
    const resOther = creerMockRes();
    limiter(reqB, resOther, () => {
        otherIpAllowed = true;
    });
    assert.equal(otherIpAllowed, true);
});

test('revokerSessionsDepuisToken invalide les anciens jetons et masque la métadonnée interne', async () => {
    const sb = createMemorySupabase({
        profile: [
            {
                id: 'u1',
                email: 'doc@gmail.com',
                nom: 'Test',
                prenom: 'Doc',
                role: 'doctorant',
                actif: true,
                preferences: { notifications: true, langue: 'fr', theme: 'clair' },
            },
        ],
        audit_logs: [],
    });

    const oldToken = signSessionToken(
        { id: 'u1', role: 'doctorant', email: 'doc@gmail.com' },
        { secret: TEST_SECRET, issuedAtMs: 1_000_000 }
    );
    const newToken = signSessionToken(
        { id: 'u1', role: 'doctorant', email: 'doc@gmail.com' },
        { secret: TEST_SECRET, issuedAtMs: 2_000_000 }
    );

    const rev = await revokerSessionsDepuisToken(oldToken, {
        supabaseClient: sb,
        jwtSecret: TEST_SECRET,
        nowMs: 1_500_000,
    });
    assert.equal(rev.revoked, true);
    assert.equal(sb.state.profile[0].preferences.tokens_valid_after_ms, 1_500_000);
    assert.equal(sb.state.profile[0].preferences.notifications, true);

    const requireAuth = createRequireAuth({ supabaseClient: sb, jwtSecret: TEST_SECRET });

    // Ancien jeton refusé en 401
    let oldErr = null;
    await requireAuth(
        { headers: { authorization: `Bearer ${oldToken}` }, cookies: {} },
        {},
        (err) => {
            oldErr = err;
        }
    );
    assert.equal(oldErr?.statusCode, 401);

    // Nouveau jeton accepté et metadata masquée
    let newErr = null;
    const reqNew = { headers: { authorization: `Bearer ${newToken}` }, cookies: {} };
    await requireAuth(reqNew, {}, (err) => {
        newErr = err || null;
    });
    assert.equal(newErr, null);
    assert.equal(reqNew.user.preferences.tokens_valid_after_ms, undefined);
    assert.equal(mapProfileToUser(sb.state.profile[0]).preferences.tokens_valid_after_ms, undefined);

    // modifierMonProfil conserve tokens_valid_after_ms quand notifications change
    await modifierMonProfil(
        reqNew.user,
        { preferences: { notifications: false } },
        '127.0.0.1',
        sb
    );
    assert.equal(sb.state.profile[0].preferences.notifications, false);
    assert.equal(sb.state.profile[0].preferences.tokens_valid_after_ms, 1_500_000);
});

test('HTTP Auth : en-têtes RateLimit présents sur /api/auth/forgot-password', async () => {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
        const port = server.address().port;
        const res = await fetch(`http://127.0.0.1:${port}/api/auth/forgot-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'invalide' }),
        });
        assert.equal(res.status, 400);
        assert.equal(res.headers.get('ratelimit-limit'), '10');
        assert.ok(Number(res.headers.get('ratelimit-remaining')) < 10);
    } finally {
        server.close();
        server.closeAllConnections();
    }
});
