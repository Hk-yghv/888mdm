import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getPaymentCheckMinimumDate,
    getPaymentCheckMinimumTime,
    isPaymentDateInRange,
    validatePaymentCheckDateTime,
} from './paymentCheckDateRules.js';

test('check date and time cannot be earlier than the paid date and time', () => {
    const payment = { date: '2026-12-04', time: '02:20 PM' };

    assert.equal(getPaymentCheckMinimumDate(payment), '04-12-2026');
    assert.equal(getPaymentCheckMinimumTime(payment, '04-12-2026'), '02:20 PM');
    assert.match(validatePaymentCheckDateTime({
        payment,
        checkedDate: '04-12-2026',
        checkedTime: '02:19 PM',
    }), /មិនអាចមុនថ្ងៃ និងម៉ោង Paid បានទេ/);
    assert.match(validatePaymentCheckDateTime({
        payment,
        checkedDate: '03-12-2026',
        checkedTime: '03:00 PM',
    }), /មិនអាចមុនថ្ងៃ និងម៉ោង Paid បានទេ/);
    assert.equal(validatePaymentCheckDateTime({
        payment,
        checkedDate: '04-12-2026',
        checkedTime: '02:20 PM',
    }), '');
});

test('checking on a later day can use an earlier time of day', () => {
    const payment = { date: '2026-12-04', time: '02:20 PM' };

    assert.equal(getPaymentCheckMinimumTime(payment, '05-12-2026'), '');
    assert.equal(validatePaymentCheckDateTime({
        payment,
        checkedDate: '05-12-2026',
        checkedTime: '09:00 AM',
    }), '');
});

test('paid-date range includes both boundaries and excludes outside dates', () => {
    const fromDate = '01-12-2026';
    const toDate = '31-12-2026';

    assert.equal(isPaymentDateInRange({ date: '2026-12-01', time: '09:00 AM' }, fromDate, toDate), true);
    assert.equal(isPaymentDateInRange({ date: '2026-12-31', time: '09:00 AM' }, fromDate, toDate), true);
    assert.equal(isPaymentDateInRange({ date: '2026-11-30', time: '11:59 PM' }, fromDate, toDate), false);
    assert.equal(isPaymentDateInRange({ date: '2027-01-01', time: '12:00 AM' }, fromDate, toDate), false);
});
