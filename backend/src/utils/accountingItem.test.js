import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAccountingItem } from './accountingItem.js';

test('normalizes bilingual Accounting Item names', () => {
  assert.deepEqual(normalizeAccountingItem({ nameEn: '  Rent  ', nameKh: '  ជួល  ' }), {
    nameEn: 'Rent',
    nameKh: 'ជួល',
  });
});

test('rejects missing and oversized Accounting Item names', () => {
  assert.throws(() => normalizeAccountingItem({ nameEn: '', nameKh: 'ជួល' }), { status: 400 });
  assert.throws(() => normalizeAccountingItem({ nameEn: 'Rent', nameKh: 'x'.repeat(121) }), { status: 400 });
});
