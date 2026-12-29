import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    listerAgendaPublic,
    verifierAttestationPublique,
} from '../src/modules/public/service.js';

function createFakePublicSupabase({ agenda = [], attestation = null, these = null, soutenance = null, profile = null } = {}) {
    return {
        from(table) {
            return {
                select() {
                    const api = {
                        order: async () => {
                            if (table === 'vue_agenda_public') {
                                return { data: agenda, error: null };
                            }
                            return { data: [], error: null };
                        },
                        eq: () => ({
                            maybeSingle: async () => {
                                if (table === 'attestation') return { data: attestation, error: null };
                                if (table === 'these') return { data: these, error: null };
                                if (table === 'soutenance') return { data: soutenance, error: null };
                                if (table === 'profile') return { data: profile, error: null };
                                return { data: null, error: null };
                            },
                        }),
                    };
                    return api;
                },
            };
        },
    };
}

test('listerAgendaPublic formate salle_label et filtre par recherche q', async () => {
    const sb = createFakePublicSupabase({
        agenda: [
            {
                soutenance_id: 's1',
                these_id: 't1',
                titre: 'Réseaux de capteurs sans fil',
                specialite: 'Informatique',
                laboratoire: 'LIMED',
                doctorant: 'Amira Benali',
                directeur: 'Pr. Karim Haddad',
                date_soutenance: '2026-11-18',
                heure: '09:00',
                num_salle: 219,
                bloc_salle: 'BLOC5',
                salle_localisation: 'Targa Ouzemmour',
                statut: 'PLANIFIEE',
            },
            {
                soutenance_id: 's2',
                these_id: 't2',
                titre: 'Apprentissage profond médical',
                specialite: 'IA',
                laboratoire: 'LAMOS',
                doctorant: 'Yacine Meziane',
                directeur: 'Pr. Nadia Belkacem',
                date_soutenance: '2026-11-24',
                heure: '14:00',
                num_salle: null,
                bloc_salle: null,
                salle_localisation: null,
                statut: 'SOUTENUE',
            },
        ],
    });

    const all = await listerAgendaPublic({}, sb);
    assert.equal(all.total, 2);
    assert.equal(all.soutenances[0].salle_label, 'Salle 219 · Bloc BLOC5 · Targa Ouzemmour');
    assert.equal(all.soutenances[1].salle_label, 'Salle à préciser');

    const filtered = await listerAgendaPublic({ q: 'limed' }, sb);
    assert.equal(filtered.total, 1);
    assert.equal(filtered.soutenances[0].doctorant, 'Amira Benali');
});

test('verifierAttestationPublique renvoie les infos publiques minimales sans données privées', async () => {
    const sb = createFakePublicSupabase({
        attestation: {
            id: 'a1',
            these_id: 't1',
            code_verification: 'VERIF-DOCTORAT-2026-0007',
            numero_attestation: 'ATT-DOCTORAT-2026-0007',
            date_delivrance: '2026-04-15',
            statut: 'VALIDE',
        },
        these: {
            id: 't1',
            titre: 'Systèmes de recommandation',
            specialite: 'Informatique',
            laboratoire: 'LIMED',
            doctorant_id: 'doc-1',
        },
        soutenance: {
            date_soutenance: '2026-04-15',
            mention: 'Très Honorable',
        },
        profile: {
            prenom: 'Sara',
            nom: 'Ouali',
            etablissement: 'Université Abderrahmane Mira',
        },
    });

    const res = await verifierAttestationPublique('VERIF-DOCTORAT-2026-0007', sb);
    assert.equal(res.valide, true);
    assert.equal(res.doctorant, 'Sara Ouali');
    assert.equal(res.mention, 'Très Honorable');
    assert.equal(res.email, undefined);
    assert.equal(res.attestation_pdf_url, undefined);
    assert.equal(res.delivree_par, undefined);
});

test('verifierAttestationPublique renvoie 404 si code inconnu et 400 si vide', async () => {
    const sb = createFakePublicSupabase({ attestation: null });
    await assert.rejects(
        () => verifierAttestationPublique('', sb),
        (err) => err.statusCode === 400
    );
    await assert.rejects(
        () => verifierAttestationPublique('CODE-INCONNU', sb),
        (err) => err.statusCode === 404
    );
});
