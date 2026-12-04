import assert from 'node:assert/strict';
import test from 'node:test';
import { prepareActivatedScheduleEdit } from './activatedScheduleEdit.js';

const isValidScheduleDate = (value) => /^\d{4}-\d{2}-\d{2}$/.test(value);
const getPenaltyDays = (row) => row.dueDate < '2026-01-01' ? 1 : 0;

const createSchedule = () => ({
  amount: 200,
  rows: [
    { month: 1, dueDate: '2026-01-10', principal: 100, interest: 10, customerPaid: 110, payments: [{ status: 'Paid' }] },
    { month: 2, dueDate: '2026-02-10', principal: 100, interest: 10, customerPaid: 0, payments: [] },
  ],
});

test('allows changing unpaid periods while preserving paid rows and totals', () => {
  const result = prepareActivatedScheduleEdit({
    schedule: createSchedule(),
    requestedRows: [
      { month: 1, dueDate: '2026-01-10', principal: 100, interest: 10 },
      { month: 2, dueDate: '2026-03-10', principal: 100, interest: 15 },
    ],
    dailyPenaltyAmount: 1,
    getPenaltyDays,
    isValidScheduleDate,
  });

  assert.equal(result.rows[0].dueDate, '2026-01-10');
  assert.equal(result.rows[1].dueDate, '2026-03-10');
  assert.equal(result.rows[0].payments[0].status, 'Paid');
  assert.equal(result.totalPrincipal, 200);
  assert.equal(result.totalInterest, 25);
  assert.equal(result.totalPayment, 225);
});

test('rejects attempts to edit a period with payment history', () => {
  assert.throws(() => prepareActivatedScheduleEdit({
    schedule: createSchedule(),
    requestedRows: [
      { month: 1, dueDate: '2026-01-11', principal: 100, interest: 10 },
      { month: 2, dueDate: '2026-02-10', principal: 100, interest: 10 },
    ],
    dailyPenaltyAmount: 1,
    getPenaltyDays,
    isValidScheduleDate,
  }), { status: 409, message: 'Period 1 has payment history and cannot be changed' });
});

test('requires principal amounts to preserve the original loan balance', () => {
  assert.throws(() => prepareActivatedScheduleEdit({
    schedule: createSchedule(),
    requestedRows: [
      { month: 1, dueDate: '2026-01-10', principal: 100, interest: 10 },
      { month: 2, dueDate: '2026-02-10', principal: 99, interest: 10 },
    ],
    dailyPenaltyAmount: 1,
    getPenaltyDays,
    isValidScheduleDate,
  }), { status: 400, message: 'Principal installments must add up to the existing loan amount' });
});

test('allows editing a rejected payment period without removing its history', () => {
  const schedule = createSchedule();
  schedule.rows[1].payments = [{ status: 'Rejected', rejectionComment: 'Incorrect receipt' }];
  const result = prepareActivatedScheduleEdit({
    schedule,
    requestedRows: [
      { month: 1, dueDate: '2026-01-10', principal: 100, interest: 10 },
      { month: 2, dueDate: '2026-03-10', principal: 100, interest: 10 },
    ],
    dailyPenaltyAmount: 1,
    getPenaltyDays,
    isValidScheduleDate,
  });

  assert.equal(result.rows[1].dueDate, '2026-03-10');
  assert.deepEqual(result.rows[1].payments, [{ status: 'Rejected', rejectionComment: 'Incorrect receipt' }]);
});
