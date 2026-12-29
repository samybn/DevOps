import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerPdfTexte } from '../src/utils/pdf.js';
import { TABLES, BUCKETS } from '../src/config/schema.js';

test('PDF de convocation produit un document PDF structuré', () => {
  const pdf = creerPdfTexte('CONVOCATION', ['Nom: Test', 'Date: 2026-12-27']);
  assert.ok(pdf.toString('ascii').startsWith('%PDF-1.4'));
  assert.ok(pdf.toString().includes('%%EOF'));
});

test('les modules utilisent les tables et buckets existants de la BDD', () => {
  assert.equal(TABLES.JURY_MEMBER, 'jury_member');
  assert.equal(TABLES.CONVOCATION, 'convocation');
  assert.equal(TABLES.SYSTEM_JOBS_LOG, 'system_jobs_log');
  assert.equal(BUCKETS.DOCUMENTS_OFFICIELS, 'documents-officiels');
});