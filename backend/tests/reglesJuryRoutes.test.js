import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createReglesJuryRouter } from '../src/modules/admin/regles-jury/routes.js';
import { REGLES_JURY_DEFAUT } from '../src/services/reglesJury.js';
import { jeuDeDonnees } from './helpers/jeuDeDonnees.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';
import { jeton, serveurDeTest } from './helpers/serveur.js';

function contexte() {
    const donnees = jeuDeDonnees();
    donnees.regle_jury = [
        { ...REGLES_JURY_DEFAUT, id: 'r1', version: 'v1', est_active: true },
    ];
    const sb = createMemorySupabase(donnees);
    const app = serveurDeTest('/regles', createReglesJuryRouter, sb);
    const appel = (methode, url, corps) => {
        const agent = request(app);
        return agent[methode](url).set('Authorization', jeton('admin', 'admin')).send(corps);
    };
    return { sb, app, appel };
}

test('les règles sont réservées à l’administrateur', async () => {
    const { app } = contexte();
    await request(app).get('/regles').expect(401);
    await request(app)
        .get('/regles')
        .set('Authorization', jeton('chef', 'departement'))
        .expect(403);
});

test('publier une version l’active et désactive la précédente', async () => {
    const { sb, appel } = contexte();
    await appel('post', '/regles', {
        version: 'v2',
        nom: 'Règlement 2027',
        min_membres: 5,
        activer: true,
    }).expect(201);
    assert.deepEqual(
        sb.state.regle_jury.filter((r) => r.est_active).map((r) => r.version),
        ['v2']
    );
    const res = await appel('get', '/regles').expect(200);
    assert.equal(res.body.active.min_membres, 5);
    assert.equal(sb.state.audit_logs.at(-1).action, 'CREATION_REGLE_JURY');
});

test('version en double et paramètres incohérents sont refusés', async () => {
    const { appel } = contexte();
    await appel('post', '/regles', { version: 'v1', nom: 'x' }).expect(409);
    await appel('post', '/regles', { version: 'v3', nom: 'x', min_membres: 9 }).expect(400);
    await appel('patch', '/regles/inconnue', {}).expect(404);
});

test('une version déjà appliquée ne peut plus être modifiée', async () => {
    const { sb, appel } = contexte();
    await appel('patch', '/regles/r1', { max_membres: 9 }).expect(200);
    assert.equal(sb.state.regle_jury[0].max_membres, 9);
    sb.state.jury_validation.push({ id: 'jv', version_regles_id: 'r1' });
    await appel('patch', '/regles/r1', { max_membres: 10 }).expect(409);
});
