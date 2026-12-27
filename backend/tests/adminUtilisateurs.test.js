import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requestAccount, loginUser } from '../src/modules/auth/service.js';
import {
    listerUtilisateurs,
    creerUtilisateurParAdmin,
    approuverDemandeCompte,
    refuserDemandeCompte,
    modifierUtilisateurParAdmin,
    definirMotDePasseParAdmin,
} from '../src/modules/admin/utilisateurs/service.js';
import { verifyPassword } from '../src/utils/password.js';

const TEST_SECRET = 'test_jwt_secret_admin_utilisateurs_1234567890';

function createMemorySupabase({ users = [], profiles = [] } = {}) {
    const state = {
        users: [...users],
        profiles: [...profiles],
        notifications: [],
        audits: [],
    };

    return {
        state,
        from(table) {
            const getStore = () => {
                if (table === 'users') return state.users;
                if (table === 'profile') return state.profiles;
                if (table === 'notification') return state.notifications;
                if (table === 'audit_logs') return state.audits;
                return [];
            };

            const buildQuery = (rows) => {
                const filters = [];
                const api = {
                    eq(col, val) {
                        filters.push((r) => r[col] === val);
                        return api;
                    },
                    order() {
                        return api;
                    },
                    then(resolve) {
                        const filtered = rows.filter((r) => filters.every((f) => f(r)));
                        return resolve({ data: filtered.map((r) => ({ ...r })), error: null });
                    },
                    async maybeSingle() {
                        const filtered = rows.filter((r) => filters.every((f) => f(r)));
                        return { data: filtered[0] ? { ...filtered[0] } : null, error: null };
                    },
                    async single() {
                        const filtered = rows.filter((r) => filters.every((f) => f(r)));
                        return { data: filtered[0] ? { ...filtered[0] } : null, error: null };
                    },
                };
                return api;
            };

            return {
                select() {
                    return buildQuery(getStore());
                },
                insert(payload) {
                    const arr = Array.isArray(payload) ? payload : [payload];
                    const inserted = arr.map((item, idx) => ({
                        id: item.id || `${table}-${getStore().length + idx + 1}`,
                        created_at: new Date().toISOString(),
                        ...item,
                    }));
                    getStore().push(...inserted);
                    return {
                        select: () => ({
                            single: async () => ({ data: { ...inserted[0] }, error: null }),
                            then: (resolve) => resolve({ data: inserted, error: null }),
                        }),
                    };
                },
                update(payload) {
                    const filters = [];
                    const apply = () => {
                        const matched = getStore().filter((r) => filters.every((f) => f(r)));
                        for (const r of matched) Object.assign(r, payload);
                        return matched;
                    };
                    const api = {
                        eq(col, val) {
                            filters.push((r) => r[col] === val);
                            return api;
                        },
                        select: () => ({
                            single: async () => ({ data: apply()[0] || null, error: null }),
                            maybeSingle: async () => ({ data: apply()[0] || null, error: null }),
                        }),
                        then(resolve) {
                            apply();
                            return resolve({ data: null, error: null });
                        },
                    };
                    return api;
                },
                delete() {
                    const filters = [];
                    const api = {
                        eq(col, val) {
                            filters.push((r) => r[col] === val);
                            return api;
                        },
                        then(resolve) {
                            const store = getStore();
                            const remaining = store.filter((r) => !filters.every((f) => f(r)));
                            store.length = 0;
                            store.push(...remaining);
                            return resolve({ data: null, error: null });
                        },
                    };
                    return api;
                },
            };
        },
    };
}

const baseAdmin = () => ({
    users: [{ id: 'admin-1', email: 'admin@univ.dz', password_hash: 'h' }],
    profiles: [
        {
            id: 'admin-1',
            email: 'admin@univ.dz',
            nom: 'Admin',
            prenom: 'Super',
            role: 'admin',
            actif: true,
            etablissement: 'Univ',
            departement: 'Info',
            matricule: 'ADM-1',
            date_naissance: '1990-01-01',
            preferences: {},
        },
    ],
});

test('requestAccount interdit le rôle admin et notifie les admins sur demande valide', async () => {
    const sb = createMemorySupabase(baseAdmin());

    await assert.rejects(
        () =>
            requestAccount(
                {
                    email: 'hack@univ.dz',
                    nom: 'Hack',
                    prenom: 'Test',
                    role: 'admin',
                    etablissement: 'Univ',
                    departement: 'Info',
                    matricule: 'M1',
                    date_naissance: '2000-01-01',
                },
                null,
                { supabaseClient: sb }
            ),
        (err) => err.statusCode === 403
    );

    const res = await requestAccount(
        {
            email: 'nouveau.doc@gmail.com',
            nom: 'Benali',
            prenom: 'Karim',
            role: 'doctorant',
            etablissement: 'Univ Bejaia',
            departement: 'Informatique',
            matricule: '2026-DOC-99',
            date_naissance: '1999-05-12',
            motif: 'Doctorant 1re année',
        },
        null,
        { supabaseClient: sb }
    );
    assert.equal(res.ok, true);
    assert.equal(sb.state.profiles.find((p) => p.email === 'nouveau.doc@gmail.com').actif, false);
    assert.equal(sb.state.notifications.length, 1);
    assert.equal(sb.state.notifications[0].user_id, 'admin-1');

    // Tentative de login pendant que la demande est en attente -> 403 explicite
    await assert.rejects(
        () =>
            loginUser(
                { email: 'nouveau.doc@gmail.com', password: 'AnyPassword1' },
                { supabaseClient: sb, jwtSecret: TEST_SECRET }
            ),
        (err) => err.statusCode === 403 && /en attente de validation/i.test(err.message)
    );
});

test('admin approuve une demande avec mot de passe initial puis l’utilisateur peut se connecter', async () => {
    const sb = createMemorySupabase(baseAdmin());
    const req = await requestAccount(
        {
            email: 'ines@gmail.com',
            nom: 'Boudiaf',
            prenom: 'Ines',
            role: 'doctorant',
            etablissement: 'Univ',
            departement: 'Info',
            matricule: 'DOC-2',
            date_naissance: '1998-03-04',
        },
        null,
        { supabaseClient: sb }
    );

    const app = await approuverDemandeCompte(
        req.demande.id,
        { modeAcces: 'password', password: 'Password2026' },
        'admin-1',
        null,
        { supabaseClient: sb, emailOptions: { provider: 'mock' } }
    );
    assert.equal(app.ok, true);
    assert.equal(app.utilisateur.statutCompte, 'actif');
    assert.equal(app.utilisateur.password_hash, undefined); // jamais exposé

    const login = await loginUser(
        { email: 'ines@gmail.com', password: 'Password2026' },
        { supabaseClient: sb, jwtSecret: TEST_SECRET }
    );
    assert.equal(login.redirectTo, '/doctorant');
});

test('admin crée un compte en mode activation 48h et liste sans exposer password_hash', async () => {
    const sb = createMemorySupabase(baseAdmin());
    const created = await creerUtilisateurParAdmin(
        {
            email: 'prof@univ.dz',
            nom: 'Haddad',
            prenom: 'Omar',
            role: 'directeur',
            grade: 'Professeur',
            hdr: true,
            etablissement: 'Univ',
            departement: 'Info',
            matricule: 'PROF-1',
            date_naissance: '1975-06-10',
            modeAcces: 'activation',
        },
        'admin-1',
        null,
        { supabaseClient: sb, emailOptions: { secret: TEST_SECRET, provider: 'mock' } }
    );
    assert.equal(created.ok, true);
    assert.equal(created.activation.expiresIn, '48h');
    assert.ok(created.activation.activationUrl);

    const list = await listerUtilisateurs({ statut: 'non_active' }, sb);
    assert.equal(list.utilisateurs.length, 1);
    assert.equal(list.utilisateurs[0].password_hash, undefined);
    assert.equal(list.utilisateurs[0].hdr, true);
});

test('admin refuse uniquement les demandes en attente et ne peut pas se désactiver', async () => {
    const sb = createMemorySupabase(baseAdmin());
    const req = await requestAccount(
        {
            email: 'tmp@gmail.com',
            nom: 'Tmp',
            prenom: 'User',
            role: 'jury',
            etablissement: 'Univ',
            departement: 'Info',
            matricule: 'J-1',
            date_naissance: '1980-01-01',
        },
        null,
        { supabaseClient: sb }
    );

    // Impossible de refuser un compte admin actif
    await assert.rejects(
        () => refuserDemandeCompte('admin-1', {}, 'admin-1', null, { supabaseClient: sb, emailOptions: { provider: 'mock' } }),
        (err) => err.statusCode === 400
    );

    // Refus de la demande en attente -> supprimée
    const del = await refuserDemandeCompte(
        req.demande.id,
        { motif: 'Matricule invalide' },
        'admin-1',
        null,
        { supabaseClient: sb, emailOptions: { provider: 'mock' } }
    );
    assert.equal(del.ok, true);
    assert.equal(sb.state.users.some((u) => u.email === 'tmp@gmail.com'), false);

    // Auto-désactivation admin interdite
    await assert.rejects(
        () => modifierUtilisateurParAdmin('admin-1', { actif: false }, 'admin-1', null, { supabaseClient: sb }),
        (err) => err.statusCode === 400
    );

    // Définition mot de passe admin
    const sp = await definirMotDePasseParAdmin('admin-1', 'NewAdmin2026', 'admin-1', null, { supabaseClient: sb });
    assert.equal(sp.ok, true);
    assert.equal(verifyPassword('NewAdmin2026', sb.state.users[0].password_hash).valid, true);
});
