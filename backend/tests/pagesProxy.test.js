import { test } from 'node:test';
import assert from 'node:assert/strict';
import { onRequest } from '../../functions/api/[[path]].js';

test('Pages proxy renvoie 500 JSON si BACKEND_URL est absente', async () => {
    const req = new Request('https://demo.pages.dev/api/auth/me');
    const res = await onRequest({ request: req, env: {} });
    assert.equal(res.status, 500);
    const body = await res.json();
    assert.equal(typeof body.error, 'string');
});

test('Pages proxy transmet URL, query, Cookie, IP client, retire Host et preserve Set-Cookie', async () => {
    const originalFetch = globalThis.fetch;
    let captured = null;

    globalThis.fetch = async (url, init) => {
        captured = { url, init };
        const headers = new Headers({ 'Content-Type': 'application/json' });
        headers.append('Set-Cookie', 'soutenances_session=abc; Path=/; HttpOnly; Secure; SameSite=Lax');
        headers.append('Set-Cookie', 'autre=xyz; Path=/');
        return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
    };

    try {
        const req = new Request('https://demo.pages.dev/api/public/agenda?q=IA', {
            method: 'GET',
            headers: {
                Host: 'demo.pages.dev',
                Cookie: 'soutenances_session=old',
                'CF-Connecting-IP': '203.0.113.42',
            },
        });
        const res = await onRequest({
            request: req,
            env: { BACKEND_URL: 'https://soutenances-backend.onrender.com/' },
        });

        assert.equal(captured.url, 'https://soutenances-backend.onrender.com/api/public/agenda?q=IA');
        assert.equal(captured.init.method, 'GET');
        assert.equal(captured.init.body, undefined);
        assert.equal(captured.init.redirect, 'manual');
        assert.equal(captured.init.headers.get('host'), null);
        assert.equal(captured.init.headers.get('cookie'), 'soutenances_session=old');
        assert.equal(captured.init.headers.get('x-forwarded-for'), '203.0.113.42');
        assert.equal(captured.init.headers.get('x-forwarded-proto'), 'https');

        assert.equal(res.status, 200);
        const cookies = res.headers.getSetCookie();
        assert.equal(cookies.length, 2);
        assert.ok(cookies[0].includes('soutenances_session=abc'));
        assert.deepEqual(await res.json(), { ok: true });
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('Pages proxy renvoie 502 JSON si le backend est inaccessible', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => {
        throw new Error('network error');
    };
    try {
        const req = new Request('https://demo.pages.dev/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'a@gmail.com', password: 'secret' }),
        });
        const res = await onRequest({
            request: req,
            env: { BACKEND_URL: 'https://soutenances-backend.onrender.com' },
        });
        assert.equal(res.status, 502);
        const body = await res.json();
        assert.equal(typeof body.error, 'string');
    } finally {
        globalThis.fetch = originalFetch;
    }
});
