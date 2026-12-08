import test from 'node:test';
import assert from 'node:assert/strict';
import { getAutoWaive } from './repaymentScheduleUtils.js';

test('auto-waives one daily penalty when the payment is checked the next day', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-02',
    }, 1), { days: 1, amount: 1 });
});

test('calculates multiple waived days using the configured daily penalty', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-04',
    }, 1.5), { days: 3, amount: 4.5 });
});

test('does not show an automatic waiver for same-day or unchecked payments', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-01',
    }, 1), { days: 0, amount: 0 });
    assert.equal(getAutoWaive({
        status: 'Pending Paid',
        date: '2026-12-01',
    }, 1), null);
});
