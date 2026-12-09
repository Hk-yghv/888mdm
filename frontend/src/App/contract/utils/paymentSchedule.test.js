import assert from 'node:assert/strict';
import test from 'node:test';
import { getDueDates, getSuggestedFirstDueDate } from './paymentSchedule.js';

test('monthly due dates stay at month-end when the first due date is month-end', () => {
    const firstDueDate = getSuggestedFirstDueDate('2026-01-31');

    assert.equal(firstDueDate, '2026-02-28');
    assert.deepEqual(getDueDates(firstDueDate, 4), [
        '2026-02-28',
        '2026-03-31',
        '2026-04-30',
        '2026-05-31',
    ]);
});

test('monthly due dates preserve a non-month-end day when February is shorter', () => {
    assert.deepEqual(getDueDates('2026-01-30', 3), [
        '2026-01-30',
        '2026-02-28',
        '2026-03-30',
    ]);
});
