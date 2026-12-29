import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import request from 'supertest';
import { createDirectionRouter } from '../src/modules/direction/routes.js';
import {
    emettreAvis,
    enregistrerPrerequis,
    genererPack,
    getFicheThese,
    getTableauDeBord,
} from '../src/modules/direction/service.js';
import { jeuDeDonnees, utilisateur } from './helpers/jeuDeDonnees.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';
import { jeton, serveurDeTest } from './helpers/serveur.js';

const base = (fichiers) => createMemorySupabase(jeuDeDonnees(), fichiers);
const statut = (code) => (err) => err.statusCode === code;

async function pdf(pages) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pages; i += 1) doc.addPage([200, 200]);
    return Buffer.from(await doc.save());
}

test('tableau de bord : compteurs, filtres et activité récente', async () => {
    const sb = base();
    const dir = utilisateur(sb.state, 'dir');
    const tous = await getTableauDeBord(dir, {}, sb);
    assert.equal(tous.compteurs.total, 1);
    assert.equal(tous.compteurs.avisAEmettre, 1);
    assert.equal(tous.activite[0].titre, 'Manuscrit déposé');

    const vide = await getTableauDeBord(dir, { q: 'inexistant' }, sb);
    assert.equal(vide.doctorants.length, 0);
    assert.equal(vide.compteurs.total, 1);
});

test('un directeur ne voit pas les thèses des autres', async () => {
    const sb = base();
    const autre = utilisateur(sb.state, 'autre');
    assert.equal((await getTableauDeBord(autre, {}, sb)).compteurs.total, 0);
    await assert.rejects(() => getFicheThese(autre, 't1', sb), statut(404));
});

test('le co-directeur consulte sans pouvoir modifier', async () => {
    const sb = base();
    const codir = utilisateur(sb.state, 'codir');
    assert.equal((await getFicheThese(codir, 't1', sb)).modifiable, false);
    await assert.rejects(
        () => emettreAvis(codir, 't1', { avis: 'FAVORABLE' }, {}, sb),
        statut(409)
    );
});

test('avis : motif obligatoire, prérequis exigés, notification et audit', async () => {
    const sb = base();
    const dir = utilisateur(sb.state, 'dir');
    await assert.rejects(
        () => emettreAvis(dir, 't1', { avis: 'RESERVES', motif: 'court' }, {}, sb),
        statut(400)
    );

    await enregistrerPrerequis(
        dir,
        't1',
        { article_qualite_valide: false, communications_validees: true },
        {},
        sb
    );
    await assert.rejects(
        () => emettreAvis(dir, 't1', { avis: 'FAVORABLE' }, {}, sb),
        statut(409)
    );

    await enregistrerPrerequis(
        dir,
        't1',
        {
            article_qualite_valide: true,
            article_reference: 'Revue X, 2026',
            communications_validees: true,
        },
        {},
        sb
    );
    await emettreAvis(dir, 't1', { avis: 'FAVORABLE' }, {}, sb);
    assert.equal(sb.state.these[0].avis_directeur, 'FAVORABLE');
    assert.equal(sb.state.notification[0].user_id, 'doc');
    assert.equal(sb.state.audit_logs.at(-1).action, 'AVIS_DIRECTEUR');
});

test('le pack assemble couverture, manuscrit et rapports', async () => {
    const sb = base({
        'manuscrits/TH-001/v1.pdf': await pdf(3),
        'rapports-jury/t1/r.pdf': await pdf(2),
    });
    sb.state.jury_member.push({
        id: 'j1',
        these_id: 't1',
        qualite: 'RAPPORTEUR',
        nom_complet: 'Pr. Ğ Test',
        rapport_url: 't1/r.pdf',
    });
    const { buffer } = await genererPack(utilisateur(sb.state, 'dir'), 't1', {}, sb);
    assert.equal((await PDFDocument.load(buffer)).getPageCount(), 6);
});

test('le pack sans manuscrit stocké renvoie 404', async () => {
    const sb = base();
    await assert.rejects(
        () => genererPack(utilisateur(sb.state, 'dir'), 't1', {}, sb),
        statut(404)
    );
});

test('routes /api/direction : 401, 403 et 200', async () => {
    const app = serveurDeTest('/api/direction', createDirectionRouter, base());
    await request(app).get('/api/direction/doctorants').expect(401);
    await request(app)
        .get('/api/direction/doctorants')
        .set('Authorization', jeton('doc', 'doctorant'))
        .expect(403);
    const res = await request(app)
        .get('/api/direction/doctorants')
        .set('Authorization', jeton('dir', 'directeur'))
        .expect(200);
    assert.equal(res.body.doctorants[0].numero_dossier, 'TH-001');
});
