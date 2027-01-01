import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';

let server;
let baseUrl;
let previousJwtSecret;

before(async () => {
    previousJwtSecret = process.env.JWT_SECRET;
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
        process.env.JWT_SECRET = 'ci_test_jwt_secret_key_for_http_integration_1234';
    }
    await new Promise((resolve) => {
        server = app.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(() => {
    if (previousJwtSecret === undefined) {
        delete process.env.JWT_SECRET;
    } else {
        process.env.JWT_SECRET = previousJwtSecret;
    }
    server.close();
    server.closeAllConnections();
});

test('HTTP Auth : validation et protection des routes sans session', async () => {
    const protectedEndpoints = [
        ['GET', '/api/auth/me'],
        ['POST', '/api/auth/change-password'],
        ['POST', '/api/auth/send-activation'],
        ['GET', '/api/notifications'],
        ['PATCH', '/api/notifications/read-all'],
        ['GET', '/api/profil'],
        ['PATCH', '/api/profil'],
        ['GET', '/api/admin/utilisateurs'],
        ['POST', '/api/admin/utilisateurs'],
        ['POST', '/api/admin/utilisateurs/123/approuver'],
        ['DELETE', '/api/admin/utilisateurs/123/refuser'],
        ['POST', '/api/admin/utilisateurs/123/set-password'],
        ['POST', '/api/admin/utilisateurs/123/activation-link'],
    ];

    for (const [method, path] of protectedEndpoints) {
        const res = await fetch(`${baseUrl}${path}`, { method });
        assert.equal(res.status, 401, `${method} ${path} devrait renvoyer 401`);
        const body = await res.json();
        assert.equal(typeof body.error, 'string');
    }

    // logout efface le cookie sans session
    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, { method: 'POST' });
    assert.equal(logoutRes.status, 200);
    assert.equal((await logoutRes.json()).ok, true);

    // request-account interdit le rôle admin avant tout appel BDD
    const adminReqRes = await fetch(`${baseUrl}/api/auth/request-account`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            email: 'test@univ-demo.dz',
            nom: 'Test',
            prenom: 'Admin',
            role: 'admin',
            etablissement: 'Univ',
            departement: 'Info',
            matricule: 'M1',
            date_naissance: '2000-01-01',
        }),
    });
    assert.equal(adminReqRes.status, 403);

    // forgot-password refuse un e-mail mal formé
    const badForgotRes = await fetch(`${baseUrl}/api/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'pas-un-email' }),
    });
    assert.equal(badForgotRes.status, 400);

    // reset-password refuse un token invalide
    const badResetRes = await fetch(`${baseUrl}/api/auth/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'invalide', newPassword: 'Password123' }),
    });
    assert.equal(badResetRes.status, 400);
});

test('HTTP Doctorant : toutes les routes exigent une session valide (401)', async () => {
    const endpoints = [
        ['GET', '/api/doctorant/dashboard'],
        ['GET', '/api/doctorant/these'],
        ['GET', '/api/doctorant/manuscrits'],
        ['POST', '/api/doctorant/manuscrits'],
        ['GET', '/api/doctorant/manuscrits/abc/download'],
        ['GET', '/api/doctorant/jury'],
        ['GET', '/api/doctorant/convocation/download'],
        ['GET', '/api/doctorant/decision'],
        ['GET', '/api/doctorant/decision/pv/download'],
        ['GET', '/api/doctorant/attestation'],
        ['GET', '/api/doctorant/attestation/pdf'],
    ];

    for (const [method, path] of endpoints) {
        const res = await fetch(`${baseUrl}${path}`, { method });
        assert.equal(res.status, 401, `${method} ${path} devrait renvoyer 401`);
        const body = await res.json();
        assert.equal(typeof body.error, 'string');
    }
});

test('HTTP Public : validation code attestation trop long', async () => {
    const res = await fetch(
        `${baseUrl}/api/public/attestations/${'X'.repeat(120)}`
    );
    assert.equal(res.status, 400);
});

test('HTTP Métier : routes direction, departement, jury, convocations, supervision et regles-jury protégées (401)', async () => {
    const endpoints = [
        // Direction
        ['GET', '/api/direction/doctorants'],
        ['GET', '/api/direction/theses/123'],
        ['PATCH', '/api/direction/theses/123/prerequis'],
        ['POST', '/api/direction/theses/123/avis'],
        ['GET', '/api/direction/theses/123/jury'],
        ['PUT', '/api/direction/theses/123/jury'],
        ['POST', '/api/direction/theses/123/jury/soumettre'],
        // Département
        ['GET', '/api/departement/jurys'],
        ['GET', '/api/departement/jurys/123'],
        ['POST', '/api/departement/jurys/123/decision'],
        // Jury
        ['GET', '/api/jury'],
        ['GET', '/api/jury/123/manuscrit'],
        ['POST', '/api/jury/123/rapport'],
        ['GET', '/api/jury/123/seance'],
        // Convocations
        ['GET', '/api/scolarite/convocations'],
        ['GET', '/api/scolarite/convocations/soutenances-a-generer'],
        ['POST', '/api/scolarite/convocations/soutenance/123/generer'],
        ['POST', '/api/scolarite/convocations/123/envoyer'],
        ['GET', '/api/scolarite/convocations/123/pdf'],
        // Supervision & Règles du jury
        ['GET', '/api/admin/supervision'],
        ['POST', '/api/admin/supervision/jobs/rappels-echeance/run'],
        ['GET', '/api/admin/regles-jury'],
        ['POST', '/api/admin/regles-jury'],
        ['PATCH', '/api/admin/regles-jury/123'],
        ['POST', '/api/admin/regles-jury/123/activer'],
        // Ressources transverses (thèses, salles, décisions, planification, archives)
        ['GET', '/api/theses'],
        ['GET', '/api/salles'],
        ['GET', '/api/scolarite/decisions'],
        ['GET', '/api/scolarite/planification/theses-a-planifier'],
        ['GET', '/api/scolarite/archives/theses-a-cloturer'],
    ];

    for (const [method, path] of endpoints) {
        const res = await fetch(`${baseUrl}${path}`, { method });
        assert.equal(res.status, 401, `${method} ${path} devrait renvoyer 401`);
        const body = await res.json();
        assert.equal(typeof body.error, 'string');
    }
});
