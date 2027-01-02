/** Faux client Supabase en mémoire, limité aux requêtes utilisées par les modules. */
export function createMemorySupabase(seed = {}, files = {}, rpcs = {}) {
    const state = structuredClone(seed);
    let compteur = 0;
    const horloge = () => new Date(Date.UTC(2026, 0, 1) + compteur * 1000).toISOString();

    function requete(table, action, payload) {
        const filtres = [];
        const tris = [];
        let limite = Infinity;

        const executer = () => {
            state[table] ||= [];
            const garde = (r) => filtres.every((f) => f(r));
            let lignes;
            if (action === 'insert') {
                lignes = [payload].flat().map((ligne) => {
                    compteur += 1;
                    return { id: `${table}-${compteur}`, created_at: horloge(), ...ligne };
                });
                state[table].push(...lignes);
            } else {
                lignes = state[table].filter(garde);
                if (action === 'update') lignes.forEach((r) => Object.assign(r, payload));
                if (action === 'delete') state[table] = state[table].filter((r) => !garde(r));
            }
            lignes = [...lignes].sort((a, b) => {
                for (const [col, asc] of tris) {
                    const ordre = String(a[col] ?? '').localeCompare(String(b[col] ?? ''));
                    if (ordre) return asc ? ordre : -ordre;
                }
                return 0;
            });
            return structuredClone(lignes.slice(0, limite));
        };

        const api = {
            select: () => api,
            eq: (col, val) => (filtres.push((r) => r[col] === val), api),
            neq: (col, val) => (filtres.push((r) => r[col] !== val), api),
            in: (col, vals) => (filtres.push((r) => vals.includes(r[col])), api),
            order: (col, { ascending = true } = {}) => (tris.push([col, ascending]), api),
            limit: (n) => ((limite = n), api),
            maybeSingle: async () => ({ data: executer()[0] ?? null, error: null }),
            single: async () => ({ data: executer()[0] ?? null, error: null }),
            then: (ok, ko) =>
                Promise.resolve({ data: executer(), error: null }).then(ok, ko),
        };
        return api;
    }

    return {
        state,
        from: (table) => ({
            select: () => requete(table, 'select'),
            insert: (payload) => requete(table, 'insert', payload),
            update: (payload) => requete(table, 'update', payload),
            delete: () => requete(table, 'delete'),
        }),
        rpc: async (nom, args) => ({ data: rpcs[nom]?.(args, state) ?? false, error: null }),
        storage: {
            from: (bucket) => ({
                upload: async (path, contenu) => {
                    files[`${bucket}/${path}`] = contenu;
                    return { data: { path }, error: null };
                },
                createSignedUrl: async (path) =>
                    files[`${bucket}/${path}`]
                        ? {
                            data: { signedUrl: `https://fichiers.test/${bucket}/${path}` },
                            error: null,
                        }
                        : { data: null, error: { message: 'Object not found' } },
                download: async (path) => {
                    const contenu = files[`${bucket}/${path}`];
                    return contenu
                        ? { data: new Blob([contenu]), error: null }
                        : { data: null, error: { message: 'Object not found' } };
                },
            }),
        },
    };
}
