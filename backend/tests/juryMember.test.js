import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import { app } from '../src/app.js';
import {
    MAX_RAPPORT_PDF_SIZE_BYTES,
    deposerRapport,
    obtenirManuscrit,
} from '../src/modules/jury/service.js';
import { createMemorySupabase } from './helpers/memorySupabase.js';

async function genererPdfValide() {
    const doc = await PDFDocument.create();
    doc.addPage([400, 400]);
    return Buffer.from(await doc.save());
}

function creerSupabaseJury(seed, { uploadSpy = [], errorOnTable = null } = {}) {
    const base = createMemorySupabase(seed);
    return {
        state: base.state,
        from: (table) => {
            if (errorOnTable && errorOnTable.table === table) {
                const errResp = { data: null, error: errorOnTable.error };
                const failApi = {
                    select: () => failApi,
                    eq: () => failApi,
                    in: () => failApi,
                    order: () => failApi,
                    limit: () => failApi,
                    maybeSingle: async () => errResp,
                    single: async () => errResp,
                    then: (ok, ko) => Promise.resolve(errResp).then(ok, ko),
                };
                return failApi;
            }
            return base.from(table);
        },
        storage: {
            from: (bucket) => ({
                createSignedUrl: async (path, ttl) => ({
                    data: { signedUrl: `https://signed.local/${bucket}/${path}?ttl=${ttl}` },
                    error: null,
                }),
                upload: async (path, buffer) => {
                    uploadSpy.push({ bucket, path, size: buffer.length });
                    return { data: { path }, error: null };
                },
            }),
        },
    };
}

function seedDeBase() {
    return {
        these: [
            {
                id: 't1',
                titre: 'Thèse IA',
                doctorant_id: 'doc1',
                directeur_id: 'dir1',
                co_directeur_id: 'codir1',
            },
        ],
        profile: [
            { id: 'scol1', role: 'scolarite', actif: true },
            { id: 'scol2', role: 'scolarite', actif: false },
        ],
        jury_member: [
            {
                id: 'jm1',
                these_id: 't1',
                membre_id: 'rap1',
                qualite: 'RAPPORTEUR',
                rapport_statut: 'FAVORABLE',
                rapport_url: 't1/jm1/ancien.pdf',
                rapport_signe: true,
            },
            {
                id: 'jm2',
                these_id: 't1',
                membre_id: 'rap2',
                qualite: 'RAPPORTEUR',
                rapport_statut: 'EN_ATTENTE',
                rapport_url: null,
                rapport_signe: false,
            },
        ],
        manuscrit: [
            {
                id: 'm1',
                these_id: 't1',
                statut: 'valide',
                nom_fichier: 'manuscrit.pdf',
                chemin_stockage: 't1/v1.pdf',
                version: 'v1',
                sha256: 'abc',
                nb_pages: 120,
                est_verrouille: true,
                date_fin_embargo: '2099-01-01',
            },
        ],
        notification: [],
        audit_logs: [],
    };
}

test('obtenirManuscrit autorise la lecture même si verrouillé ou sous embargo', async () => {
    const sb = creerSupabaseJury(seedDeBase());
    const result = await obtenirManuscrit('rap1', 'jm1', sb);
    assert.equal(result.expiresIn, 60);
    assert.equal(result.manuscrit.id, 'm1');
    assert.ok(result.url.includes('t1/v1.pdf'));
});

test('obtenirManuscrit renvoie 400 sur UUID invalide et 500 sur erreur BDD', async () => {
    const sb22P02 = creerSupabaseJury(seedDeBase(), {
        errorOnTable: { table: 'jury_member', error: { code: '22P02', message: 'bad uuid' } },
    });
    await assert.rejects(
        () => obtenirManuscrit('rap1', 'bad-id', sb22P02),
        (err) => err.statusCode === 400
    );

    const sbDbErr = creerSupabaseJury(seedDeBase(), {
        errorOnTable: { table: 'manuscrit', error: { code: 'XX000', message: 'db down' } },
    });
    await assert.rejects(
        () => obtenirManuscrit('rap1', 'jm1', sbDbErr),
        (err) => err.statusCode === 500
    );
});

test('deposerRapport notifie scolarite et chaque acteur avec un lien valide', async () => {
    const uploadSpy = [];
    const sb = creerSupabaseJury(seedDeBase(), { uploadSpy });
    const pdf = await genererPdfValide();

    await deposerRapport(
        {
            userId: 'rap2',
            juryMemberId: 'jm2',
            avis: 'RESERVES',
            appreciation: 'Analyse solide mais quelques précisions attendues.',
            pdfBuffer: pdf,
            pdfMimeType: 'application/pdf',
            pdfName: 'rapport-2.pdf',
            ipAddress: '127.0.0.1',
        },
        sb
    );

    assert.equal(uploadSpy.length, 1);
    assert.equal(uploadSpy[0].bucket, 'rapports-jury');

    const liensParUser = Object.fromEntries(
        sb.state.notification.map((n) => [n.user_id, n.lien])
    );
    assert.equal(liensParUser.scol1, '/scolarite/convocations');
    assert.equal(liensParUser.scol2, undefined);
    assert.equal(liensParUser.doc1, '/doctorant/jury');
    assert.equal(liensParUser.dir1, '/directeur/these/t1');
    assert.equal(liensParUser.codir1, '/directeur/these/t1');
    assert.equal(liensParUser.rap1, '/jury/theses');
    assert.equal(liensParUser.rap2, '/jury/theses');
});

test('deposerRapport exige un PDF au premier depot, conserve rapport_signe ensuite et rejette PDF corrompu ou > 15 Mo', async () => {
    const sb = creerSupabaseJury(seedDeBase());

    await assert.rejects(
        () =>
            deposerRapport(
                {
                    userId: 'rap2',
                    juryMemberId: 'jm2',
                    avis: 'FAVORABLE',
                    appreciation: 'Premier dépôt sans fichier PDF joint.',
                    pdfBuffer: null,
                },
                sb
            ),
        (err) => err.statusCode === 400
    );

    const updated = await deposerRapport(
        {
            userId: 'rap1',
            juryMemberId: 'jm1',
            avis: 'FAVORABLE',
            appreciation: 'Appréciation mise à jour sans remplacer le fichier signé.',
            pdfBuffer: null,
        },
        sb
    );
    assert.equal(updated.rapport_signe, true);
    assert.equal(updated.rapport_url, 't1/jm1/ancien.pdf');

    await assert.rejects(
        () =>
            deposerRapport(
                {
                    userId: 'rap1',
                    juryMemberId: 'jm1',
                    avis: 'FAVORABLE',
                    appreciation: 'Test avec un fichier PDF corrompu.',
                    pdfBuffer: Buffer.from('%PDF-1.4 contenu invalide'),
                    pdfMimeType: 'application/pdf',
                },
                sb
            ),
        (err) => err.statusCode === 400
    );

    const tropGros = Buffer.alloc(MAX_RAPPORT_PDF_SIZE_BYTES + 1, 0x20);
    tropGros.write('%PDF-');
    await assert.rejects(
        () =>
            deposerRapport(
                {
                    userId: 'rap1',
                    juryMemberId: 'jm1',
                    avis: 'FAVORABLE',
                    appreciation: 'Test avec un fichier dépassant la limite.',
                    pdfBuffer: tropGros,
                    pdfMimeType: 'application/pdf',
                },
                sb
            ),
        (err) => err.statusCode === 413
    );
});

test('HTTP Jury : route rapport protégée (401 sans session)', async () => {
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    try {
        const port = server.address().port;
        const res = await fetch(`http://127.0.0.1:${port}/api/jury/jm1/rapport`, {
            method: 'POST',
            headers: { 'X-Filename': '%E0%A4%A' },
        });
        assert.equal(res.status, 401);
    } finally {
        server.close();
        server.closeAllConnections();
    }
});
