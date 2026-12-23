import assert from 'node:assert/strict';
import test from 'node:test';
import { attachAccountingItemTotals, normalizeAccountingItem } from './accountingItem.js';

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

test('attaches expense and income currency totals per Accounting Item', () => {
  const items = [
    { _id: 'item-1', nameEn: 'Service', nameKh: 'សេវា' },
    { _id: 'item-2', nameEn: 'Rent', nameKh: 'ជួល' },
  ];
  const groupedTotals = [
    { _id: { itemId: 'item-1', type: 'expense', currency: 'USD' }, total: 45.125 },
    { _id: { itemId: 'item-1', type: 'income', currency: 'USD' }, total: 120.5 },
    { _id: { itemId: 'item-1', type: 'income', currency: 'KHR' }, total: 250000 },
  ];

  const enriched = attachAccountingItemTotals(items, groupedTotals);
  assert.deepEqual(enriched[0].expenseTotals, { USD: 45.13, KHR: 0 });
  assert.deepEqual(enriched[0].incomeTotals, { USD: 120.5, KHR: 250000 });
  assert.deepEqual(enriched[1].expenseTotals, { USD: 0, KHR: 0 });
  assert.deepEqual(enriched[1].incomeTotals, { USD: 0, KHR: 0 });
});
