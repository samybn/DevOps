import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
    MAX_PDF_SIZE_BYTES,
    analyserPdf,
    calculerDateFinEmbargo,
    calculerSha256,
    genererAttestationPdf,
} from '../src/utils/pdf.js';
import {
    deposerDoctorantManuscrit,
    getDoctorantAttestation,
    getDoctorantAttestationPdf,
    getDoctorantDashboard,
    getDoctorantJury,
    getManuscritDownloadUrl,
    peutDeposerManuscrit,
} from '../src/modules/doctorant/service.js';

async function makeSamplePdf(pageCount = 2) {
    const doc = await PDFDocument.create();
    for (let i = 0; i < pageCount; i += 1) {
        doc.addPage([300, 400]);
    }
    return Buffer.from(await doc.save());
}

function createMemoryDoctorantSupabase({
    theses = [],
    manuscrits = [],
    soutenances = [],
    juryMembers = [],
    juryValidations = [],
    convocations = [],
    attestations = [],
    salles = [],
    profiles = [],
    notifications = [],
    failManuscritInsert = false,
} = {}) {
    const state = {
        theses: [...theses],
        manuscrits: [...manuscrits],
        soutenances: [...soutenances],
        juryMembers: [...juryMembers],
        juryValidations: [...juryValidations],
        convocations: [...convocations],
        attestations: [...attestations],
        salles: [...salles],
        profiles: [...profiles],
        notifications: [...notifications],
        audits: [],
    };

    const getStore = (table) => {
        switch (table) {
            case 'these': return state.theses;
            case 'manuscrit': return state.manuscrits;
            case 'soutenance': return state.soutenances;
            case 'jury_member': return state.juryMembers;
            case 'jury_validation': return state.juryValidations;
            case 'convocation': return state.convocations;
            case 'attestation': return state.attestations;
            case 'salle': return state.salles;
            case 'profile': return state.profiles;
            case 'notification': return state.notifications;
            case 'audit_logs': return state.audits;
            default: return [];
        }
    };

    return {
        state,
        storage: {
            from: () => ({
                createSignedUrl: async (path, ttl) => ({
                    data: { signedUrl: `https://signed.example/${path}?ttl=${ttl}` },
                    error: null,
                }),
            }),
        },
        from(table) {
            return {
                select(_cols, opts) {
                    const filters = [];
                    const api = {
                        eq(col, val) {
                            filters.push((r) => r[col] === val);
                            return api;
                        },
                        in(col, vals) {
                            filters.push((r) => vals.includes(r[col]));
                            return api;
                        },
                        order() {
                            return api;
                        },
                        limit() {
                            return api;
                        },
                        async maybeSingle() {
                            const list = getStore(table).filter((r) => filters.every((f) => f(r)));
                            return { data: list[0] ? { ...list[0] } : null, error: null };
                        },
                        then(resolve) {
                            const list = getStore(table).filter((r) => filters.every((f) => f(r)));
                            if (opts?.head && opts?.count === 'exact') {
                                return resolve({ data: null, count: list.length, error: null });
                            }
                            return resolve({ data: list.map((r) => ({ ...r })), error: null });
                        },
                    };
                    return api;
                },
                insert(payload) {
                    if (table === 'manuscrit' && failManuscritInsert) {
                        return {
                            select: () => ({
                                single: async () => ({
                                    data: null,
                                    error: { message: 'db insert error' },
                                }),
                            }),
                        };
                    }
                    const arr = Array.isArray(payload) ? payload : [payload];
                    const inserted = arr.map((item, idx) => ({
                        id: item.id || `${table}-${getStore(table).length + idx + 1}`,
                        created_at: new Date().toISOString(),
                        ...item,
                    }));
                    getStore(table).push(...inserted);
                    return {
                        select: () => ({
                            single: async () => ({ data: { ...inserted[0] }, error: null }),
                            then: (resolve) => resolve({ data: inserted, error: null }),
                        }),
                    };
                },
                update(payload) {
                    const filters = [];
                    const api = {
                        eq(col, val) {
                            filters.push((r) => r[col] === val);
                            return api;
                        },
                        then(resolve) {
                            for (const r of getStore(table)) {
                                if (filters.every((f) => f(r))) Object.assign(r, payload);
                            }
                            return resolve({ data: null, error: null });
                        },
                    };
                    return api;
                },
            };
        },
    };
}

// ── Utilitaires PDF & embargo ───────────────────────────────────────────────
test('analyserPdf accepte un vrai PDF, compte les pages et calcule SHA-256', async () => {
    const buffer = await makeSamplePdf(3);
    const res = await analyserPdf(buffer, 'application/pdf');
    assert.equal(res.nbPages, 3);
    assert.equal(res.tailleOctets, buffer.length);
    assert.equal(res.sha256, calculerSha256(buffer));
    assert.equal(res.sha256.length, 64);
});

test('analyserPdf refuse mauvais MIME, contenu non-PDF, PDF corrompu et > 50 Mo', async () => {
    const buffer = await makeSamplePdf(1);

    await assert.rejects(
        () => analyserPdf(buffer, 'image/png'),
        (err) => err.statusCode === 400
    );
    await assert.rejects(
        () => analyserPdf(Buffer.from('pas un pdf'), 'application/pdf'),
        (err) => err.statusCode === 400
    );
    await assert.rejects(
        () => analyserPdf(Buffer.from('%PDF-1.7 corrupted data'), 'application/pdf'),
        (err) => err.statusCode === 400
    );

    await assert.rejects(
        () => analyserPdf(Buffer.alloc(MAX_PDF_SIZE_BYTES + 1), 'application/pdf'),
        (err) => err.statusCode === 413
    );
});

test('calculerDateFinEmbargo gère aucun, 1an et 2ans', () => {
    const ref = new Date('2026-12-28T10:00:00Z');
    assert.equal(calculerDateFinEmbargo('aucun', ref), null);
    assert.equal(calculerDateFinEmbargo('1an', ref), '2027-12-28');
    assert.equal(calculerDateFinEmbargo('2ans', ref), '2028-12-28');
    assert.throws(() => calculerDateFinEmbargo('5ans', ref));
});

test('peutDeposerManuscrit bloque après convocation sauf corrections requises', () => {
    assert.equal(peutDeposerManuscrit({ statut: 'PROPOSE' }).autorise, true);
    assert.equal(peutDeposerManuscrit({ statut: 'VALIDE' }).autorise, true);
    assert.equal(peutDeposerManuscrit({ statut: 'CONVOQUE' }).autorise, false);
    assert.equal(peutDeposerManuscrit({ statut: 'SOUTENU' }).autorise, false);
    assert.equal(peutDeposerManuscrit({ statut: 'CLOS' }).autorise, false);

    const corr = peutDeposerManuscrit(
        { statut: 'SOUTENU' },
        { decision: 'ADMIS_AVEC_CORRECTIONS', statut_corrections: 'EN_ATTENTE' }
    );
    assert.equal(corr.autorise, true);
    assert.equal(corr.mode, 'corrections');

    const corrClosed = peutDeposerManuscrit(
        { statut: 'CLOS' },
        { decision: 'ADMIS_AVEC_CORRECTIONS', statut_corrections: 'EN_ATTENTE' }
    );
    assert.equal(corrClosed.autorise, false);
});

test('genererAttestationPdf produit un PDF valide avec QR code', async () => {
    const pdf = await genererAttestationPdf({
        attestation: {
            numero_attestation: 'ATT-2026-0001',
            code_verification: 'VERIF-2026-0001',
            date_delivrance: '2026-04-15',
            statut: 'VALIDE',
        },
        these: {
            titre: 'Optimisation des réseaux de capteurs – étude avancée',
            specialite: 'Informatique',
            laboratoire: 'LIMED',
            regime: 'Doctorat LMD',
        },
        doctorant: {
            prenom: 'Amira',
            nom: 'Benali',
            matricule: '2023-DOC-01',
            date_naissance: '1998-05-14',
            etablissement: 'Université Abderrahmane Mira - Béjaïa',
        },
        soutenance: {
            date_soutenance: '2026-04-15',
            mention: 'Très Honorable avec Félicitations',
        },
        verificationUrl: 'http://localhost:5173/verification/VERIF-2026-0001',
    });
    assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
    const parsed = await PDFDocument.load(pdf);
    assert.equal(parsed.getPageCount(), 1);
});

// ── Service Doctorant ───────────────────────────────────────────────────────
test('deposerDoctorantManuscrit incrémente la version, notifie le directeur et trace audit', async () => {
    const buffer = await makeSamplePdf(4);
    const uploads = [];
    const sb = createMemoryDoctorantSupabase({
        theses: [
            {
                id: 't1',
                numero_dossier: 'THESE-2026-001',
                titre: 'Ma thèse',
                doctorant_id: 'doc-1',
                directeur_id: 'dir-1',
                statut: 'VALIDE',
            },
        ],
        manuscrits: [
            { id: 'm1', these_id: 't1', version: 'v1', nom_fichier: 'old.pdf' },
        ],
    });

    const res = await deposerDoctorantManuscrit(
        {
            user: { id: 'doc-1', prenom: 'Amira', nom: 'Benali' },
            fileBuffer: buffer,
            mimeType: 'application/pdf',
            originalName: 'these finale.pdf',
            embargo: '1an',
        },
        {
            supabaseClient: sb,
            uploadFn: async (arg) => {
                uploads.push(arg);
                return { bucket: arg.bucket, path: arg.chemin };
            },
            removeFn: async () => [],
        }
    );

    assert.equal(res.ok, true);
    assert.equal(res.mode, 'initial');
    assert.equal(res.manuscrit.version, 'v2');
    assert.equal(res.manuscrit.nb_pages, 4);
    assert.equal(res.manuscrit.embargo, '1an');
    assert.ok(res.manuscrit.date_fin_embargo);
    assert.equal(res.manuscrit.sha256, calculerSha256(buffer));
    assert.equal(uploads.length, 1);
    assert.equal(uploads[0].chemin, 'THESE-2026-001/v2.pdf');
    assert.equal(sb.state.notifications.length, 1);
    assert.equal(sb.state.notifications[0].user_id, 'dir-1');
    assert.equal(sb.state.audits.length, 1);
});

test('deposerDoctorantManuscrit bloque après convocation et rollback Storage si erreur BDD', async () => {
    const buffer = await makeSamplePdf(1);

    const sbLocked = createMemoryDoctorantSupabase({
        theses: [{ id: 't1', doctorant_id: 'doc-1', statut: 'CONVOQUE' }],
    });
    await assert.rejects(
        () =>
            deposerDoctorantManuscrit(
                {
                    user: { id: 'doc-1', prenom: 'A', nom: 'B' },
                    fileBuffer: buffer,
                    mimeType: 'application/pdf',
                    originalName: 'a.pdf',
                },
                { supabaseClient: sbLocked }
            ),
        (err) => err.statusCode === 403
    );

    const removed = [];
    const sbFail = createMemoryDoctorantSupabase({
        theses: [
            { id: 't1', numero_dossier: 'T1', doctorant_id: 'doc-1', statut: 'PROPOSE' },
        ],
        failManuscritInsert: true,
    });
    await assert.rejects(
        () =>
            deposerDoctorantManuscrit(
                {
                    user: { id: 'doc-1', prenom: 'A', nom: 'B' },
                    fileBuffer: buffer,
                    mimeType: 'application/pdf',
                    originalName: 'a.pdf',
                },
                {
                    supabaseClient: sbFail,
                    uploadFn: async (arg) => ({ bucket: arg.bucket, path: arg.chemin }),
                    removeFn: async (arg) => {
                        removed.push(arg.chemin);
                        return [];
                    },
                }
            ),
        (err) => err.statusCode === 500
    );
    assert.deepEqual(removed, ['T1/v1.pdf']);
});

test('getManuscritDownloadUrl isole les doctorants et signe 60s pour le propriétaire', async () => {
    const sb = createMemoryDoctorantSupabase({
        theses: [
            { id: 't1', doctorant_id: 'doc-1' },
            { id: 't2', doctorant_id: 'doc-2' },
        ],
        manuscrits: [
            { id: 'm1', these_id: 't1', chemin_stockage: 'T1/v1.pdf', nom_fichier: 'mine.pdf' },
            { id: 'm2', these_id: 't2', chemin_stockage: 'T2/v1.pdf', nom_fichier: 'other.pdf' },
        ],
    });

    const ok = await getManuscritDownloadUrl('doc-1', 'm1', sb);
    assert.equal(ok.expiresIn, 60);
    assert.ok(ok.url.includes('ttl=60'));

    await assert.rejects(
        () => getManuscritDownloadUrl('doc-1', 'm2', sb),
        (err) => err.statusCode === 404
    );
});

test('getDoctorantDashboard, getDoctorantJury et getDoctorantAttestation + PDF fonctionnent', async () => {
    const sb = createMemoryDoctorantSupabase({
        theses: [
            {
                id: 't1',
                numero_dossier: 'THESE-1',
                titre: 'Ma thèse IA',
                specialite: 'Informatique',
                laboratoire: 'LIMED',
                regime: 'Doctorat LMD',
                doctorant_id: 'doc-1',
                directeur_id: 'dir-1',
                statut: 'SOUTENU',
            },
        ],
        profiles: [
            { id: 'dir-1', nom: 'Haddad', prenom: 'Karim', email: 'k@univ.dz', grade: 'Professeur', habiliation_diriger_rech: true },
        ],
        salles: [{ id: 'sal-1', numero: 102, bloc: 'A', localisation: 'Campus', capacite: 50, visioconference: true }],
        soutenances: [{ id: 's1', these_id: 't1', salle_id: 'sal-1', date_soutenance: '2026-04-15', heure_debut: '09:00', statut: 'SOUTENUE', decision: 'ADMIS', mention: 'Très Honorable' }],
        juryMembers: [{ id: 'jm-1', these_id: 't1', nom_complet: 'Pr. Bouzid', qualite: 'PRESIDENT', grade: 'Professeur', hdr: true, est_externe: false }],
        convocations: [{ id: 'c1', soutenance_id: 's1', destinataire_id: 'doc-1', role_destinataire: 'DOCTORANT', statut_envoi: 'ENVOYEE', lettre_convocation_url: 'conv/1.pdf' }],
        attestations: [{ id: 'a1', these_id: 't1', code_verification: 'VERIF-1', numero_attestation: 'ATT-1', date_delivrance: '2026-04-15', statut: 'VALIDE', attestation_pdf_url: null }],
        notifications: [{ id: 'n1', user_id: 'doc-1', titre: 'Info', message: 'Test', lu: false }],
    });

    const user = { id: 'doc-1', prenom: 'Amira', nom: 'Benali', matricule: 'M1', date_naissance: '1998-01-01', etablissement: 'Univ' };

    const dash = await getDoctorantDashboard(user, sb);
    assert.equal(dash.unreadCount, 1);
    assert.equal(dash.directeur.nom, 'Haddad');
    assert.equal(dash.timeline.find((s) => s.code === 'SOUTENU').state, 'current');

    const juryData = await getDoctorantJury('doc-1', sb);
    assert.equal(juryData.membres.length, 1);
    assert.equal(juryData.salle.label, 'Salle 102 · Bloc A · Campus');
    assert.equal(juryData.convocation.hasFile, true);

    const att = await getDoctorantAttestation(user, sb, { baseUrl: 'http://localhost:5173' });
    assert.ok(att.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.equal(att.verificationUrl, 'http://localhost:5173/verification/VERIF-1');

    const attPdf = await getDoctorantAttestationPdf(user, sb, { baseUrl: 'http://localhost:5173' });
    assert.equal(attPdf.source, 'generated');
    assert.equal(attPdf.buffer.subarray(0, 5).toString('ascii'), '%PDF-');
});
