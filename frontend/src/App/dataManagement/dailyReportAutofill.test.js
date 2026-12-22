import assert from 'node:assert/strict';
import test from 'node:test';
import {
    buildLostUnlostDailyReportText,
    getDailyReportAutofill,
    getLostUnlostReportPeriodAmounts,
    getReportMonthToDateRange,
} from './dailyReportAutofill.js';

test('uses the first of the report month through the Report Date', () => {
    assert.deepEqual(getReportMonthToDateRange('2026-12-16'), {
        fromDate: '2026-12-01',
        toDate: '2026-12-16',
    });
});

test('prefills Lost and Unlost counts from events on the selected date only', () => {
    const contract = {
        _id: 'contract-1',
        data: { nameEn: 'Customer One' },
        lostModeHistory: [
            { date: '2026-12-16', principalAmount: 125 },
            { date: '2026-12-15' },
        ],
        unlostModeHistory: [{ date: '2026-12-16', principalAmount: 75 }],
    };

    assert.deepEqual(getDailyReportAutofill('lostUnlost', '2026-12-16', [contract]), {
        lostCustomerCount: 1,
        lostAmount: 125,
        unlostCustomerCount: 1,
        unlostAmount: 75,
    });
});

test('uses saved Lost and Unlost amounts while auto-filling legacy report amounts', () => {
    const contracts = [{
        _id: 'contract-1',
        data: { nameEn: 'Customer One' },
        lostModeHistory: [{ date: '2026-12-16', principalAmount: 125 }],
        unlostModeHistory: [{ date: '2026-12-17', principalAmount: 75 }],
    }];

    assert.deepEqual(getLostUnlostReportPeriodAmounts([
        { date: '2026-12-16', lostAmount: 140, unlostAmount: 0 },
        { date: '2026-12-17' },
    ], contracts), {
        lostAmount: 140,
        unlostAmount: 75,
    });
});

test('prefills Redeem amounts and counts from paid report rows on the selected date', () => {
    const contract = {
        _id: 'contract-2',
        data: { nameEn: 'Customer Two' },
        paymentSchedule: {
            finalizedAt: '2026-01-01',
            rows: [
                {
                    month: 1,
                    principal: 100,
                    interest: 0,
                    payments: [{
                        kind: 'payoff',
                        status: 'Paid off',
                        paymentAmount: 100,
                        date: '2026-12-16',
                    }],
                },
                {
                    month: 2,
                    principal: 50,
                    interest: 0,
                    payments: [{
                        status: 'Paid',
                        paymentAmount: 50,
                        date: '2026-12-15',
                    }],
                },
            ],
        },
    };

    assert.deepEqual(getDailyReportAutofill('redeem', '2026-12-16', [contract]), {
        payoffCustomerCount: 1,
        payoffPrincipalAmount: 100,
        principalPaymentCustomerCount: 0,
        principalPaymentAmount: 0,
    });
});

test('prefills Stock totals from new and repeat customers activated on the selected date', () => {
    const contracts = [
        {
            _id: 'prior-contract',
            status: 'redeemed',
            createdAt: '2026-12-01T10:00:00.000Z',
            data: { brand: 'Brand A', customerId: 'customer-1', pawnPrice: 300 },
            paymentSchedule: { finalizedAt: '2026-12-02' },
        },
        {
            _id: 'renewal-contract',
            status: 'activated',
            createdAt: '2026-12-16T10:00:00.000Z',
            data: { brand: 'Brand A', customerId: 'customer-1', pawnPrice: 450 },
            paymentSchedule: { finalizedAt: '2026-12-16', totalPrincipal: 450 },
        },
        {
            _id: 'new-contract',
            status: 'activated',
            createdAt: '2026-12-16T11:00:00.000Z',
            data: { brand: 'Brand A', customerId: 'customer-2', pawnPrice: 600 },
            paymentSchedule: { finalizedAt: '2026-12-16', totalPrincipal: 600 },
        },
        {
            _id: 'different-day',
            status: 'activated',
            createdAt: '2026-12-17T10:00:00.000Z',
            data: { brand: 'Brand A', customerId: 'customer-3', pawnPrice: 700 },
            paymentSchedule: { finalizedAt: '2026-12-17', totalPrincipal: 700 },
        },
    ];

    assert.deepEqual(getDailyReportAutofill('stock', '2026-12-16', contracts), {
        renewalCustomerCount: 1,
        renewalAmount: 450,
        newCustomerCount: 1,
        newAmount: 600,
    });
});

test('excludes Non-Compliance charges from the auto-filled Redeem principal amount', () => {
    const contract = {
        _id: 'contract-with-non-compliance',
        data: { nameEn: 'Customer Three' },
        paymentSchedule: {
            finalizedAt: '2026-01-01',
            rows: [{
                month: 1,
                principal: 100,
                interest: 0,
                otherPaid: 8,
                otherCharges: [{
                    amount: 8,
                    reason: 'Non-Compliance',
                    category: 'nonCompliance',
                }],
                payments: [{
                    status: 'Paid',
                    paymentAmount: 58,
                    otherAmount: 8,
                    date: '2026-12-16',
                }],
            }],
        },
    };

    assert.deepEqual(getDailyReportAutofill('redeem', '2026-12-16', [contract]), {
        payoffCustomerCount: 0,
        payoffPrincipalAmount: 0,
        principalPaymentCustomerCount: 1,
        principalPaymentAmount: 50,
    });
});

test('builds the Lost and Unlost report with per-day names and period totals', () => {
    const report = buildLostUnlostDailyReportText({
        date: '2026-12-16',
        lostCustomerCount: 0,
        unlostCustomerCount: 1,
    }, [{
        eventType: 'unlost',
        customerName: 'HONG VANNA',
    }], '1-16 ធ្នូ-2026', {
        lostCount: 9,
        lostAmount: 2810,
        unlostCount: 6,
        unlostAmount: 1710,
    });

    assert.match(report, /Lost&Unlost Report \(MDM\):\n16-ធ្នូ-2026/);
    assert.match(report, /សរុបភ្ញៀវត្រូវ Lost Device[\s\S]*\*\*\*សរុប 0នាក់/);
    assert.match(report, /- HONG VANNA\n\*\*\*សរុប 1នាក់/);
    assert.match(report, /Total Lost Device \(1-16 ធ្នូ-2026\)= 9នាក់/);
    assert.match(report, /សរុបទឹកប្រាក់ \(1-16 ធ្នូ-2026\)= \$2,810/);
    assert.match(report, /Total Unlost Device \(1-16 ធ្នូ-2026\)= 6នាក់/);
    assert.match(report, /សរុបទឹកប្រាក់ \(1-16 ធ្នូ-2026\)= \$1,710/);
});
