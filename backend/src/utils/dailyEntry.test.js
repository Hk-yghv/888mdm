import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dailyEntrySourceMatchesDate,
  getDailyEntrySourceDate,
  getDailyEntryScheduleTotals,
  groupDailyEntryPaymentRows,
} from './dailyEntry.js';

test('matches Daily Entry sources by selected ISO date across stored date formats', () => {
  assert.equal(getDailyEntrySourceDate('2026-12-08'), '2026-12-08');
  assert.equal(getDailyEntrySourceDate('08-12-2026'), '2026-12-08');
  assert.equal(getDailyEntrySourceDate(new Date('2026-12-07T17:30:00.000Z')), '2026-12-08');
  assert.equal(dailyEntrySourceMatchesDate('2026-12-07', new Date('2026-12-07T17:30:00.000Z'), '2026-12-07'), true);
  assert.equal(dailyEntrySourceMatchesDate('', new Date('2026-12-07T17:30:00.000Z'), '2026-12-08'), true);
  assert.equal(getDailyEntrySourceDate('31-02-2026'), '');
});

test('calculates schedule totals for redeemed contract entries', () => {
  assert.deepEqual(getDailyEntryScheduleTotals([
    { principal: 100.005, interest: 10, penalty: 2 },
    { principal: 50, interest: 5, penalty: 0 },
  ]), {
    principal: 150.01,
    interest: 15,
    latePenalty: 2,
    total: 167.01,
  });
});

test('groups paid installments by contract while keeping each installment payment', () => {
  const sources = groupDailyEntryPaymentRows([
    {
      contractId: 'contract-1',
      contractNumber: 'BR-001',
      customerId: 'ID-1',
      nameEn: 'SOK DARA',
      installment: 2,
      principal: 20,
      interest: 2,
      latePenalty: 1,
      total: 23,
      payment: { orReceipt: 'OR-2' },
    },
    {
      contractId: 'contract-1',
      contractNumber: 'BR-001',
      customerId: 'ID-1',
      nameEn: 'SOK DARA',
      installment: 1,
      principal: 20,
      interest: 2,
      latePenalty: 0,
      total: 22,
      payment: { orReceipt: 'OR-1' },
    },
  ]);

  assert.equal(sources.length, 1);
  assert.equal(sources[0].customer.nameEn, 'SOK DARA');
  assert.deepEqual(sources[0].payments.map(({ payment }) => payment.orReceipt), ['OR-2', 'OR-1']);
});
