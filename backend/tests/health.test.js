import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

let server;
let baseUrl;

before(async () => {
    // Port 0 = le système choisit un port libre
    await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    server.close();
    server.closeAllConnections();
});

test('GET /health répond 200 avec status "ok"', async () => {
    const res = await fetch(`${baseUrl}/health`);
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'soutenances-backend');
});

test('une route inconnue répond 404', async () => {
    const res = await fetch(`${baseUrl}/route-inexistante`);
    assert.equal(res.status, 404);
});