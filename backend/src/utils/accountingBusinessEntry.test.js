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

test('auto-sums Business Income breakdown fields and other items', () => {
  assert.deepEqual(normalizeAccountingBusinessEntry({
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
    principal: '100.125',
    interest: '25.5',
    latePenalty: '',
    nonCompliancePenalty: 10,
    systemFee: '5.25',
    otherItems: [
      { name: 'សេវាឯកសារ', amount: '12.50' },
      { name: '', amount: '' },
    ],
  }, { type: 'income' }), {
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
    amount: 153.38,
    principal: 100.13,
    interest: 25.5,
    latePenalty: 0,
    nonCompliancePenalty: 10,
    systemFee: 5.25,
    otherItems: [{ name: 'សេវាឯកសារ', amount: 12.5 }],
  });
});

test('rejects invalid income breakdown amounts or missing other item names', () => {
  const base = {
    itemId: '0123456789abcdef01234567',
    fromDate: '2026-12-01',
    toDate: '2026-12-10',
    currency: 'USD',
  };

  assert.throws(() => normalizeAccountingBusinessEntry({ ...base }, { type: 'income' }), { status: 400 });
  assert.throws(
    () => normalizeAccountingBusinessEntry({ ...base, principal: -1 }, { type: 'income' }),
    { status: 400 },
  );
  assert.throws(
    () => normalizeAccountingBusinessEntry({ ...base, otherItems: [{ name: '', amount: 10 }] }, { type: 'income' }),
    { status: 400 },
  );
  assert.throws(
    () => normalizeAccountingBusinessEntry({ ...base, currency: 'KHR', interest: 100.5 }, { type: 'income' }),
    { status: 400 },
  );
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
