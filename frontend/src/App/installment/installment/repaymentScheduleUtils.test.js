import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getAutoWaive,
    getDateDayNumber,
    getOtherChargesTotal,
    getNonComplianceTotal,
    getSystemFeeTotal,
    isNonComplianceCharge,
    hasPaidScheduleMoreCharges,
    getPaidLateDetails,
} from './repaymentScheduleUtils.js';

test('totals extra schedule charges to add them to the repayment amount', () => {
    assert.equal(getOtherChargesTotal({
        otherCharges: [{ amount: 2.25 }, { amount: '3.50' }, { amount: 'invalid' }],
    }), 5.75);
    assert.equal(getOtherChargesTotal({}), 0);
});

test('separates Non-Compliance charges from System Fees while including both in the due total', () => {
    const row = {
        otherCharges: [
            { amount: 5, reason: 'Extra fee' },
            { amount: 12.5, reason: 'Non-Compliance', category: 'nonCompliance' },
            { amount: 2, reason: 'Non-Compliance', category: 'systemFee' },
        ],
    };
    assert.equal(getSystemFeeTotal(row), 5);
    assert.equal(getNonComplianceTotal(row), 14.5);
    assert.equal(getOtherChargesTotal(row), 19.5);
    assert.equal(isNonComplianceCharge({ reason: 'Non-Compliance' }), true);
});

test('detects when all repayment schedule More charges have been paid', () => {
    assert.equal(hasPaidScheduleMoreCharges({
        rows: [
            { otherCharges: [{ amount: 5 }], otherPaid: 5 },
            { otherCharges: [{ amount: 2 }], otherPaid: 2 },
        ],
    }), true);
    assert.equal(hasPaidScheduleMoreCharges({
        rows: [
            { otherCharges: [{ amount: 5 }], otherPaid: 5 },
            { otherCharges: [{ amount: 2 }], otherPaid: 1 },
        ],
    }), false);
    assert.equal(hasPaidScheduleMoreCharges({ rows: [] }), false);
});

test('parses ISO and legacy day-first installment due dates consistently', () => {
    assert.equal(getDateDayNumber('2026-12-01'), getDateDayNumber('01-12-2026'));
    assert.equal(getDateDayNumber('2026-12-01T00:00:00.000Z'), getDateDayNumber('01/12/2026'));
    assert.equal(getDateDayNumber('31-02-2026'), null);
});

test('keeps late days and penalty visible for an installment paid after its due date', () => {
    assert.deepEqual(getPaidLateDetails({
        dueDate: '30-09-2026',
        paidDate: '2026-10-08',
        payments: [{
            status: 'Paid',
            date: '2026-10-08',
            penaltyDays: 8,
            penaltyAmount: 8,
        }],
    }, 1), { lateDays: 8, penaltyDays: 8, penalty: 8 });
});

test('does not carry a stale penalty onto an installment paid on time', () => {
    assert.deepEqual(getPaidLateDetails({
        dueDate: '2026-10-17',
        paidDate: '2026-10-17',
        penaltyDays: 2,
        penalty: 2,
        payments: [{
            status: 'Paid',
            date: '2026-10-17',
            penaltyDays: 0,
            penaltyAmount: 0,
        }],
    }, 1), { lateDays: 0, penaltyDays: 0, penalty: 0 });
});

test('auto-waives one daily penalty when the payment is checked the next day', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-02',
    }, 1, '2026-12-01'), { days: 1, amount: 1 });
});

test('calculates multiple waived days using the configured daily penalty', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-04',
    }, 1.5, '2026-12-01'), { days: 3, amount: 4.5 });
});

test('does not waive days before the due date for an early payment', () => {
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-20',
    }, 1, '2026-12-20'), { days: 0, amount: 0 });
    assert.deepEqual(getAutoWaive({
        status: 'Paid',
        date: '2026-12-01',
        checkedDate: '2026-12-21',
    }, 1, '2026-12-20'), { days: 1, amount: 1 });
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
