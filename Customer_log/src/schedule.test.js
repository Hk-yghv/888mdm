import test from 'node:test';
import assert from 'node:assert/strict';
import { getScheduleAmounts } from './schedule.js';

test('calculates current late penalty, waiver, and remaining installment balance', () => {
  assert.deepEqual(getScheduleAmounts({
    dueDate: '2026-12-01',
    principal: 100,
    interest: 10,
    customerPaid: 50,
    penaltyWaivedDays: 2,
  }, 1.5, '2026-12-06'), {
    principal: 100,
    interest: 10,
    customerPaid: 50,
    totalPaid: 50,
    penaltyPaid: 0,
    lateDays: 5,
    penaltyDays: 3,
    penalty: 4.5,
    waivedDays: 2,
    waivedAmount: 3,
    totalDue: 114.5,
    remainingDue: 64.5,
    hasPendingPayment: false,
  });
});

test('reports the paid amount and zero remaining after a full payment', () => {
  assert.deepEqual(getScheduleAmounts({
    dueDate: '2026-12-01',
    principal: 100,
    interest: 10,
    customerPaid: 110,
    paidDate: '2026-12-01',
    payments: [{
      status: 'Paid',
      date: '2026-12-01',
      penaltyDays: 0,
      penaltyAmount: 0,
    }],
  }, 1, '2026-12-06'), {
    principal: 100,
    interest: 10,
    customerPaid: 110,
    totalPaid: 110,
    penaltyPaid: 0,
    lateDays: 0,
    penaltyDays: 0,
    penalty: 0,
    waivedDays: 0,
    waivedAmount: 0,
    totalDue: 110,
    remainingDue: 0,
    hasPendingPayment: false,
  });
});

test('subtracts separately recorded penalty payments from the installment balance', () => {
  const amounts = getScheduleAmounts({
    dueDate: '2026-12-01',
    principal: 100,
    interest: 10,
    customerPaid: 110,
    penaltyDays: 2,
    penalty: 4,
    payments: [{
      status: 'Paid',
      type: 'penalty',
      amount: 2,
    }],
  }, 2, '2026-12-06');

  assert.equal(amounts.totalPaid, 112);
  assert.equal(amounts.penaltyPaid, 2);
  assert.equal(amounts.remainingDue, 2);
});
