import { test } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import {
    enregistrerJury,
    getCompositionJury,
    simulerJury,
    soumettreJury,
} from '../src/modules/direction/jury.service.js';
import { createDirectionRouter } from '../src/modules/direction/routes.js';
import { COMPOSITION_CONFORME } from './helpers/composition.js';
import { jeuDeDonnees, utilisateur } from './helpers/jeuDeDonnees.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';
import { jeton, serveurDeTest } from './helpers/serveur.js';

function contexte() {
    const sb = createMemorySupabase(jeuDeDonnees());
    sb.state.these[0].avis_directeur = 'FAVORABLE';
    return { sb, dir: utilisateur(sb.state, 'dir') };
}
const statut = (code) => (err) => err.statusCode === code;

test('les encadrants figurent d’office dans le jury', async () => {
    const { sb, dir } = contexte();
    const res = await getCompositionJury(dir, 't1', sb);
    assert.deepEqual(
        res.membres.map((m) => m.qualite),
        ['DIRECTEUR', 'CO_DIRECTEUR']
    );
    assert.ok(!res.candidats.some((c) => c.id === 'dir'));
});

test('le serveur ignore le grade et l’externalité envoyés pour un membre interne', async () => {
    const { sb, dir } = contexte();
    sb.state.profile.find((p) => p.id === 'pres').grade = 'MCA';
    const res = await simulerJury(
        dir,
        't1',
        {
            membres: [
                { membre_id: 'pres', qualite: 'PRESIDENT', grade: 'Professeur', est_externe: true },
            ],
        },
        sb
    );
    assert.equal(res.regles.president.ok, false);
    assert.equal(res.stats.nbExternes, 0);
});

test('un membre externe doit être complet', async () => {
    const { sb, dir } = contexte();
    await assert.rejects(
        () =>
            enregistrerJury(
                dir,
                't1',
                { membres: [{ qualite: 'EXAMINATEUR', nom_complet: 'X' }] },
                {},
                sb
            ),
        statut(400)
    );
});

test('le directeur ne peut pas être ajouté une seconde fois', async () => {
    const { sb, dir } = contexte();
    await assert.rejects(
        () =>
            enregistrerJury(
                dir,
                't1',
                { membres: [{ membre_id: 'dir', qualite: 'PRESIDENT' }] },
                {},
                sb
            ),
        statut(400)
    );
});

test('enregistrer puis retirer un membre conserve les rapports des autres', async () => {
    const { sb, dir } = contexte();
    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME }, {}, sb);
    const rap1 = sb.state.jury_member.find((m) => m.membre_id === 'rap1');
    rap1.rapport_statut = 'FAVORABLE';

    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME.slice(0, 2) }, {}, sb);
    assert.equal(sb.state.jury_member.length, 4);
    assert.equal(
        sb.state.jury_member.find((m) => m.membre_id === 'rap1').rapport_statut,
        'FAVORABLE'
    );
});

test('soumission : refusée si non conforme, puis notifie le département', async () => {
    const { sb, dir } = contexte();
    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME.slice(0, 1) }, {}, sb);
    await assert.rejects(() => soumettreJury(dir, 't1', {}, sb), statut(422));

    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME }, {}, sb);
    await soumettreJury(dir, 't1', {}, sb);
    assert.equal(sb.state.jury_validation[0].statut, 'EN_ATTENTE');
    assert.deepEqual(
        sb.state.notification.map((n) => n.user_id),
        ['chef']
    );
    // Verrouillé tant que le département n'a pas répondu
    await assert.rejects(
        () => enregistrerJury(dir, 't1', { membres: [] }, {}, sb),
        statut(409)
    );
});

test('soumission impossible sans avis du directeur', async () => {
    const { sb, dir } = contexte();
    sb.state.these[0].avis_directeur = null;
    await enregistrerJury(dir, 't1', { membres: COMPOSITION_CONFORME }, {}, sb);
    await assert.rejects(() => soumettreJury(dir, 't1', {}, sb), statut(409));
});

test('routes du jury : enregistrement et soumission via HTTP', async () => {
    const { sb } = contexte();
    const app = serveurDeTest('/api/direction', createDirectionRouter, sb);
    const auth = ['Authorization', jeton('dir', 'directeur')];
    await request(app)
        .put('/api/direction/theses/t1/jury')
        .set(...auth)
        .send({ membres: COMPOSITION_CONFORME })
        .expect(200);
    await request(app)
        .post('/api/direction/theses/t1/jury/soumettre')
        .set(...auth)
        .expect(200);
});
