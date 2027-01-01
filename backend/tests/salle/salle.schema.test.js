import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    createSalleSchema,
    updateSalleSchema,
    idParamSchema,
} from '../../src/validators/salleSchema.js';

const salle = {
    numero: 101,
    bloc: 'A',
    localisation: 'Bâtiment A, 1er étage',
};

test('accepte une salle valide', () => {
    assert.equal(createSalleSchema.safeParse(salle).success, true);
});

test('signale toutes les erreurs', () => {
    const res = createSalleSchema.safeParse({
        numero: -1,
        bloc: '',
        localisation: '',
        capacite: 0,
    });
    assert.deepEqual(
        res.error.issues.map((i) => i.path[0]),
        ['numero', 'bloc', 'localisation', 'capacite']
    );
});

test('PATCH : refuse un corps vide, accepte est_active', () => {
    assert.equal(updateSalleSchema.safeParse({}).success, false);
    assert.equal(updateSalleSchema.safeParse({ est_active: false }).success, true);
});

test('refuse un id mal formé', () => {
    assert.equal(idParamSchema.safeParse({ id: 'abc' }).success, false);
});