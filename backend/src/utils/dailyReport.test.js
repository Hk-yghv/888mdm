import test from 'node:test';
import assert from 'node:assert/strict';
import { isValidDailyReportDate, parseDailyReportPayload } from './dailyReport.js';

test('validates ISO report dates and rejects impossible dates', () => {
  assert.equal(isValidDailyReportDate('2026-12-10'), true);
  assert.equal(isValidDailyReportDate('2026-02-30'), false);
  assert.equal(isValidDailyReportDate('10-12-2026'), false);
});

test('normalizes manual stock and redeem report values', () => {
  assert.deepEqual(parseDailyReportPayload({
    type: 'stock',
    date: '2026-12-10',
    renewalCustomerCount: '2',
    renewalAmount: '120.456',
    newCustomerCount: '4',
    newAmount: '1350',
  }), {
    type: 'stock',
    date: '2026-12-10',
    renewalCustomerCount: 2,
    renewalAmount: 120.46,
    newCustomerCount: 4,
    newAmount: 1350,
  });

  assert.deepEqual(parseDailyReportPayload({
    type: 'redeem',
    date: '2026-12-10',
    payoffCustomerCount: 1,
    payoffPrincipalAmount: 200,
    principalPaymentCustomerCount: 3,
    principalPaymentAmount: 500,
  }), {
    type: 'redeem',
    date: '2026-12-10',
    payoffCustomerCount: 1,
    payoffPrincipalAmount: 200,
    principalPaymentCustomerCount: 3,
    principalPaymentAmount: 500,
  });

  assert.deepEqual(parseDailyReportPayload({
    type: 'lostUnlost',
    date: '2026-12-10',
    lostCustomerCount: 2,
    lostAmount: '120.456',
    unlostCustomerCount: 1,
    unlostAmount: 50,
  }), {
    type: 'lostUnlost',
    date: '2026-12-10',
    lostCustomerCount: 2,
    lostAmount: 120.46,
    unlostCustomerCount: 1,
    unlostAmount: 50,
  });
});

test('rejects invalid report types, counts, and amounts', () => {
  assert.throws(() => parseDailyReportPayload({ type: 'other', date: '2026-12-10' }), { status: 400 });
  assert.throws(() => parseDailyReportPayload({
    type: 'stock', date: '2026-12-10', renewalCustomerCount: 1.5, renewalAmount: 0, newCustomerCount: 0, newAmount: 0,
  }), { status: 400 });
  assert.throws(() => parseDailyReportPayload({
    type: 'redeem', date: '2026-12-10', payoffCustomerCount: 0, payoffPrincipalAmount: -1,
    principalPaymentCustomerCount: 0, principalPaymentAmount: 0,
  }), { status: 400 });
  assert.throws(() => parseDailyReportPayload({
    type: 'lostUnlost', date: '2026-12-10', lostCustomerCount: 0, lostAmount: -1,
    unlostCustomerCount: 0, unlostAmount: 0,
  }), { status: 400 });
});
