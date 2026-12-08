import assert from 'node:assert/strict';
import test from 'node:test';
import { getLostModeFinancialSnapshot } from './lostModeFinancialSnapshot.js';

test('captures unpaid principal, interest, and overdue days as of the event date', () => {
  const contract = {
    paymentSchedule: {
      rows: [
        {
          month: 1,
          dueDate: '2026-12-01',
          principal: 100,
          interest: 20,
          customerPaid: 60,
          payments: [{
            paymentAmount: 60,
            penaltyAmount: 0,
            checkedDate: '2026-12-05',
            status: 'Paid',
          }],
        },
        {
          month: 2,
          dueDate: '2026-12-07',
          principal: 100,
          interest: 10,
          customerPaid: 0,
          payments: [],
        },
      ],
    },
  };

  assert.deepEqual(getLostModeFinancialSnapshot(contract, '08-12-2026'), {
    lateDays: 7,
    principalAmount: 150,
    interestAmount: 20,
  });
});

test('excludes payments checked after the event date and counts prior payoff allocations', () => {
  const contract = {
    paymentSchedule: {
      rows: [
        {
          month: 1,
          dueDate: '2026-11-01',
          principal: 100,
          interest: 20,
          customerPaid: 120,
          payments: [{
            kind: 'payoff',
            status: 'Paid',
            checkedDate: '2026-12-09',
            allocations: [{ month: 1, amount: 120 }],
          }],
        },
        {
          month: 2,
          dueDate: '2026-12-07',
          principal: 100,
          interest: 10,
          customerPaid: 0,
          payments: [],
        },
      ],
    },
  };

  assert.deepEqual(getLostModeFinancialSnapshot(contract, '08-12-2026'), {
    lateDays: 37,
    principalAmount: 200,
    interestAmount: 30,
  });
});

test('does not count fully settled installments as overdue', () => {
  const contract = {
    paymentSchedule: {
      rows: [{
        month: 1,
        dueDate: '2026-12-01',
        principal: 100,
        interest: 20,
        customerPaid: 120,
        paidDate: '2026-12-05',
        payments: [{
          paymentAmount: 120,
          penaltyAmount: 0,
          checkedDate: '2026-12-05',
          status: 'Paid',
        }],
      }],
    },
  };

  assert.deepEqual(getLostModeFinancialSnapshot(contract, '08-12-2026'), {
    lateDays: 0,
    principalAmount: 0,
    interestAmount: 0,
  });
});

test('excludes a payment checked later on the same day as the Lost Mode action', () => {
  const contract = {
    paymentSchedule: {
      rows: [{
        month: 1,
        dueDate: '2026-12-01',
        principal: 100,
        interest: 20,
        customerPaid: 120,
        payments: [{
          paymentAmount: 120,
          penaltyAmount: 0,
          checkedDate: '2026-12-08',
          checkedTime: '11:00 AM',
          status: 'Paid',
        }],
      }],
    },
  };

  assert.deepEqual(getLostModeFinancialSnapshot(contract, '08-12-2026', '10:00 AM'), {
    lateDays: 7,
    principalAmount: 100,
    interestAmount: 20,
  });
  assert.deepEqual(getLostModeFinancialSnapshot(contract, '08-12-2026', '12:00 PM'), {
    lateDays: 0,
    principalAmount: 0,
    interestAmount: 0,
  });
});
