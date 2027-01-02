import { test, mock, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { createMemorySupabase } from './helpers/memorySupabase.js';

process.env.JWT_SECRET = 'secret-de-test-suffisamment-long';

// Tous les modules reçoivent la base en mémoire à la place de Supabase
let db;
mock.module(new URL('../src/config/supabase.js', import.meta.url).href, {
    namedExports: {
        getSupabaseClient: () => db,
        testerConnexion: async () => ({ ok: true }),
    },
});

// Imports dynamiques : ils doivent avoir lieu après le mock
const { app } = await import('../src/app.js');
const { signSessionToken } = await import('../src/middlewares/auth.js');
const jeton = (id, role) => `Bearer ${signSessionToken({ id, role })}`;
const planification = await import('../src/modules/scolarite/planification/service.js');
const deroulement = await import('../src/modules/scolarite/deroulement/service.js');
const decisions = await import('../src/modules/scolarite/decision/service.js');
const archivage = await import('../src/modules/scolarite/archive/service.js');
const stats = await import('../src/modules/admin/statistiques/service.js');
const { decisionSchema } = await import('../src/validators/deroulementSchema.js');

let serveur;
let url;
before(async () => {
    await new Promise((ok) => (serveur = app.listen(0, '127.0.0.1', ok)));
    url = `http://127.0.0.1:${serveur.address().port}`;
});
after(() => {
    serveur.close();
    serveur.closeAllConnections();
});

const nouveauCreneau = {
    these_id: 't1',
    salle_id: 's1',
    date_soutenance: '2027-03-15',
    heure_debut: '10:00',
    duree_minutes: 180,
};

const membre = (id, these, extra = {}) => ({
    id,
    these_id: these,
    membre_id: id,
    nom_complet: `Pr ${id}`,
    email: `${id}@univ.dz`,
    ...extra,
});

function basePlanification(surcharge = {}, salleOccupee = false) {
    db = createMemorySupabase(
        {
            these: [{ id: 't1', statut: 'VALIDE' }],
            salle: [{ id: 's1', est_active: true }],
            soutenance: [],
            jury_member: [membre('m1', 't1')],
            convocation: [],
            ...surcharge,
        },
        {},
        { verifier_conflit_salle: () => salleOccupee }
    );
}

test('planification : crée la séance sur un créneau libre', async () => {
    basePlanification();
    const seance = await planification.planifier(nouveauCreneau);
    assert.equal(seance.statut, 'PLANIFIEE');
    assert.equal(db.state.soutenance.length, 1);
});

test('planification : refuse un conflit de salle', async () => {
    basePlanification({}, true);
    await assert.rejects(planification.planifier(nouveauCreneau), /Conflit de salle/);
    assert.equal(db.state.soutenance.length, 0);
});

test('planification : refuse un membre du jury déjà occupé', async () => {
    basePlanification({
        soutenance: [
            {
                id: 'autre',
                these_id: 't2',
                date_soutenance: '2027-03-15',
                heure_debut: '09:00',
                duree_minutes: 180,
                statut: 'PLANIFIEE',
                these: { jury_member: [membre('m1', 't2')] },
            },
        ],
    });
    await assert.rejects(planification.planifier(nouveauCreneau), /Pr m1/);
});

test('planification : réutilise une séance annulée', async () => {
    basePlanification({ soutenance: [{ id: 'x', these_id: 't1', statut: 'ANNULEE' }] });
    await planification.planifier(nouveauCreneau);
    assert.equal(db.state.soutenance.length, 1);
    assert.equal(db.state.soutenance[0].statut, 'PLANIFIEE');
});

test('planification : une séance tenue ne peut plus être annulée', async () => {
    basePlanification({ soutenance: [{ id: 'x', these_id: 't1', statut: 'SOUTENUE' }] });
    await assert.rejects(planification.annuler('x'), /SOUTENUE/);
});

function baseDeroulement(presence = 'PRESENT') {
    const jury = [membre('pres', 't1', { qualite: 'PRESIDENT', presence })];
    const these = {
        id: 't1',
        titre: 'Réseaux',
        doctorant_id: 'doc',
        doctorant: { nom: 'Benali', prenom: 'Amira' },
        jury_member: jury,
    };
    db = createMemorySupabase({
        soutenance: [
            { id: 'x', these_id: 't1', statut: 'CONVOQUEE', date_soutenance: '2026-11-30', these },
        ],
        these: [{ id: 't1', statut: 'CONVOQUE' }],
        jury_member: jury,
    });
}

const verdict = { decision: 'ADMIS', mention: 'Très Honorable' };

test('PV : verdict refusé tant que la présence est incomplète', async () => {
    baseDeroulement('NON_DEFINI');
    await assert.rejects(
        deroulement.enregistrerDecision('x', verdict, { userId: 'scol' }),
        /feuille de présence/
    );
});

test('attestation : générée automatiquement pour un admis', async () => {
    baseDeroulement();
    const { attestation } = await deroulement.enregistrerDecision('x', verdict, { userId: 'scol' });

    assert.match(attestation.code_verification, /^DZ-UNIV-\d{4}-[0-9A-F]{8}$/);
    assert.equal(db.state.soutenance[0].statut, 'SOUTENUE');
    assert.equal(db.state.these[0].statut, 'SOUTENU');
    assert.equal(db.state.attestation.length, 1);
});

test('corrections : échéance à 3 mois, sans attestation', async () => {
    baseDeroulement();
    await deroulement.enregistrerDecision(
        'x',
        {
            decision: 'ADMIS_AVEC_CORRECTIONS',
            mention: 'Honorable',
            corrections_description: 'Chapitre 3',
        },
        { userId: 'scol' }
    );
    // 30 novembre + 3 mois = fin février
    assert.equal(db.state.soutenance[0].echeance_corrections, '2027-02-28');
    assert.equal(db.state.attestation, undefined);
});

test('PV : seul un vrai PDF est accepté', async () => {
    baseDeroulement();
    await assert.rejects(
        deroulement.deposerPv(
            'x',
            { buffer: Buffer.from('bonjour'), mimetype: 'application/pdf' },
            { userId: 'scol' }
        ),
        /PDF/
    );

    const pdf = await PDFDocument.create();
    pdf.addPage();
    const maj = await deroulement.deposerPv(
        'x',
        { buffer: Buffer.from(await pdf.save()), mimetype: 'application/pdf' },
        { userId: 'scol' }
    );
    assert.match(maj.pv_url, /^t1\/pv-\d+\.pdf$/);
});

test('verdict : mention obligatoire pour un admis', () => {
    assert.equal(decisionSchema.safeParse({ decision: 'ADMIS' }).success, false);
    assert.equal(decisionSchema.safeParse({ decision: 'AJOURNE' }).success, true);
});

test('statistiques : moyennes en jours', () => {
    assert.equal(
        stats.moyenneJours([
            ['2027-01-01', '2027-01-11'],
            ['2027-01-01', '2027-01-21'],
            [null, '2027-01-02'],
        ]),
        15
    );
    assert.equal(stats.moyenneJours([]), null);
});

test('export CSV : contenu dynamique et formules neutralisées', async () => {
    db = createMemorySupabase({
        these: [{ numero_dossier: 'TH-9', titre: '=1+1', doctorant: { nom: 'A', prenom: 'B' } }],
    });
    const csv = await stats.exporterCsv();
    assert.match(csv, /"TH-9";"B A";"'=1\+1"/);
});

test('admin : seules les personnes autorisées accèdent aux routes', async () => {
    db = createMemorySupabase({
        profile: [
            { id: 'scol', role: 'scolarite', actif: true },
            { id: 'adm', role: 'admin', actif: true },
        ],
        salle: [],
    });
    const appeler = (chemin, id, role, options = {}) =>
        fetch(`${url}${chemin}`, {
            ...options,
            headers: { Authorization: jeton(id, role), 'Content-Type': 'application/json' },
        });
    const creation = {
        method: 'POST',
        body: JSON.stringify({ numero: 12, bloc: 'A', localisation: 'Campus' }),
    };

    assert.equal((await appeler('/api/admin/statistiques', 'scol', 'scolarite')).status, 403);
    assert.equal((await appeler('/api/salles', 'scol', 'scolarite', creation)).status, 403);
    assert.equal((await appeler('/api/salles', 'adm', 'admin', creation)).status, 201);
    assert.equal((await appeler('/api/salles/actives', 'scol', 'scolarite')).status, 200);
});

test('attestation : un PDF absent du stockage est régénéré', async () => {
    const attestation = {
        id: 'a1',
        these_id: 't1',
        numero_attestation: 'ATTEST-2026-TEST',
        code_verification: 'DZ-UNIV-2026-TEST',
        date_delivrance: '2026-12-01',
        attestation_pdf_url: 'attestations/disparu.pdf',
    };
    db = createMemorySupabase({ attestation: [attestation] });

    const { url: lien } = await decisions.getUrlAttestation({
        date_soutenance: '2026-11-30',
        decision: 'ADMIS',
        these: { id: 't1', titre: 'Réseaux', doctorant: { nom: 'A', prenom: 'B' } },
    });

    assert.match(lien, /ATTEST-2026-TEST\.pdf$/);
    assert.equal(
        db.state.attestation[0].attestation_pdf_url,
        'attestations/ATTEST-2026-TEST.pdf'
    );
});

test('archive : un pack absent du stockage donne une erreur 404', async () => {
    db = createMemorySupabase({ archive: [{ id: 'ar1', pack_zip_url: 'TH-1/pack.zip' }] });

    const { error } = await archivage.telechargerPack('ar1');
    assert.equal(error.statusCode, 404);
});

test('deroulement : la route /api/scolarite/deroulement/:id est montée et protégée', async () => {
    db = createMemorySupabase({
        profile: [{ id: 'scol', role: 'scolarite', actif: true }],
        soutenance: [
            {
                id: '11111111-1111-4111-8111-111111111111',
                these_id: 't1',
                statut: 'CONVOQUEE',
                date_soutenance: '2027-04-10',
                these: { id: 't1', titre: 'Thèse test', jury_member: [] },
            },
        ],
    });

    const sansAuth = await fetch(`${url}/api/scolarite/deroulement/11111111-1111-4111-8111-111111111111`);
    assert.equal(sansAuth.status, 401);

    const avecAuth = await fetch(`${url}/api/scolarite/deroulement/11111111-1111-4111-8111-111111111111`, {
        headers: { Authorization: jeton('scol', 'scolarite') },
    });
    assert.equal(avecAuth.status, 200);
});

test('validerCorrections promeut le dernier manuscrit corrigé au statut valide', async () => {
    db = createMemorySupabase({
        soutenance: [
            {
                id: 's-corr',
                these_id: 't-corr',
                decision: 'ADMIS_AVEC_CORRECTIONS',
                statut_corrections: 'DEPOSE',
            },
        ],
        manuscrit: [
            { id: 'm1', these_id: 't-corr', statut: 'valide', created_at: '2026-01-01T00:00:00.000Z' },
            { id: 'm2', these_id: 't-corr', statut: 'propose', created_at: '2026-06-01T00:00:00.000Z' },
        ],
    });

    const { data, error } = await decisions.validerCorrections('s-corr', 'scol');
    assert.equal(error, null);
    assert.equal(data.statut_corrections, 'VALIDE');
    assert.equal(db.state.manuscrit.find((m) => m.id === 'm2').statut, 'valide');
});

test('decisions : POST attestation accepte attestation=[] et supprime le PDF si insert échoue', async () => {
    const removes = [];
    db = createMemorySupabase({
        profile: [{ id: 'scol', role: 'scolarite', actif: true }],
        soutenance: [
            {
                id: 's-att',
                these_id: 't-att',
                decision: 'ADMIS',
                mention: 'Honorable',
                date_soutenance: '2026-12-01',
                these: {
                    id: 't-att',
                    titre: 'Thèse Attestation',
                    doctorant: { nom: 'A', prenom: 'B' },
                    attestation: [],
                },
            },
        ],
        attestation: [],
    });

    const res = await fetch(`${url}/api/scolarite/decisions/s-att/attestation`, {
        method: 'POST',
        headers: { Authorization: jeton('scol', 'scolarite') },
    });
    assert.equal(res.status, 201);
    assert.equal(db.state.attestation.length, 1);

    // Simuler une erreur d'insert BDD après upload PDF : vérifie le rollback Storage
    const baseDb = createMemorySupabase({ attestation: [] });
    db = {
        ...baseDb,
        from: (table) => {
            if (table === 'attestation') {
                return {
                    insert: () => ({
                        select: () => ({
                            single: async () => ({
                                data: null,
                                error: { code: '23505', message: 'duplicate' },
                            }),
                        }),
                    }),
                };
            }
            return baseDb.from(table);
        },
        storage: {
            from: () => ({
                upload: async (path) => ({ data: { path }, error: null }),
                remove: async (paths) => {
                    removes.push(...paths);
                    return { data: paths, error: null };
                },
            }),
        },
    };

    const failRes = await decisions.createAttestation(
        {
            date_soutenance: '2026-12-01',
            mention: 'Honorable',
            these: { id: 't-att', titre: 'Thèse Attestation', doctorant: { nom: 'A', prenom: 'B' } },
        },
        'scol'
    );
    assert.equal(failRes.error.code, '23505');
    assert.equal(removes.length, 1);
    assert.match(removes[0], /^attestations\/ATTEST-\d{4}-[0-9A-F]{8}\.pdf$/);
});
