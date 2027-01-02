import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from '../src/app.js';
import { getActeursPourThese } from '../src/modules/these/service.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';

test('getActeursPourThese renvoie doctorants, directeurs et coDirecteurs actifs uniquement', async () => {
    const sb = createMemorySupabase({
        profile: [
            { id: 'd1', nom: 'Ali', prenom: 'Amira', role: 'doctorant', actif: true, matricule: 'M1', email: 'secret@gmail.com' },
            { id: 'd2', nom: 'Inactif', prenom: 'Doc', role: 'doctorant', actif: false, matricule: 'M2' },
            { id: 'dir1', nom: 'Ben', prenom: 'Karim', role: 'directeur', actif: true, grade: 'Professeur' },
            { id: 'j1', nom: 'Zed', prenom: 'Lina', role: 'jury', actif: true, grade: 'MCA' },
            { id: 'adm1', nom: 'Adm', prenom: 'Root', role: 'admin', actif: true },
        ],
    });

    const { data, error } = await getActeursPourThese(sb);
    assert.equal(error, null);
    assert.deepEqual(data.doctorants.map((p) => p.id), ['d1']);
    assert.deepEqual(data.directeurs.map((p) => p.id), ['dir1']);
    assert.deepEqual(data.coDirecteurs.map((p) => p.id).sort(), ['dir1', 'j1']);
});

test('HTTP Thèses : /api/theses/acteurs est routé avant /:id et protégé (401)', async () => {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
        const port = server.address().port;
        const res = await fetch(`http://127.0.0.1:${port}/api/theses/acteurs`);
        assert.equal(res.status, 401);
    } finally {
        server.close();
        server.closeAllConnections();
    }
});
