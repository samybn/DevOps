import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { genererConvocationPdf } from '../src/utils/pdf.js';
import {
    envoyerConvocation,
    genererConvocations,
    telechargerConvocation,
} from '../src/modules/convocations/service.js';
import { lancerJob } from '../src/modules/supervision/service.js';
import { startSupervisionScheduler } from '../src/modules/supervision/scheduler.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';

const SOUTENANCE_ID = '11111111-1111-4111-8111-111111111111';
const CONVOCATION_ID = '22222222-2222-4222-8222-222222222222';
const THESE_ID = '33333333-3333-4333-8333-333333333333';

test('genererConvocationPdf produit un PDF valide avec pdf-lib', async () => {
    const buffer = await genererConvocationPdf({
        soutenance: {
            date_soutenance: '2027-06-15',
            heure_debut: '09:30',
            salle: { numero: 12, bloc: 'A', localisation: 'Campus Béjaïa' },
            these: {
                numero_dossier: 'TH-2027-001',
                titre: 'Systèmes distribués et vérification formelle des réseaux énergétiques',
                doctorant: { prenom: 'Amélia', nom: 'Benaïssa' },
            },
        },
        convocation: {
            destinataire_nom: 'Pr. Gérard Émond',
            role_destinataire: 'RAPPORTEUR',
        },
    });

    const parsed = await PDFDocument.load(buffer);
    assert.equal(parsed.getPageCount(), 1);
    assert.ok(buffer.subarray(0, 5).toString('ascii') === '%PDF-');
});

test('convocations rejette les UUID mal formés avec 400', async () => {
    const sb = createMemorySupabase({});
    await assert.rejects(
        () => genererConvocations('pas-un-uuid', 'admin-1', '127.0.0.1', sb),
        (err) => err.statusCode === 400
    );
    await assert.rejects(
        () => envoyerConvocation('id-invalide', 'admin-1', '127.0.0.1', sb),
        (err) => err.statusCode === 400
    );
    await assert.rejects(
        () => telechargerConvocation('id-invalide', sb),
        (err) => err.statusCode === 400
    );
});

test('envoyerConvocation synchronise soutenance=CONVOQUEE et these=CONVOQUE', async () => {
    const prevProvider = process.env.EMAIL_PROVIDER;
    process.env.EMAIL_PROVIDER = 'mock';
    try {
        const uploads = [];
        const base = createMemorySupabase({
            convocation: [
                {
                    id: CONVOCATION_ID,
                    soutenance_id: SOUTENANCE_ID,
                    destinataire_nom: 'Amélia Benaïssa',
                    destinataire_email: 'amelia@gmail.com',
                    role_destinataire: 'DOCTORANT',
                    statut_envoi: 'A_ENVOYER',
                },
            ],
            soutenance: [
                {
                    id: SOUTENANCE_ID,
                    these_id: THESE_ID,
                    date_soutenance: '2027-06-15',
                    heure_debut: '09:30',
                    statut: 'PLANIFIEE',
                },
            ],
            these: [
                {
                    id: THESE_ID,
                    numero_dossier: 'TH-2027-001',
                    titre: 'Thèse Béjaïa',
                    statut: 'VALIDE',
                },
            ],
            audit_logs: [],
        });

        const sb = {
            state: base.state,
            from: (table) => {
                if (table === 'soutenance') {
                    const real = base.from(table);
                    return {
                        ...real,
                        select: () => ({
                            eq: (col, val) => ({
                                maybeSingle: async () => {
                                    const row = base.state.soutenance.find(
                                        (s) => s[col] === val
                                    );
                                    if (!row) return { data: null, error: null };
                                    return {
                                        data: {
                                            ...row,
                                            salle: {
                                                numero: 4,
                                                bloc: 'B',
                                                localisation: 'Campus',
                                            },
                                            these: {
                                                ...base.state.these[0],
                                                doctorant: {
                                                    id: 'd1',
                                                    prenom: 'Amélia',
                                                    nom: 'Benaïssa',
                                                    email: 'amelia@gmail.com',
                                                },
                                            },
                                        },
                                        error: null,
                                    };
                                },
                            }),
                        }),
                    };
                }
                return base.from(table);
            },
            storage: {
                from: (bucket) => ({
                    upload: async (chemin, buffer) => {
                        uploads.push({ bucket, chemin, size: buffer.length });
                        return { data: { path: chemin }, error: null };
                    },
                }),
            },
        };

        const updated = await envoyerConvocation(
            CONVOCATION_ID,
            'scol-1',
            '127.0.0.1',
            sb
        );
        assert.equal(updated.statut_envoi, 'ENVOYEE');
        assert.equal(uploads.length, 1);
        assert.equal(uploads[0].bucket, 'documents-officiels');
        assert.equal(sb.state.soutenance[0].statut, 'CONVOQUEE');
        assert.equal(sb.state.these[0].statut, 'CONVOQUE');
        assert.equal(sb.state.audit_logs.length, 1);
    } finally {
        if (prevProvider === undefined) delete process.env.EMAIL_PROVIDER;
        else process.env.EMAIL_PROVIDER = prevProvider;
    }
});

test('supervision rappels-echeance respecte le delai regle_jury et evite les doublons', async () => {
    const now = new Date('2027-06-01T10:00:00.000Z');
    const sb = createMemorySupabase({
        regle_jury: [
            { id: 'r1', est_active: true, delai_rapports_jours: 15, promulguee_le: '2026-01-01' },
        ],
        jury_member: [
            {
                id: 'jm-urgent',
                these_id: 't1',
                membre_id: 'u1',
                qualite: 'RAPPORTEUR',
                rapport_statut: 'EN_ATTENTE',
                created_at: '2027-05-01T00:00:00.000Z',
                these: { titre: 'Thèse urgente', soutenance: { date_soutenance: '2027-06-10' } },
            },
            {
                id: 'jm-deja',
                these_id: 't2',
                membre_id: 'u2',
                qualite: 'RAPPORTEUR',
                rapport_statut: 'EN_ATTENTE',
                created_at: '2027-05-01T00:00:00.000Z',
                these: { titre: 'Thèse déjà rappelée', soutenance: { date_soutenance: '2027-06-08' } },
            },
            {
                id: 'jm-loin',
                these_id: 't3',
                membre_id: 'u3',
                qualite: 'RAPPORTEUR',
                rapport_statut: 'EN_ATTENTE',
                created_at: '2027-05-25T00:00:00.000Z',
                these: { titre: 'Thèse lointaine', soutenance: { date_soutenance: '2027-09-01' } },
            },
        ],
        notification: [
            {
                id: 'n1',
                user_id: 'u2',
                these_id: 't2',
                titre: 'Rappel : rapport d’expertise attendu',
                created_at: '2027-05-29T10:00:00.000Z',
            },
        ],
        system_jobs_log: [],
    });

    const job = await lancerJob('rappels-echeance', 'admin-1', sb, { now });
    assert.equal(job.statut, 'succes');
    assert.equal(sb.state.notification.length, 2);
    assert.equal(sb.state.notification[1].user_id, 'u1');
    assert.ok(job.details.includes('1 rappel(s)'));
    assert.ok(job.details.includes('2 ignoré(s)'));
});

test('startSupervisionScheduler reste desactive par defaut et declenche les 3 jobs quand active', async () => {
    assert.equal(startSupervisionScheduler({ enabled: false }), null);

    const appels = [];
    const scheduler = startSupervisionScheduler({
        enabled: true,
        intervalMinutes: 60,
        runJobFn: async (nom, _u, _sb, opts) => {
            appels.push({ nom, declencheur: opts.declencheur });
        },
    });
    assert.ok(scheduler);
    await scheduler.runNow();
    scheduler.stop();
    assert.deepEqual(appels, [
        { nom: 'rappels-echeance', declencheur: 'auto' },
        { nom: 'envoi-convocations', declencheur: 'auto' },
        { nom: 'levee-embargo', declencheur: 'auto' },
    ]);
});
