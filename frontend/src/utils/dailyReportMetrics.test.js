import test from 'node:test';
import assert from 'node:assert/strict';
import { getDailyReportCombinedAmount, sumDailyReportEntries } from './dailyReportMetrics.js';

test('sums filtered daily stock values and calculates Grand Total as new plus renewal', () => {
    const groups = [
        { countKey: 'renewalCustomerCount', amountKey: 'renewalAmount' },
        { countKey: 'newCustomerCount', amountKey: 'newAmount' },
    ];
    const totals = sumDailyReportEntries([
        { renewalCustomerCount: 1, renewalAmount: 100.1, newCustomerCount: 2, newAmount: 250 },
        { renewalCustomerCount: 2, renewalAmount: 200.2, newCustomerCount: 2, newAmount: 450 },
    ], groups);

    assert.deepEqual(totals, {
        renewalCustomerCount: 3,
        renewalAmount: 300.3,
        newCustomerCount: 4,
        newAmount: 700,
    });
    assert.equal(getDailyReportCombinedAmount('stock', totals), 1000.3);
});

test('combines redeem principal totals and ignores invalid numeric values', () => {
    const groups = [
        { countKey: 'payoffCustomerCount', amountKey: 'payoffPrincipalAmount' },
        { countKey: 'principalPaymentCustomerCount', amountKey: 'principalPaymentAmount' },
    ];
    const totals = sumDailyReportEntries([
        { payoffCustomerCount: 1, payoffPrincipalAmount: 200, principalPaymentCustomerCount: 2, principalPaymentAmount: 500 },
        { payoffCustomerCount: 0, payoffPrincipalAmount: 'invalid', principalPaymentCustomerCount: 1, principalPaymentAmount: 50 },
    ], groups);

    assert.equal(getDailyReportCombinedAmount('redeem', totals), 750);
});

test('sums count-only daily report groups without introducing amount fields', () => {
    assert.deepEqual(sumDailyReportEntries([
        { lostCustomerCount: 2, unlostCustomerCount: 1 },
        { lostCustomerCount: 3, unlostCustomerCount: 0 },
    ], [
        { countKey: 'lostCustomerCount' },
        { countKey: 'unlostCustomerCount' },
    ]), {
        lostCustomerCount: 5,
        unlostCustomerCount: 1,
    });
});
