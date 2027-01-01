import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSoutenanceSchema, updateSoutenanceSchema, idParamSchema } from '../../src/validators/soutenanceSchema.js';

const soutenance = {
    these_id: '33333333-3333-3333-3333-333333333301',
    date_soutenance: '2027-03-15',
    heure_debut: '09:00',
};

test('accepte une soutenance valide', () => {
    assert.equal(createSoutenanceSchema.safeParse(soutenance).success, true)
});

test('signale toutes les erreurs', () => {
    const res = createSoutenanceSchema.safeParse({ date_soutenance: '2027-02-30', duree_minutes: 30 })
    assert.deepEqual(res.error.issues.map((i) => i.path[0]), ['these_id', 'date_soutenance', 'duree_minutes'])
});

test('PATCH : refuse un corps vide, accepte salle_id à null', () => {
    assert.equal(updateSoutenanceSchema.safeParse({}).success, false)
    assert.equal(updateSoutenanceSchema.safeParse({ salle_id: null }).success, true)
});

test('refuse un id mal formé', () => {
    assert.equal(idParamSchema.safeParse({ id: 'abc' }).success, false)
});