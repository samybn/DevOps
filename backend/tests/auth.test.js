import { test } from 'node:test';
import assert from 'node:assert/strict';
import legacySha256Hash from '../src/utils/hash.js';
import {
    hashPassword,
    verifyPassword,
    validatePasswordStrength,
} from '../src/utils/password.js';
import {
    PASSWORD_LINK_PURPOSES,
    creerTokenMotDePasse,
    verifierTokenMotDePasse,
    envoyerLienMotDePasse,
} from '../src/utils/passwordLink.js';
import {
    createRequireAuth,
    requireRole,
    signSessionToken,
} from '../src/middlewares/auth.js';
import {
    loginUser,
    envoyerLienActivationPourAdmin,
    requestPasswordReset,
    resetPasswordWithToken,
    changePasswordForUser,
} from '../src/modules/auth/service.js';
import { modifierMonProfil } from '../src/modules/profil/service.js';

const TEST_SECRET = 'test_jwt_secret_key_for_unit_tests_only_123456';

function makeFakeSupabase({ userRow = null, profileRow = null, onUpdate } = {}) {
    return {
        from: (table) => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => {
                        if (table === 'users') return { data: userRow, error: null };
                        if (table === 'profile') return { data: profileRow, error: null };
                        return { data: null, error: null };
                    },
                }),
            }),
            update: (payload) => ({
                eq: () => {
                    if (onUpdate) onUpdate(table, payload);
                    return {
                        select: () => ({
                            single: async () => ({
                                data: { ...(profileRow || {}), ...payload },
                                error: null,
                            }),
                        }),
                        then: (resolve) => resolve({ data: null, error: null }),
                    };
                },
            }),
            insert: () => ({
                select: () => ({
                    single: async () => ({ data: { id: 'audit-1' }, error: null }),
                }),
            }),
        }),
    };
}

// ── Password scrypt + legacy SHA-256 compatibility ──────────────────────────
test('hashPassword / verifyPassword supportent scrypt salé', () => {
    const h1 = hashPassword('MonMotDePasse1');
    const h2 = hashPassword('MonMotDePasse1');
    assert.ok(h1.startsWith('scrypt$'));
    assert.notEqual(h1, h2); // sel différent à chaque appel

    const ok = verifyPassword('MonMotDePasse1', h1);
    assert.deepEqual(ok, { valid: true, needsRehash: false });

    const ko = verifyPassword('Mauvais123', h1);
    assert.deepEqual(ko, { valid: false, needsRehash: false });
});

test('verifyPassword reste compatible avec legacy SHA-256 et demande le rehash', () => {
    const legacy = legacySha256Hash('SecretDemo2026');
    const ok = verifyPassword('SecretDemo2026', legacy);
    assert.deepEqual(ok, { valid: true, needsRehash: true });

    const ko = verifyPassword('AutreMotDePasse', legacy);
    assert.deepEqual(ko, { valid: false, needsRehash: false });
});

test('validatePasswordStrength impose longueur et lettre+chiffre', () => {
    assert.equal(validatePasswordStrength('abc1').ok, false);
    assert.equal(validatePasswordStrength('abcdefgh').ok, false);
    assert.equal(validatePasswordStrength('12345678').ok, false);
    assert.equal(validatePasswordStrength('Secret2026').ok, true);
});

// ── Password links (activation 48h + reset 30m, usage unique via fp) ───────
test('creerTokenMotDePasse et verifierTokenMotDePasse garantissent usage unique', () => {
    const userBefore = { id: 'u1', email: 'a@univ-demo.dz', password_hash: null };
    const { token, expiresIn } = creerTokenMotDePasse(
        userBefore,
        PASSWORD_LINK_PURPOSES.ACTIVATION,
        { secret: TEST_SECRET }
    );
    assert.equal(expiresIn, '48h');

    const payload = verifierTokenMotDePasse(token, userBefore, { secret: TEST_SECRET });
    assert.equal(payload.purpose, 'activation');
    assert.equal(payload.fp, 'EMPTY');

    // Dès que le mot de passe est défini, l'ancien lien est invalidé
    const userAfter = { ...userBefore, password_hash: hashPassword('NouveauMdp1') };
    assert.throws(
        () => verifierTokenMotDePasse(token, userAfter, { secret: TEST_SECRET }),
        /déjà été utilisé/
    );
});

test('envoyerLienMotDePasse crée un lien reset 30m en mode mock', async () => {
    const res = await envoyerLienMotDePasse(
        { id: 'u2', email: 'b@univ-demo.dz', password_hash: 'h', nom: 'Ben', prenom: 'Ali' },
        PASSWORD_LINK_PURPOSES.RESET,
        { secret: TEST_SECRET, provider: 'mock', baseUrl: 'http://localhost:5173' }
    );
    assert.equal(res.ok, true);
    assert.equal(res.expiresIn, '30m');
    assert.ok(res.url.startsWith('http://localhost:5173/reset-password?token='));
    assert.ok(res.url.includes('mode=reset'));
});

// ── Login service ───────────────────────────────────────────────────────────
test('loginUser bloque un compte non activé (password_hash = null) avec 403', async () => {
    const sb = makeFakeSupabase({
        userRow: { id: 'u1', email: 'doc@univ-demo.dz', password_hash: null },
    });
    await assert.rejects(
        () => loginUser({ email: 'doc@univ-demo.dz', password: 'Test1234' }, { supabaseClient: sb, jwtSecret: TEST_SECRET }),
        (err) => err.statusCode === 403 && /pas encore activé/i.test(err.message)
    );
});

test('loginUser migre un ancien SHA-256 vers scrypt et renvoie redirectTo', async () => {
    const updated = [];
    const sb = makeFakeSupabase({
        userRow: {
            id: 'u1',
            email: 'doc@univ-demo.dz',
            password_hash: legacySha256Hash('Pass2026'),
        },
        profileRow: {
            id: 'u1',
            email: 'doc@univ-demo.dz',
            nom: 'Benali',
            prenom: 'Amira',
            role: 'doctorant',
            habiliation_diriger_rech: false,
            actif: true,
        },
        onUpdate: (table, payload) => updated.push({ table, payload }),
    });

    const res = await loginUser(
        { email: 'DOC@univ-demo.dz ', password: 'Pass2026' },
        { supabaseClient: sb, jwtSecret: TEST_SECRET }
    );
    assert.equal(res.redirectTo, '/doctorant');
    assert.equal(res.user.hdr, false);
    assert.ok(res.token);
    assert.equal(updated.length, 1);
    assert.equal(updated[0].table, 'users');
    assert.ok(updated[0].payload.password_hash.startsWith('scrypt$'));
});

test('loginUser refuse un compte désactivé avec 403', async () => {
    const sb = makeFakeSupabase({
        userRow: {
            id: 'u1',
            email: 'doc@univ-demo.dz',
            password_hash: hashPassword('Pass2026'),
        },
        profileRow: {
            id: 'u1',
            email: 'doc@univ-demo.dz',
            role: 'doctorant',
            actif: false,
        },
    });
    await assert.rejects(
        () => loginUser({ email: 'doc@univ-demo.dz', password: 'Pass2026' }, { supabaseClient: sb, jwtSecret: TEST_SECRET }),
        (err) => err.statusCode === 403
    );
});

// ── Middleware requireAuth & requireRole ────────────────────────────────────
test('requireAuth mappe habiliation_diriger_rech en hdr et requireRole filtre', async () => {
    const profileRow = {
        id: 'dir-1',
        email: 'dir@univ-demo.dz',
        nom: 'Haddad',
        prenom: 'Karim',
        role: 'directeur',
        habiliation_diriger_rech: true,
        actif: true,
    };
    const token = signSessionToken(profileRow, { secret: TEST_SECRET });
    const sb = makeFakeSupabase({ profileRow });
    const middleware = createRequireAuth({ supabaseClient: sb, jwtSecret: TEST_SECRET });

    const req = { headers: { authorization: `Bearer ${token}` }, cookies: {} };
    let nextErr = null;
    await middleware(req, {}, (err) => {
        nextErr = err || null;
    });

    assert.equal(nextErr, null);
    assert.equal(req.user.role, 'directeur');
    assert.equal(req.user.hdr, true);

    let roleErr = null;
    requireRole('admin')(req, {}, (err) => {
        roleErr = err || null;
    });
    assert.equal(roleErr?.statusCode, 403);

    let roleOkErr = null;
    requireRole('directeur', 'admin')(req, {}, (err) => {
        roleOkErr = err || null;
    });
    assert.equal(roleOkErr, null);
});

test('envoyerLienActivationPourAdmin renvoie 48h pour un utilisateur actif', async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || TEST_SECRET;
    const sb = makeFakeSupabase({
        userRow: { id: 'u-new', email: 'new@univ-demo.dz', password_hash: null },
        profileRow: { nom: 'Test', prenom: 'User', actif: true },
    });
    const res = await envoyerLienActivationPourAdmin(
        { userId: 'u-new', adminId: 'admin-1' },
        { supabaseClient: sb, emailOptions: { secret: TEST_SECRET, provider: 'mock' } }
    );
    assert.equal(res.ok, true);
    assert.equal(res.expiresIn, '48h');
});

// ── Profil ──────────────────────────────────────────────────────────────────
test('modifierMonProfil interdit la modification du rôle et autorise telephone + notifications', async () => {
    const currentUser = {
        id: 'u1',
        role: 'doctorant',
        preferences: { langue: 'fr', theme: 'clair', notifications: true },
    };
    const sb = makeFakeSupabase({ profileRow: currentUser });

    await assert.rejects(
        () => modifierMonProfil(currentUser, { role: 'admin' }, null, sb),
        (err) => err.statusCode === 403
    );

    const updated = await modifierMonProfil(
        currentUser,
        { telephone: '0550123456', preferences: { notifications: false } },
        null,
        sb
    );
    assert.equal(updated.telephone, '0550123456');
    assert.equal(updated.preferences.notifications, false);
    assert.equal(updated.preferences.langue, 'fr');
});

// ── Forgot / Reset / Change password ────────────────────────────────────────
test('requestPasswordReset répond neutre si email inconnu ou inactif, et envoie un lien activation/reset', async () => {
    const unknown = await requestPasswordReset(
        { email: 'inconnu@univ-demo.dz' },
        { supabaseClient: makeFakeSupabase({ userRow: null }) }
    );
    assert.equal(unknown.ok, true);
    assert.match(unknown.message, /Si cette adresse/i);

    const inactive = await requestPasswordReset(
        { email: 'off@univ-demo.dz' },
        {
            supabaseClient: makeFakeSupabase({
                userRow: { id: 'u-off', email: 'off@univ-demo.dz', password_hash: 'x' },
                profileRow: { nom: 'Off', prenom: 'User', actif: false },
            }),
        }
    );
    assert.equal(inactive.ok, true);
    assert.equal(inactive.message, unknown.message);

    // Compte non activé (password_hash = null) -> activation 48h sans révéler d'info
    const audits = [];
    const sbActivation = {
        from: (table) => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => {
                        if (table === 'users') {
                            return { data: { id: 'u-new', email: 'new@univ-demo.dz', password_hash: null }, error: null };
                        }
                        if (table === 'profile') {
                            return { data: { nom: 'New', prenom: 'Doc', actif: true }, error: null };
                        }
                        return { data: null, error: null };
                    },
                }),
            }),
            insert: (payload) => {
                audits.push(payload);
                return { select: () => ({ single: async () => ({ data: { id: 'a1' }, error: null }) }) };
            },
        }),
    };
    const resAct = await requestPasswordReset(
        { email: 'new@univ-demo.dz' },
        { supabaseClient: sbActivation, emailOptions: { secret: TEST_SECRET, provider: 'mock' } }
    );
    assert.equal(resAct.ok, true);
    assert.equal(resAct.message, unknown.message);
    assert.equal(audits[0].action, 'DEMANDE_ACTIVATION');
    assert.equal(audits[0].details.expiresIn, '48h');
});

test('resetPasswordWithToken active un compte, refuse un mot de passe faible et empêche la réutilisation', async () => {
    const userState = { id: 'u-act', email: 'act@univ-demo.dz', password_hash: null };
    const sb = {
        from: (table) => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => {
                        if (table === 'users') return { data: { ...userState }, error: null };
                        if (table === 'profile') return { data: { actif: true }, error: null };
                        return { data: null, error: null };
                    },
                }),
            }),
            update: (payload) => ({
                eq: async () => {
                    if (table === 'users') userState.password_hash = payload.password_hash;
                    return { data: null, error: null };
                },
            }),
            insert: () => ({
                select: () => ({ single: async () => ({ data: { id: 'a1' }, error: null }) }),
            }),
        }),
    };

    const { token } = creerTokenMotDePasse(
        userState,
        PASSWORD_LINK_PURPOSES.ACTIVATION,
        { secret: TEST_SECRET }
    );

    await assert.rejects(
        () => resetPasswordWithToken({ token, newPassword: 'court' }, { supabaseClient: sb, jwtSecret: TEST_SECRET }),
        (err) => err.statusCode === 400
    );

    const ok = await resetPasswordWithToken(
        { token, newPassword: 'MonPassword2026' },
        { supabaseClient: sb, jwtSecret: TEST_SECRET }
    );
    assert.equal(ok.ok, true);
    assert.equal(ok.mode, 'activation');
    assert.ok(userState.password_hash.startsWith('scrypt$'));

    // Réutilisation du même lien après activation -> refusée
    await assert.rejects(
        () => resetPasswordWithToken({ token, newPassword: 'AutrePassword2026' }, { supabaseClient: sb, jwtSecret: TEST_SECRET }),
        (err) => err.statusCode === 400 && /déjà été utilisé/i.test(err.message)
    );
});

test('changePasswordForUser vérifie l’ancien mot de passe et met à jour en scrypt', async () => {
    const userState = {
        id: 'u-cp',
        email: 'cp@univ-demo.dz',
        password_hash: hashPassword('AncienPass1'),
    };
    const sb = {
        from: () => ({
            select: () => ({
                eq: () => ({
                    maybeSingle: async () => ({ data: { ...userState }, error: null }),
                }),
            }),
            update: (payload) => ({
                eq: async () => {
                    userState.password_hash = payload.password_hash;
                    return { data: null, error: null };
                },
            }),
            insert: () => ({
                select: () => ({ single: async () => ({ data: { id: 'a1' }, error: null }) }),
            }),
        }),
    };

    await assert.rejects(
        () => changePasswordForUser({ userId: 'u-cp', currentPassword: 'FauxPass1', newPassword: 'NouveauPass2' }, { supabaseClient: sb }),
        (err) => err.statusCode === 400 && /incorrect/i.test(err.message)
    );

    await assert.rejects(
        () => changePasswordForUser({ userId: 'u-cp', currentPassword: 'AncienPass1', newPassword: 'AncienPass1' }, { supabaseClient: sb }),
        (err) => err.statusCode === 400 && /différent/i.test(err.message)
    );

    const res = await changePasswordForUser(
        { userId: 'u-cp', currentPassword: 'AncienPass1', newPassword: 'NouveauPass2' },
        { supabaseClient: sb }
    );
    assert.equal(res.ok, true);
    assert.equal(verifyPassword('NouveauPass2', userState.password_hash).valid, true);
});
