import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createDepartementRouter } from '../src/modules/departement/routes.js';
import { deciderJury, getJury, listerJurys } from '../src/modules/departement/service.js';
import { enregistrerJury, soumettreJury } from '../src/modules/direction/jury.service.js';
import { COMPOSITION_CONFORME } from './helpers/composition.js';
import { jeuDeDonnees, utilisateur } from './helpers/jeuDeDonnees.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';
import { jeton, serveurDeTest } from './helpers/serveur.js';

async function juryDepose() {
    const sb = createMemorySupabase(jeuDeDonnees());
    sb.state.these[0].avis_directeur = 'FAVORABLE';
    const dir = utilisateur(sb.state, 'dir');
    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME }, {}, sb);
    await soumettreJury(dir, 't1', {}, sb);
    sb.state.notification = [];
    return { sb, chef: utilisateur(sb.state, 'chef') };
}
const statut = (code) => (err) => err.statusCode === code;

test('la liste est limitée au département du responsable', async () => {
    const { sb, chef } = await juryDepose();
    assert.equal((await listerJurys(chef, { statut: 'EN_ATTENTE' }, sb)).jurys.length, 1);
    const maths = utilisateur(sb.state, 'chef-maths');
    assert.equal((await listerJurys(maths, {}, sb)).jurys.length, 0);
    await assert.rejects(() => getJury(maths, 't1', sb), statut(404));
});

test('validation : statut de thèse, manuscrit, notifications et audit', async () => {
    const { sb, chef } = await juryDepose();
    await deciderJury(chef, 't1', { decision: 'VALIDE' }, {}, sb);
    assert.equal(sb.state.these[0].statut, 'VALIDE');
    assert.equal(sb.state.manuscrit[0].statut, 'valide');
    assert.equal(sb.state.audit_logs.at(-1).action, 'VALIDATION_JURY');
    const destinataires = sb.state.notification.map((n) => n.user_id).sort();
    assert.deepEqual(destinataires, ['codir', 'dir', 'doc', 'pres', 'rap1', 'rap2', 'scol']);
    await assert.rejects(
        () => deciderJury(chef, 't1', { decision: 'VALIDE' }, {}, sb),
        statut(409)
    );
});

test('refus : motif obligatoire et nouvelle soumission possible', async () => {
    const { sb, chef } = await juryDepose();
    await assert.rejects(
        () => deciderJury(chef, 't1', { decision: 'REFUSE', motif: 'non' }, {}, sb),
        statut(400)
    );
    await deciderJury(chef, 't1', { decision: 'REFUSE', motif: 'Rapporteur à remplacer' }, {}, sb);
    assert.equal(sb.state.these[0].statut, 'REJETE');
    await soumettreJury(utilisateur(sb.state, 'dir'), 't1', {}, sb);
    assert.equal(sb.state.these[0].statut, 'PROPOSE');
    assert.deepEqual(
        sb.state.jury_validation.map((v) => v.statut),
        ['REFUSE', 'EN_ATTENTE']
    );
    assert.equal((await listerJurys(chef, {}, sb)).jurys.length, 1);
});

test('un jury devenu non conforme ne peut pas être validé', async () => {
    const { sb, chef } = await juryDepose();
    sb.state.jury_member.find((m) => m.qualite === 'PRESIDENT').grade = 'MCA';
    await assert.rejects(
        () => deciderJury(chef, 't1', { decision: 'VALIDE' }, {}, sb),
        statut(422)
    );
});

test('routes /api/departement : contrôle du rôle', async () => {
    const { sb } = await juryDepose();
    const app = serveurDeTest('/api/departement', createDepartementRouter, sb);
    await request(app)
        .get('/api/departement/jurys')
        .set('Authorization', jeton('dir', 'directeur'))
        .expect(403);
    await request(app)
        .post('/api/departement/jurys/t1/decision')
        .set('Authorization', jeton('chef', 'departement'))
        .send({ decision: 'VALIDE' })
        .expect(200);
});
