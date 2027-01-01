import { describe, it, beforeEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';


const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.resolve(here, '..', 'src');
const toUrl = (p) => pathToFileURL(p).href;

const PATHS = {
    supabase: toUrl(path.join(SRC, 'config', 'supabase.js')),
    audit: toUrl(path.join(SRC, 'services', 'audit.js')),
    storage: toUrl(path.join(SRC, 'services', 'storage.js')),
    these: toUrl(path.join(SRC, 'modules', 'these', 'service.js')),
    soutenance: toUrl(path.join(SRC, 'modules', 'soutenance', 'service.js')),
    attestation: toUrl(path.join(SRC, 'modules', 'attestation', 'service.js')),
    manuscrit: toUrl(path.join(SRC, 'modules', 'manuscrit', 'service.js')),
    jury: toUrl(path.join(SRC, 'modules', 'jury', 'service.js')),
    archivesService: toUrl(path.join(SRC, 'modules', 'scolarite', 'archive', 'service.js')),
};


let archiveState;
let uploadedFiles;
let deletedFiles;
let auditedCalls;

function resetState(overrides = {}) {
    archiveState = {
        existing: overrides.existing ?? null,
        inserted: null,
        insertError: overrides.insertError ?? null,
        deleted: [],
    };
    uploadedFiles = [];
    deletedFiles = [];
    auditedCalls = [];
}



function fakeSupabase() {
    return {
        from: (table) => {
            if (table !== 'archive') {
                throw new Error(`Accès Supabase direct inattendu : ${table}`);
            }
            return {
                select: () => ({
                    eq: () => ({
                        maybeSingle: async () => ({
                            data: archiveState.existing,
                            error: null,
                        }),
                    }),
                    order: () => ({
                        then: (resolve) => resolve({ data: [], error: null }),
                    }),
                }),
                insert: (payload) => ({
                    select: () => ({
                        single: async () => {
                            if (archiveState.insertError) {
                                return { data: null, error: archiveState.insertError };
                            }
                            archiveState.inserted = { id: 'arc-new', ...payload };
                            return { data: archiveState.inserted, error: null };
                        },
                    }),
                }),
                delete: () => ({
                    eq: async (field, value) => {
                        archiveState.deleted.push({ field, value });
                        return { error: null };
                    },
                }),
            };
        },
    };
}


await mock.module(PATHS.supabase, {
    namedExports: { getSupabaseClient: fakeSupabase },
});

await mock.module(PATHS.storage, {
    namedExports: {
        uploaderFichier: async (args) => {
            uploadedFiles.push(args);
            return { bucket: args.bucket, path: args.chemin };
        },
        telechargerFichier: async ({ bucket, chemin }) =>
            Buffer.from(`%PDF-1.4 fake for ${bucket}/${chemin}`),
        supprimerFichier: async (args) => {
            deletedFiles.push(args);
            return [];
        },
        creerUrlSignee: async ({ bucket, chemin, expiresInSeconds }) => ({
            url: `https://signed.test/${bucket}/${chemin}?exp=${expiresInSeconds}`,
            expiresIn: expiresInSeconds,
        }),
    },
});

await mock.module(PATHS.audit, {
    namedExports: {
        enregistrerAudit: async (params) => {
            auditedCalls.push(params);
            return { ok: true, data: { id: 'audit-1' }, error: null };
        },
        getClientIp: () => '127.0.0.1',
    },
});

const mocks = {
    theseById: () => ({ data: null, error: null }),
    thesesByStatut: () => ({ data: [], error: null }),
    updateThese: (id, ch) => ({ data: { id, ...ch }, error: null }),
    soutenanceByThese: () => ({ data: null, error: null }),
    attestationByThese: () => ({ data: null, error: null }),
    genererAttestation: async () => Buffer.from('%PDF-1.4 attestation'),
    manuscritByThese: () => ({ data: null, error: null }),
    rapporteursByThese: () => ({ data: [], error: null }),
};

await mock.module(PATHS.these, {
    namedExports: {
        getTheseById: async (id) => mocks.theseById(id),
        getThesesByStatut: async (s) => mocks.thesesByStatut(s),
        updateThese: async (id, ch) => mocks.updateThese(id, ch),
    },
});

await mock.module(PATHS.soutenance, {
    namedExports: {
        getSoutenanceByThese: async (theseId) => mocks.soutenanceByThese(theseId),
    },
});

await mock.module(PATHS.attestation, {
    namedExports: {
        getAttestationByTheseId: async (theseId) => mocks.attestationByThese(theseId),
        genererAttestation: async (...args) => mocks.genererAttestation(...args),
    },
});

await mock.module(PATHS.manuscrit, {
    namedExports: {
        getManuscritFinal: async (theseId) => mocks.manuscritByThese(theseId),
    },
});

await mock.module(PATHS.jury, {
    namedExports: {
        getRapporteurs: async (theseId) => mocks.rapporteursByThese(theseId),
    },
});



const { cloturerThese, telechargerPack } = await import(PATHS.archivesService);


function happyPath(overrides = {}) {
    const these = {
        id: 'these-1',
        numero_dossier: 'D-2024-001',
        titre: 'Titre test',
        statut: 'SOUTENU',
        doctorant_id: 'doc-1',
        doctorant: { nom: 'Doe', prenom: 'Jane' },
        ...overrides.these,
    };
    const soutenance = {
        id: 'sout-1',
        these_id: 'these-1',
        decision: 'ADMIS',
        statut_corrections: 'NON_REQUIS',
        pv_url: 'these-1/pv.pdf',
        date_soutenance: '2024-06-15',
        mention: 'Honorable',
        ...overrides.soutenance,
    };
    const attestation = {
        id: 'att-1',
        these_id: 'these-1',
        statut: 'VALIDE',
        numero_attestation: 'ATT-2024-001',
        code_verification: 'ABC123',
        attestation_pdf_url: 'these-1/att.pdf',
        ...overrides.attestation,
    };
    const manuscrit = {
        id: 'man-1',
        these_id: 'these-1',
        version: 'v2',
        chemin_stockage: 'these-1/v2.pdf',
        statut: 'valide',
        ...overrides.manuscrit,
    };
    const rapporteurs = overrides.rapporteurs ?? [
        { id: 'r1', nom_complet: 'Prof A', rapport_url: 'these-1/r1.pdf', rapport_statut: 'FAVORABLE' },
        { id: 'r2', nom_complet: 'Prof B', rapport_url: 'these-1/r2.pdf', rapport_statut: 'FAVORABLE' },
    ];

    mocks.theseById = () => ({ data: these, error: null });
    mocks.soutenanceByThese = () => ({ data: soutenance, error: null });
    mocks.attestationByThese = () => ({ data: attestation, error: null });
    mocks.manuscritByThese = () => ({ data: manuscrit, error: null });
    mocks.rapporteursByThese = () => ({ data: rapporteurs, error: null });
    mocks.updateThese = (id, ch) => ({ data: { ...these, ...ch }, error: null });
}

// tests

describe('Archives — clôture : prérequis', () => {
    beforeEach(() => resetState());

    it('refuse si thèse introuvable (404)', async () => {
        happyPath();
        mocks.theseById = () => ({ data: null, error: null });

        await assert.rejects(
            cloturerThese('these-x', { userId: 'u-1' }),
            (e) => e.statusCode === 404
        );
    });

    it("refuse si la thèse n'est pas SOUTENU (409)", async () => {
        happyPath({ these: { statut: 'CONVOQUE' } });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /SOUTENU/.test(e.message)
        );
    });

    it('refuse si la thèse est déjà archivée (409)', async () => {
        happyPath();
        resetState({ existing: { id: 'arc-existing' } });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /déjà archivée/.test(e.message)
        );
    });

    it('refuse si décision AJOURNE (409)', async () => {
        happyPath({ soutenance: { decision: 'AJOURNE' } });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /Décision/.test(e.message)
        );
    });

    it('refuse si ADMIS_AVEC_CORRECTIONS et corrections non validées (409)', async () => {
        happyPath({
            soutenance: {
                decision: 'ADMIS_AVEC_CORRECTIONS',
                statut_corrections: 'EN_ATTENTE',
            },
        });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /Décision/.test(e.message)
        );
    });

    it('accepte ADMIS_AVEC_CORRECTIONS + corrections VALIDE', async () => {
        happyPath({
            soutenance: {
                decision: 'ADMIS_AVEC_CORRECTIONS',
                statut_corrections: 'VALIDE',
            },
        });

        const { data, error } = await cloturerThese('these-1', { userId: 'u-1' });
        assert.equal(error, null);
        assert.ok(data);
    });

    it('refuse si PV signé manquant (409)', async () => {
        happyPath({ soutenance: { pv_url: null } });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /PV/.test(e.message)
        );
    });

    it('refuse si attestation absente (409)', async () => {
        happyPath();
        mocks.attestationByThese = () => ({ data: null, error: null });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /Attestation/.test(e.message)
        );
    });

    it('refuse si attestation non VALIDE (409)', async () => {
        happyPath({ attestation: { statut: 'REVOQUE' } });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /Attestation/.test(e.message)
        );
    });

    it('refuse si manuscrit final absent (409)', async () => {
        happyPath();
        mocks.manuscritByThese = () => ({ data: null, error: null });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /manuscrit/i.test(e.message)
        );
    });

    it('refuse si moins de 2 rapports téléchargeables (409)', async () => {
        happyPath({ rapporteurs: [] });

        await assert.rejects(
            cloturerThese('these-1', { userId: 'u-1' }),
            (e) => e.statusCode === 409 && /Rapports/.test(e.message)
        );
    });
});

describe('Archives — clôture : succès et intégrité', () => {
    beforeEach(() => {
        resetState();
        happyPath();
    });

    it('succès : ZIP uploadé, archive créée, thèse CLOS, audit enregistré', async () => {
        const { data, error } = await cloturerThese('these-1', { userId: 'u-1' });

        assert.equal(error, null);
        assert.ok(data);

        assert.equal(uploadedFiles.length, 1);
        assert.equal(uploadedFiles[0].bucket, 'archives');
        assert.equal(uploadedFiles[0].upsert, false);
        assert.equal(uploadedFiles[0].contentType, 'application/zip');

        assert.ok(auditedCalls.some((c) => c.action === 'CLOTURE_THESE'));
        assert.equal(archiveState.inserted.these_id, 'these-1');
        assert.equal(archiveState.inserted.cloture_par, 'u-1');
        assert.equal(archiveState.inserted.pack_zip_url, 'D-2024-001/pack.zip');
    });

    it('SHA-256 stocké correspond au contenu réel du ZIP uploadé', async () => {
        const { data } = await cloturerThese('these-1', { userId: 'u-1' });

        const zipBuffer = uploadedFiles[0].buffer;
        const expectedSha = createHash('sha256').update(zipBuffer).digest('hex');
        assert.equal(data.pack_sha256, expectedSha);

        const expectedSize = String(zipBuffer.length);
        assert.equal(data.pack_taille, expectedSize);
    });

    it('référence CERIST optionnelle est enregistrée si fournie', async () => {
        const { data } = await cloturerThese('these-1', {
            userId: 'u-1',
            ceristReference: 'CERIST-2024-ABC',
        });
        assert.equal(data.cerist_reference, 'CERIST-2024-ABC');
    });
});

describe("Archives — rollback en cas d'échec", () => {
    beforeEach(() => {
        resetState();
        happyPath();
    });

    it("supprime le ZIP si l'insertion de l'archive échoue", async () => {
        resetState({ insertError: { message: 'DB constraint' } });

        await assert.rejects(cloturerThese('these-1', { userId: 'u-1' }));

        assert.equal(deletedFiles.length, 1);
        assert.equal(deletedFiles[0].bucket, 'archives');
        assert.equal(deletedFiles[0].chemin, 'D-2024-001/pack.zip');
    });

    it('supprime archive + ZIP si la mise à jour de la thèse échoue', async () => {
        mocks.updateThese = () => ({ data: null, error: { message: 'Update failed' } });

        await assert.rejects(cloturerThese('these-1', { userId: 'u-1' }));

        assert.equal(deletedFiles.length, 1);
        assert.equal(deletedFiles[0].bucket, 'archives');
        assert.ok(archiveState.deleted.length >= 1);
        assert.equal(archiveState.deleted[0].field, 'id');
    });
});

describe('Archives — téléchargement', () => {
    beforeEach(() => resetState());

    it('retourne une URL signée si archive trouvée', async () => {
        archiveState.existing = {
            id: 'arc-1',
            pack_zip_url: 'D-2024-001/pack.zip',
            these: { numero_dossier: 'D-2024-001' },
        };

        const { data, error } = await telechargerPack('arc-1');
        assert.equal(error, null);
        assert.ok(data.url.startsWith('https://signed.test/archives/'));
        assert.equal(data.filename, 'pack_D-2024-001.zip');
    });

    it('404 si archive introuvable', async () => {
        archiveState.existing = null;

        const { data, error } = await telechargerPack('arc-x');
        assert.equal(data, null);
        assert.equal(error.statusCode, 404);
    });
});