import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    evaluerCompositionJury,
    creerNotification,
    creerNotificationsPourPlusieurs,
    enregistrerAudit,
    getClientIp,
    uploaderFichier,
    creerUrlSignee,
    supprimerFichier,
    SIGNED_URL_TTL_SECONDS,
    envoyerEmail,
    getEmailProvider,
} from '../src/services/index.js';
import { BUCKETS } from '../src/config/schema.js';

const juryConforme = () => [
    {
        membre_id: 'u-pres',
        nom_complet: 'Pr. Omar Bouzid',
        grade: 'Professeur',
        hdr: true,
        qualite: 'PRESIDENT',
        est_externe: false,
    },
    {
        membre_id: 'u-rap1',
        nom_complet: 'Pr. Fatima Mansouri',
        grade: 'Professeur',
        hdr: true,
        qualite: 'RAPPORTEUR',
        est_externe: true,
    },
    {
        membre_id: 'u-rap2',
        nom_complet: 'Dr. Salim Rahmani',
        grade: 'MCA',
        hdr: true,
        qualite: 'RAPPORTEUR',
        est_externe: true,
    },
    {
        membre_id: 'u-dir',
        nom_complet: 'Pr. Karim Haddad',
        grade: 'Professeur',
        hdr: true,
        qualite: 'DIRECTEUR',
        est_externe: false,
    },
    {
        membre_id: 'u-exam',
        nom_complet: 'Dr. Meriem Cherif',
        grade: 'MCA',
        hdr: false,
        qualite: 'EXAMINATEUR',
        est_externe: false,
    },
];

// ── Moteur de règles de jury ────────────────────────────────────────────────
test('evaluerCompositionJury accepte un jury réglementaire', () => {
    const res = evaluerCompositionJury(juryConforme());
    assert.equal(res.conforme, true);
    assert.equal(res.erreurs.length, 0);
    assert.equal(res.stats.proportionExterne, 40);
});

test('evaluerCompositionJury rejette effectif < 4 et > 8', () => {
    const petit = evaluerCompositionJury(juryConforme().slice(0, 3));
    assert.equal(petit.conforme, false);
    assert.equal(petit.regles.effectif.ok, false);

    const tropGrand = [
        ...juryConforme(),
        { membre_id: 'e1', grade: 'MCA', hdr: false, qualite: 'EXAMINATEUR', est_externe: true },
        { membre_id: 'e2', grade: 'MCA', hdr: false, qualite: 'EXAMINATEUR', est_externe: true },
        { membre_id: 'e3', grade: 'MCA', hdr: false, qualite: 'EXAMINATEUR', est_externe: true },
        { membre_id: 'e4', grade: 'MCA', hdr: false, qualite: 'EXAMINATEUR', est_externe: true },
    ];
    const grand = evaluerCompositionJury(tropGrand);
    assert.equal(grand.conforme, false);
    assert.equal(grand.regles.effectif.ok, false);
});

test('evaluerCompositionJury exige un président de grade Professeur', () => {
    const membres = juryConforme();
    membres[0] = { ...membres[0], grade: 'MCA' };
    const res = evaluerCompositionJury(membres);
    assert.equal(res.conforme, false);
    assert.equal(res.regles.president.ok, false);
});

test('evaluerCompositionJury exige 2 rapporteurs HDR ou Professeur', () => {
    const sansHdr = juryConforme();
    sansHdr[2] = { ...sansHdr[2], hdr: false };
    assert.equal(evaluerCompositionJury(sansHdr).regles.rapporteurs.ok, false);

    const unSeul = juryConforme().filter((m) => m.membre_id !== 'u-rap2');
    assert.equal(evaluerCompositionJury(unSeul).regles.rapporteurs.ok, false);
});

test('evaluerCompositionJury exige >= 40% de membres externes', () => {
    const membres = juryConforme();
    membres[2] = { ...membres[2], est_externe: false };
    const res = evaluerCompositionJury(membres);
    assert.equal(res.conforme, false);
    assert.equal(res.regles.externes.ok, false);
    assert.equal(res.stats.proportionExterne, 20);
});

test('evaluerCompositionJury interdit au directeur de présider ou rapporter', () => {
    const membresPres = juryConforme();
    membresPres[0] = { ...membresPres[0], membre_id: 'u-dir' };
    const resPres = evaluerCompositionJury(membresPres);
    assert.equal(resPres.conforme, false);
    assert.equal(resPres.regles.directeurExclu.presidentEstDirecteur, true);

    const membresRap = juryConforme();
    membresRap[1] = { ...membresRap[1], membre_id: 'u-dir' };
    const resRap = evaluerCompositionJury(membresRap);
    assert.equal(resRap.conforme, false);
    assert.equal(resRap.regles.directeurExclu.rapporteurEstDirecteur, true);
});

// ── Notifications ───────────────────────────────────────────────────────────
test('creerNotification insère avec les bons champs et valide le type', async () => {
    let inserted = null;
    const fakeSupabase = {
        from: (table) => {
            assert.equal(table, 'notification');
            return {
                insert: (payload) => {
                    inserted = payload;
                    return {
                        select: () => ({
                            single: async () => ({
                                data: { id: 'n1', ...payload },
                                error: null,
                            }),
                        }),
                    };
                },
            };
        },
    };

    const res = await creerNotification(
        { userId: 'u1', theseId: 't1', titre: 'Jury validé', message: 'OK', type: 'success' },
        fakeSupabase
    );
    assert.equal(res.id, 'n1');
    assert.equal(inserted.user_id, 'u1');
    assert.equal(inserted.lu, false);

    await assert.rejects(() =>
        creerNotification(
            { userId: 'u1', titre: 'Bad', message: 'Msg', type: 'invalide' },
            fakeSupabase
        )
    );
});

test('creerNotificationsPourPlusieurs déduplique les userIds', async () => {
    let rows = [];
    const fakeSupabase = {
        from: () => ({
            insert: (payload) => {
                rows = payload;
                return { select: async () => ({ data: payload, error: null }) };
            },
        }),
    };

    await creerNotificationsPourPlusieurs(
        ['u1', 'u2', 'u1', null],
        { titre: 'Rappel', message: 'Rapport attendu' },
        fakeSupabase
    );
    assert.equal(rows.length, 2);
});

// ── Audit logs ──────────────────────────────────────────────────────────────
test('enregistrerAudit et getClientIp fonctionnent', async () => {
    let inserted = null;
    const fakeSupabase = {
        from: (table) => {
            assert.equal(table, 'audit_logs');
            return {
                insert: (payload) => {
                    inserted = payload;
                    return {
                        select: () => ({
                            single: async () => ({
                                data: { id: 'a1', ...payload },
                                error: null,
                            }),
                        }),
                    };
                },
            };
        },
    };

    const ip = getClientIp({ headers: { 'x-forwarded-for': '203.0.113.10, 10.0.0.1' } });
    assert.equal(ip, '203.0.113.10');

    const res = await enregistrerAudit(
        { userId: 'u1', action: 'validation', entite: 'jury_validation', entiteId: 'jv1', ipAddress: ip },
        fakeSupabase
    );
    assert.equal(res.ok, true);
    assert.equal(inserted.action, 'VALIDATION');
    assert.equal(inserted.ip_address, '203.0.113.10');
});

// ── Storage helper ──────────────────────────────────────────────────────────
test('storage valide le bucket, bloque path traversal et crée URL signée 60s', async () => {
    let signedTtl = null;
    const fakeSupabase = {
        storage: {
            from: () => ({
                upload: async (path) => ({ data: { path }, error: null }),
                createSignedUrl: async (_path, ttl) => {
                    signedTtl = ttl;
                    return { data: { signedUrl: 'https://signed.example/doc.pdf' }, error: null };
                },
                remove: async (paths) => ({ data: paths, error: null }),
            }),
        },
    };

    const up = await uploaderFichier(
        { bucket: BUCKETS.MANUSCRITS, chemin: 'these-1/v1.pdf', buffer: Buffer.from('%PDF') },
        fakeSupabase
    );
    assert.equal(up.path, 'these-1/v1.pdf');

    const signed = await creerUrlSignee(
        { bucket: BUCKETS.MANUSCRITS, chemin: 'these-1/v1.pdf' },
        fakeSupabase
    );
    assert.equal(signedTtl, 60);
    assert.equal(SIGNED_URL_TTL_SECONDS, 60);
    assert.equal(signed.expiresIn, 60);

    const removed = await supprimerFichier(
        { bucket: BUCKETS.MANUSCRITS, chemin: 'these-1/v1.pdf' },
        fakeSupabase
    );
    assert.deepEqual(removed, ['these-1/v1.pdf']);

    await assert.rejects(() =>
        creerUrlSignee({ bucket: 'bucket-inconnu', chemin: 'a.pdf' }, fakeSupabase)
    );
    await assert.rejects(() =>
        creerUrlSignee({ bucket: BUCKETS.MANUSCRITS, chemin: '../secret.pdf' }, fakeSupabase)
    );
});

// ── Service e-mail ──────────────────────────────────────────────────────────
test('envoyerEmail fonctionne en mode mock et via send.io', async () => {
    assert.equal(getEmailProvider(), 'mock');

    const mockRes = await envoyerEmail(
        { to: 'doc@univ-demo.dz', subject: 'Convocation', text: 'Bonjour' },
        { provider: 'mock' }
    );
    assert.equal(mockRes.ok, true);
    assert.equal(mockRes.provider, 'mock');

    let calledUrl = null;
    let calledInit = null;
    const sendioRes = await envoyerEmail(
        { to: ['doc@univ-demo.dz'], subject: 'Convocation', html: '<p>Bonjour</p>' },
        {
            provider: 'sendio',
            apiKey: 'test_key',
            fetchImpl: async (url, init) => {
                calledUrl = url;
                calledInit = init;
                return { ok: true, json: async () => ({ id: 'email_123' }) };
            },
        }
    );
    assert.equal(calledUrl, 'https://api.send.io/emails');
    assert.equal(calledInit.method, 'POST');
    assert.equal(calledInit.headers.Authorization, 'Bearer test_key');
    assert.deepEqual(JSON.parse(calledInit.body).to, ['doc@univ-demo.dz']);
    assert.equal(sendioRes.provider, 'sendio');
    assert.equal(sendioRes.messageId, 'email_123');

    // Pièce jointe (convocations PDF) et réponse d'erreur de l'API
    await assert.rejects(
        () =>
            envoyerEmail(
                {
                    to: 'doc@univ-demo.dz',
                    subject: 'Convocation',
                    text: 'x',
                    attachments: [{ filename: 'c.pdf', content: 'JVBERg==' }],
                },
                {
                    provider: 'sendio',
                    apiKey: 'test_key',
                    fetchImpl: async (url, init) => {
                        assert.deepEqual(JSON.parse(init.body).attachments, [
                            { filename: 'c.pdf', content: 'JVBERg==' },
                        ]);
                        return {
                            ok: false,
                            status: 403,
                            json: async () => ({ message: 'domaine non vérifié' }),
                        };
                    },
                }
            ),
        /send\.io \(403\) : domaine non vérifié/
    );

    await assert.rejects(() =>
        envoyerEmail({ to: 'pas-un-email', subject: 'Test', text: 'x' }, { provider: 'mock' })
    );
});
