import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    REGLES_JURY_DEFAUT,
    evaluerCompositionJury,
    getRegleJuryActive,
    validerParametresRegle,
} from '../src/services/reglesJury.js';

const membre = (id, qualite, extra = {}) => ({
    membre_id: id,
    nom_complet: id,
    qualite,
    grade: 'Professeur',
    hdr: true,
    est_externe: false,
    ...extra,
});

const jury = () => [
    membre('dir', 'DIRECTEUR'),
    membre('pres', 'PRESIDENT'),
    membre('r1', 'RAPPORTEUR', { est_externe: true }),
    membre('r2', 'RAPPORTEUR', { est_externe: true }),
];

const fauxClient = (reponse) => {
    const chaine = {
        select: () => chaine,
        eq: () => chaine,
        order: () => chaine,
        limit: () => chaine,
        maybeSingle: async () => reponse,
    };
    return { from: () => chaine };
};

test('un jury minimal conforme est accepté', () => {
    assert.deepEqual(evaluerCompositionJury(jury()).erreurs, []);
});

test('le moteur applique les paramètres de la version fournie', () => {
    const res = evaluerCompositionJury(jury(), {
        ...REGLES_JURY_DEFAUT,
        version: 'v9',
        min_membres: 5,
        part_min_externe: 60,
    });
    assert.equal(res.regleVersion, 'v9');
    assert.equal(res.regles.effectif.ok, false);
    assert.equal(res.regles.externes.ok, false);
});

test('deux membres externes sans e-mail et de même nom sont des doublons', () => {
    const externe = {
        nom_complet: 'Pr.  Ali Kaci',
        qualite: 'EXAMINATEUR',
        grade: 'Professeur',
        est_externe: true,
    };
    const res = evaluerCompositionJury([
        ...jury(),
        externe,
        { ...externe, nom_complet: 'pr. ali kaci' },
    ]);
    assert.equal(res.regles.sansDoublon.ok, false);
});

test('le co-directeur ne peut pas être rapporteur', () => {
    const res = evaluerCompositionJury(jury(), REGLES_JURY_DEFAUT, {
        coDirecteurId: 'r1',
    });
    assert.equal(res.regles.directeurExclu.rapporteurEstDirecteur, true);
});

test('validerParametresRegle accepte les valeurs par défaut', () => {
    assert.deepEqual(validerParametresRegle(REGLES_JURY_DEFAUT), []);
});

test('validerParametresRegle refuse les valeurs incohérentes', () => {
    const invalides = [
        { min_membres: 9, max_membres: 8 },
        { part_min_externe: 120 },
        { nb_rapporteurs: 0 },
        { max_membres: 2, min_membres: 1 },
        { hdr_obligatoire_rapporteurs: 'oui' },
        { delai_rapports_jours: 1.5 },
    ];
    for (const changement of invalides) {
        const erreurs = validerParametresRegle({ ...REGLES_JURY_DEFAUT, ...changement });
        assert.ok(erreurs.length > 0, JSON.stringify(changement));
    }
});

test('getRegleJuryActive retombe sur les valeurs par défaut et signale les erreurs', async () => {
    const defaut = await getRegleJuryActive(fauxClient({ data: null, error: null }));
    assert.equal(defaut.version, 'DEFAUT');
    await assert.rejects(() =>
        getRegleJuryActive(fauxClient({ data: null, error: { message: 'panne' } }))
    );
});
