import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeAccountingBusinessEntry } from './accountingBusinessEntry.js';

test('normalizes Business Expense and Income period values', () => {
  assert.deepEqual(normalizeAccountingBusinessEntry({
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
    amount: '45.678',
  }), {
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
    amount: 45.68,
  });
});

test('rejects invalid date ranges, currencies, and non-integer Riel amounts', () => {
  const valid = {
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
    amount: 10,
  };
  for (const patch of [
    { fromDate: '2026-02-30' },
    { toDate: '2026-11-30' },
    { currency: 'EUR' },
    { itemId: '' },
  ]) {
    assert.throws(() => normalizeAccountingBusinessEntry({ ...valid, ...patch }), { status: 400 });
  }
  assert.throws(() => normalizeAccountingBusinessEntry({ ...valid, currency: 'KHR', amount: 10.5 }), { status: 400 });
});
