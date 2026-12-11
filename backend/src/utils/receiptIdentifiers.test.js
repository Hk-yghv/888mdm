import test from 'node:test';
import assert from 'node:assert/strict';
import { getReceiptYearSuffix } from './receiptIdentifiers.js';

test('uses the year from ISO or day-first Payment Date values', () => {
  assert.equal(getReceiptYearSuffix('2026-12-11'), '26');
  assert.equal(getReceiptYearSuffix('11-12-2026'), '26');
  assert.equal(getReceiptYearSuffix('2025-01-03'), '25');
  assert.equal(getReceiptYearSuffix('03/01/2025'), '25');
});

test('rejects missing and invalid Payment Dates for receipt numbering', () => {
  for (const value of ['', '2026-02-30', '31-13-2026', undefined]) {
    assert.throws(() => getReceiptYearSuffix(value), {
      message: 'A valid Payment Date is required to generate a receipt number',
      status: 400,
    });
  }
});
