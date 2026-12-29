import { test } from 'node:test';
import assert from 'node:assert/strict';
import { notifierSansBloquer } from '../src/services/index.js';

const contenu = { titre: 'Titre', message: 'Message' };

test('notifierSansBloquer déduplique les destinataires', async () => {
    let lignes;
    const client = {
        from: () => ({
            insert: (rows) => {
                lignes = rows;
                return { select: async () => ({ data: rows, error: null }) };
            },
        }),
    };
    const res = await notifierSansBloquer(['a', 'a', null, 'b'], contenu, client);
    assert.equal(res.length, 2);
    assert.deepEqual(lignes.map((l) => l.user_id), ['a', 'b']);
});

test('notifierSansBloquer ne propage pas une erreur de base de données', async () => {
    const client = {
        from: () => ({
            insert: () => ({
                select: async () => ({ data: null, error: { message: 'panne' } }),
            }),
        }),
    };
    assert.deepEqual(await notifierSansBloquer(['a'], contenu, client), []);
});
