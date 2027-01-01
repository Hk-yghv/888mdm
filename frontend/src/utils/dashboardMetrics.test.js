import test from 'node:test';
import assert from 'node:assert/strict';
import {
    buildContractBarSeries,
    buildDashboardMetrics,
    buildDeviceModelGroups,
    buildDeviceModelPawnPriceGroups,
    getCollectionRatio,
} from './dashboardMetrics.js';

const contracts = [
    {
        _id: 'activated-contract',
        status: 'activated',
        deviceStatus: 'Enroled',
        createdAt: '2026-03-01T00:00:00.000Z',
        dailyPenaltyAmount: 1,
        comments: [{ commentId: 'cmt-1', text: 'Called customer yesterday', contactVia: 'Telegram', createdAt: '2026-05-20T00:00:00.000Z' }],
        data: { customerId: 'CUS-001', deviceModel: 'Phone', lostMode: 'LostMode' },
        paymentSchedule: {
            finalizedAt: '2026-03-01T00:00:00.000Z',
            totalPrincipal: 200,
            rows: [
                {
                    month: 1,
                    dueDate: '2026-03-01',
                    principal: 100,
                    interest: 10,
                    customerPaid: 115,
                    penaltyDays: 3,
                    payments: [
                        { status: 'Paid', date: '2026-03-02', paymentAmount: 115, penaltyAmount: 5 },
                        {
                            status: 'Paid',
                            kind: 'penalty',
                            paymentType: 'Non-Compliance-1',
                            date: '2026-03-03',
                            paymentAmount: 7,
                        },
                    ],
                },
                {
                    month: 2,
                    dueDate: '2026-05-01',
                    principal: 100,
                    interest: 10,
                    customerPaid: 0,
                    penaltyDays: 0,
                    payments: [],
                },
            ],
        },
    },
    {
        _id: 'redeemed-contract',
        status: 'redeemed',
        deviceStatus: 'Unenrole',
        createdAt: '2026-02-01T00:00:00.000Z',
        data: { customerId: 'CUS-002' },
        paymentSchedule: {
            finalizedAt: '2026-02-01T00:00:00.000Z',
            totalPrincipal: 50,
            rows: [{
                month: 1,
                dueDate: '2026-02-01',
                principal: 50,
                interest: 5,
                customerPaid: 55,
                payments: [{
                    status: 'Paid',
                    kind: 'payoff',
                    date: '2026-02-02',
                    paymentAmount: 55,
                    allocations: [{ month: 1, amount: 55 }],
                }],
            }],
        },
        redemption: { type: 'Redeem', redeemedAt: '2026-02-03T00:00:00.000Z' },
    },
    {
        _id: 'renewed-contract',
        status: 'redeemed',
        deviceStatus: 'Pending Unenrole',
        createdAt: '2026-01-01T00:00:00.000Z',
        data: { customerId: 'CUS-003' },
        paymentSchedule: { finalizedAt: '2026-01-01T00:00:00.000Z', totalPrincipal: 100, rows: [] },
        redemption: { type: 'Renew', redeemedAt: '2026-01-02T00:00:00.000Z' },
    },
    {
        _id: 'renew-follow-up',
        status: 'activated',
        createdAt: '2026-03-10T00:00:00.000Z',
        data: { customerId: 'CUS-003' },
        paymentSchedule: { finalizedAt: '2026-03-10T00:00:00.000Z', totalPrincipal: 25, rows: [] },
    },
];

function contractBarPoint(date, values = {}) {
    return {
        date,
        total: values.total || 0,
        new: values.new || 0,
        renewed: values.renewed || 0,
        disbursedAmount: values.disbursedAmount || 0,
        newDisbursedAmount: values.newDisbursedAmount || 0,
        renewedDisbursedAmount: values.renewedDisbursedAmount || 0,
        receivedAmount: values.receivedAmount || 0,
        principalPaidAmount: values.principalPaidAmount || 0,
        redeemPrincipalAmount: values.redeemPrincipalAmount || 0,
        nonComplianceAmount: values.nonComplianceAmount || 0,
    };
}

test('calculates the collection ratio from principal only', () => {
    assert.equal(getCollectionRatio(100, 200), 50);
    assert.equal(getCollectionRatio(0, 0), 0);
    assert.equal(getCollectionRatio(250, 200), 100);
});

test('builds all-time financial, customer, status, device, and loss metrics', () => {
    const metrics = buildDashboardMetrics(contracts, { isAll: true }, '2026-06-01');

    assert.deepEqual(metrics.summary, {
        principal: 375,
        principalDisbursed: 375,
        activatedContractCount: 2,
        activatedPrincipalTotal: 225,
        customerCount: 3,
        principalCollected: 150,
        interestCollected: 15,
        latePenaltyCollected: 5,
        nonCompliancePenaltyCollected: 7,
        principalOutstanding: 225,
        interestOutstanding: 10,
        penaltyOutstanding: 31,
        lostModeDeviceCount: 1,
        lateCustomerCount: 1,
        collected: 177,
        collectedPenalty: 12,
        outstanding: 266,
        interest: 15,
        contractCount: 4,
        paymentCount: 3,
    });
    assert.equal(metrics.details.principalDisbursed.length, 4);
    assert.deepEqual(metrics.details.activatedContractCount.map(({ value, principalValue }) => (
        [value, principalValue]
    )), [[1, 200], [1, 25]]);
    assert.equal(metrics.details.customerCount.length, 3);
    assert.equal(metrics.details.principalCollected.length, 2);
    assert.equal(metrics.details.principalCollected.find(({ contractId }) => (
        contractId === 'activated-contract'
    ))?.value, 100);
    assert.equal(metrics.details.principalOutstanding.length, 3);
    assert.equal(metrics.details.lostModeDeviceCount.length, 1);
    assert.equal(metrics.details.lateCustomerCount.length, 1);
    assert.deepEqual({
        contractId: metrics.details.lateCustomerCount[0].contractId,
        date: metrics.details.lateCustomerCount[0].date,
        lateDays: metrics.details.lateCustomerCount[0].lateDays,
        lostStatus: metrics.details.lateCustomerCount[0].lostStatus,
        contactVia: metrics.details.lateCustomerCount[0].contactVia,
        comment: metrics.details.lateCustomerCount[0].comment,
        value: metrics.details.lateCustomerCount[0].value,
    }, {
        contractId: 'activated-contract',
        date: '2026-05-01',
        lateDays: 31,
        lostStatus: 'Lost',
        contactVia: 'Telegram',
        comment: 'Called customer yesterday',
        value: 141,
    });
    assert.deepEqual(metrics.statusGroups.map(({ label, count }) => [label, count]), [
        ['New', 2],
        ['Redeem', 1],
        ['Renew', 1],
    ]);
    assert.deepEqual(metrics.dailyFinancialTotals['2026-03-02'], {
        receivedAmount: 115,
        principalPaidAmount: 100,
        redeemPrincipalAmount: 0,
        nonComplianceAmount: 0,
    });
    assert.deepEqual(metrics.dailyFinancialTotals['2026-03-03'], {
        receivedAmount: 7,
        principalPaidAmount: 0,
        redeemPrincipalAmount: 0,
        nonComplianceAmount: 7,
    });
    assert.deepEqual(metrics.deviceGroups.map(({ label, count }) => [label, count]), [
        ['Enroled', 1],
        ['Unenrole', 1],
        ['Pending Unenrole', 1],
    ]);
    assert.deepEqual(metrics.contractCounts, { total: 4, renewed: 1, new: 3 });
});

test('groups money-flow values by the selected day, month, or year period', () => {
    const range = { isAll: false, start: '2026-03-01', end: '2026-03-03' };
    const daily = buildDashboardMetrics(contracts, range, '2026-06-01', 'day');
    const monthly = buildDashboardMetrics(contracts, range, '2026-06-01', 'month');
    const yearly = buildDashboardMetrics(contracts, range, '2026-06-01', 'year');

    assert.equal(daily.granularity, 'day');
    assert.deepEqual(daily.chart, [
        { date: '2026-03-01', disbursed: 200, collected: 0 },
        { date: '2026-03-02', disbursed: 0, collected: 115 },
        { date: '2026-03-03', disbursed: 0, collected: 7 },
    ]);
    assert.deepEqual(monthly.chart, [
        { date: '2026-03', disbursed: 200, collected: 122 },
    ]);
    assert.deepEqual(yearly.chart, [
        { date: '2026', disbursed: 200, collected: 122 },
    ]);
});

test('keeps the current Activated contract count and disbursed principal independent of the date filter', () => {
    const metrics = buildDashboardMetrics(
        contracts,
        { isAll: false, start: '2026-03-01', end: '2026-03-03' },
        '2026-06-01',
    );

    assert.equal(metrics.summary.activatedContractCount, 2);
    assert.equal(metrics.summary.activatedPrincipalTotal, 225);
    assert.equal(metrics.details.activatedContractCount.length, 2);
});

test('groups device counts across all statuses or filters Activated and Redeem separately', () => {
    const modelContracts = [
        { status: 'activated', data: { deviceModel: 'Phone A' } },
        { status: 'activated', data: { deviceModel: 'phone a' } },
        { status: 'redeemed', data: { deviceModel: 'Phone B' } },
        { status: 'pending_unenrole', data: { deviceModel: 'Phone B' } },
        { status: 'pending_redeem', data: { deviceModel: 'Phone C' } },
        { status: 'terminated', data: { deviceModel: 'Phone D' } },
        { status: 'rejected', data: { deviceModel: 'Phone G' } },
        { status: 'applicant', data: { deviceModel: 'Phone E' } },
        { status: 'redeemed', redemption: { type: 'Renew' }, data: { deviceModel: 'Phone F' } },
        { status: 'activated', data: { deviceModel: '' } },
    ];

    assert.deepEqual(buildDeviceModelGroups(modelContracts, 'activated').map(({ label, count }) => (
        [label, count]
    )), [['Phone A', 2]]);
    assert.deepEqual(buildDeviceModelGroups(modelContracts, 'redeem').map(({ label, count }) => (
        [label, count]
    )), [
        ['Phone B', 2],
        ['Phone C', 1],
    ]);
    assert.deepEqual(buildDeviceModelGroups(modelContracts, 'all').map(({ label, count }) => (
        [label, count]
    )), [
        ['Phone A', 2],
        ['Phone B', 2],
        ['Phone C', 1],
        ['Phone D', 1],
        ['Phone E', 1],
        ['Phone F', 1],
        ['Phone G', 1],
    ]);
});

test('aggregates Pawn Price ranges per model across every contract status', () => {
    const modelContracts = [
        { status: 'activated', data: { deviceModel: 'Model A', pawnPrice: '$200' } },
        { status: 'rejected', data: { deviceModel: 'model a', pawnPrice: '150' } },
        { status: 'redeemed', data: { deviceModel: 'Model B', pawnPrice: '300' } },
        { status: 'terminated', data: { deviceModel: 'Model B', pawnPrice: '' } },
        { status: 'applicant', data: { deviceModel: 'Model C' } },
    ];

    assert.deepEqual(buildDeviceModelPawnPriceGroups(modelContracts).map(({
        label, count, priceCount, minPrice, maxPrice,
    }) => [label, count, priceCount, minPrice, maxPrice]), [
        ['Model B', 2, 1, 300, 300],
        ['Model A', 2, 2, 150, 200],
        ['Model C', 1, 0, null, null],
    ]);
});

test('all-time range includes contracts and payments before the old artificial date boundary', () => {
    const metrics = buildDashboardMetrics([{
        _id: 'older-contract',
        status: 'activated',
        disbursement: { amount: 80, date: '1999-12-31' },
        paymentSchedule: {
            finalizedAt: '1999-12-31',
            totalPrincipal: 80,
            rows: [{
                month: 1,
                dueDate: '2000-01-31',
                principal: 80,
                interest: 8,
                customerPaid: 88,
                payments: [{ status: 'Paid', date: '1999-12-31', paymentAmount: 88 }],
            }],
        },
    }], { isAll: true }, '2026-06-01');

    assert.equal(metrics.summary.principalDisbursed, 80);
    assert.equal(metrics.summary.principalCollected, 80);
    assert.equal(metrics.summary.interestCollected, 8);
    assert.equal(metrics.contractCounts.total, 1);
});

test('filters disbursement and payment totals to an inclusive custom date range', () => {
    const metrics = buildDashboardMetrics(contracts, {
        isAll: false,
        start: '2026-03-01',
        end: '2026-03-03',
    }, '2026-06-01');

    assert.equal(metrics.summary.principalDisbursed, 200);
    assert.equal(metrics.summary.customerCount, 1);
    assert.equal(metrics.summary.principalCollected, 100);
    assert.equal(metrics.summary.interestCollected, 10);
    assert.equal(metrics.summary.latePenaltyCollected, 5);
    assert.equal(metrics.summary.nonCompliancePenaltyCollected, 7);
    assert.equal(metrics.summary.principalOutstanding, 200);
    assert.equal(metrics.summary.interestOutstanding, 10);
    assert.equal(metrics.summary.penaltyOutstanding, 0);
    assert.equal(metrics.statusGroups.find(({ id }) => id === 'activated').count, 1);
});

test('filters schedule collections by actual payment date instead of due or check date', () => {
    const contract = {
        _id: 'payment-date-contract',
        status: 'activated',
        disbursement: { amount: 100, date: '2026-01-15' },
        paymentSchedule: {
            finalizedAt: '2026-01-15',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2026-02-15',
                principal: 100,
                interest: 10,
                customerPaid: 110,
                payments: [{
                    status: 'Paid',
                    date: '2026-03-31',
                    checkedDate: '2026-04-02',
                    paymentAmount: 110,
                }],
            }],
        },
    };
    const allTime = buildDashboardMetrics([contract], { isAll: true }, '2026-04-30', 'month');
    const dueMonth = buildDashboardMetrics([contract], {
        isAll: false, start: '2026-02-01', end: '2026-02-28',
    }, '2026-04-30', 'month');
    const paymentMonth = buildDashboardMetrics([contract], {
        isAll: false, start: '2026-03-01', end: '2026-03-31',
    }, '2026-04-30', 'month');
    const checkMonth = buildDashboardMetrics([contract], {
        isAll: false, start: '2026-04-01', end: '2026-04-30',
    }, '2026-04-30', 'month');

    assert.equal(allTime.summary.collected, 110);
    assert.equal(dueMonth.summary.collected, 0);
    assert.equal(paymentMonth.summary.collected, 110);
    assert.equal(paymentMonth.chart[0].collected, 110);
    assert.equal(paymentMonth.details.principalCollected[0].date, '2026-03-31');
    assert.equal(checkMonth.summary.collected, 0);
});

test('all-time metrics provide current totals independently from the selected date range', () => {
    const sampleContracts = [{
        _id: 'all-time-cashflow',
        status: 'activated',
        disbursement: { amount: 100, date: '2026-03-01' },
        paymentSchedule: {
            finalizedAt: '2026-03-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2026-04-01',
                principal: 100,
                interest: 10,
                customerPaid: 110,
                payments: [{ status: 'Paid', date: '2026-04-02', paymentAmount: 110 }],
            }],
        },
    }];
    const selectedPeriod = buildDashboardMetrics(
        sampleContracts,
        { isAll: false, start: '2026-03-01', end: '2026-03-31' },
        '2026-04-30',
    );
    const currentTotals = buildDashboardMetrics(sampleContracts, { isAll: true }, '2026-04-30');

    assert.equal(selectedPeriod.summary.collected, 0);
    assert.equal(currentTotals.summary.principalDisbursed, 100);
    assert.equal(currentTotals.summary.collected, 110);
    assert.equal(currentTotals.summary.outstanding, 0);
});

test('includes schedule Non-Compliance charges in the dashboard penalty total', () => {
    const metrics = buildDashboardMetrics([{
        _id: 'schedule-non-compliance',
        status: 'activated',
        disbursement: { amount: 100, date: '2027-02-01' },
        paymentSchedule: {
            finalizedAt: '2027-02-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2027-02-17',
                principal: 100,
                interest: 23,
                customerPaid: 145,
                otherPaid: 18,
                otherCharges: [
                    { amount: 10, reason: 'Extra fee', category: 'systemFee' },
                    { amount: 8, reason: 'Non-Compliance', category: 'nonCompliance' },
                ],
                payments: [{
                    status: 'Paid',
                    date: '2027-02-18',
                    paymentAmount: 145,
                    penaltyAmount: 4,
                    otherAmount: 18,
                    systemFeeAmount: 18,
                }],
            }],
        },
    }], { isAll: true }, '2027-02-28');

    assert.equal(metrics.summary.latePenaltyCollected, 4);
    assert.equal(metrics.summary.nonCompliancePenaltyCollected, 8);
    assert.equal(metrics.summary.collectedPenalty, 12);
    assert.equal(metrics.summary.principalCollected, 100);
    assert.equal(metrics.summary.interestCollected, 23);
    assert.equal(metrics.dailyFinancialTotals['2027-02-18'].nonComplianceAmount, 8);
});

test('includes Non-Compliance schedule allocations in PaidOff dashboard totals', () => {
    const metrics = buildDashboardMetrics([{
        _id: 'payoff-schedule-non-compliance',
        status: 'activated',
        disbursement: { amount: 100, date: '2027-02-01' },
        paymentSchedule: {
            finalizedAt: '2027-02-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2027-02-17',
                principal: 100,
                interest: 23,
                customerPaid: 145,
                otherPaid: 18,
                otherCharges: [
                    { amount: 10, reason: 'Extra fee', category: 'systemFee' },
                    { amount: 8, reason: 'Non-Compliance', category: 'nonCompliance' },
                ],
                payments: [{
                    kind: 'payoff',
                    status: 'Paid',
                    date: '2027-02-18',
                    paymentAmount: 145,
                    otherAmount: 18,
                    allocations: [{ month: 1, amount: 145, otherAmount: 18 }],
                }],
            }],
        },
    }], { isAll: true }, '2027-02-28');

    assert.equal(metrics.summary.collected, 145);
    assert.equal(metrics.summary.latePenaltyCollected, 4);
    assert.equal(metrics.summary.nonCompliancePenaltyCollected, 8);
    assert.equal(metrics.summary.principalCollected, 100);
    assert.equal(metrics.summary.interestCollected, 23);
    assert.equal(metrics.dailyFinancialTotals['2027-02-18'].nonComplianceAmount, 8);
});

test('does not count a System Fee payment as Non-Compliance when charges are paid separately', () => {
    const metrics = buildDashboardMetrics([{
        _id: 'separate-schedule-charges',
        status: 'activated',
        disbursement: { amount: 100, date: '2027-02-01' },
        paymentSchedule: {
            finalizedAt: '2027-02-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2027-02-17',
                principal: 100,
                interest: 23,
                customerPaid: 141,
                otherPaid: 18,
                otherCharges: [
                    { amount: 10, reason: 'Extra fee', category: 'systemFee' },
                    { amount: 8, reason: 'Non-Compliance', category: 'nonCompliance' },
                ],
                payments: [
                    { status: 'Paid', date: '2027-02-18', paymentAmount: 133, otherAmount: 10 },
                    { status: 'Paid', date: '2027-02-19', paymentAmount: 8, otherAmount: 8 },
                ],
            }],
        },
    }], { isAll: true }, '2027-02-28');

    assert.equal(metrics.summary.nonCompliancePenaltyCollected, 8);
    assert.equal(metrics.dailyFinancialTotals['2027-02-18'].nonComplianceAmount, 0);
    assert.equal(metrics.dailyFinancialTotals['2027-02-19'].nonComplianceAmount, 8);
});

test('keeps undated legacy schedule payments in all-time totals but out of date-filtered totals', () => {
    const contract = {
        _id: 'legacy-undated-payment',
        status: 'activated',
        disbursement: { amount: 100, date: '2026-01-15' },
        paymentSchedule: {
            finalizedAt: '2026-01-15',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2026-02-15',
                principal: 100,
                interest: 10,
                customerPaid: 50,
                payments: [],
            }],
        },
    };
    const allTime = buildDashboardMetrics([contract], { isAll: true }, '2026-04-30');
    const filtered = buildDashboardMetrics([contract], {
        isAll: false, start: '2026-02-01', end: '2026-02-28',
    }, '2026-04-30');

    assert.equal(allTime.summary.collected, 50);
    assert.equal(filtered.summary.collected, 0);
});

test('counts an early payment only in the month it was actually paid', () => {
    const contract = {
        _id: 'early-payment-contract',
        status: 'activated',
        disbursement: { amount: 100, date: '2027-01-15' },
        paymentSchedule: {
            finalizedAt: '2027-01-15',
            totalPrincipal: 100,
            rows: [{
                month: 2,
                dueDate: '17-02-2027',
                principal: 100,
                interest: 23,
                customerPaid: 123,
                payments: [{
                    status: 'Paid',
                    date: '26-01-2027 10:57 AM',
                    paymentAmount: 123,
                }],
            }],
        },
    };
    const previousMonth = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-01-01', end: '2027-01-31',
    }, '2027-02-28', 'month');
    const dueMonth = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-02-01', end: '2027-02-28',
    }, '2027-02-28', 'month');

    assert.equal(previousMonth.summary.collected, 123);
    assert.equal(previousMonth.chart[0].collected, 123);
    assert.equal(previousMonth.details.principalCollected[0].date, '2027-01-26');
    assert.equal(dueMonth.summary.collected, 0);
});

test('counts an early payoff only in its actual paid month, not its allocated installment months', () => {
    const contract = {
        _id: 'early-payoff-contract',
        status: 'activated',
        disbursement: { amount: 300, date: '2026-12-01' },
        paymentSchedule: {
            finalizedAt: '2026-12-01',
            totalPrincipal: 300,
            rows: [
                {
                    month: 1,
                    dueDate: '17-12-2026',
                    principal: 100,
                    interest: 23,
                    customerPaid: 123,
                    payments: [{
                        status: 'Paid',
                        date: '10-12-2026',
                        paymentAmount: 123,
                    }],
                },
                {
                    month: 2,
                    dueDate: '17-02-2027',
                    principal: 100,
                    interest: 23,
                    customerPaid: 123,
                    payments: [{
                        kind: 'payoff',
                        status: 'Paid',
                        date: '26-01-2027',
                        paymentAmount: 246,
                        allocations: [
                            { month: 2, amount: 123 },
                            { month: 3, amount: 123 },
                        ],
                    }],
                },
                {
                    month: 3,
                    dueDate: '17-03-2027',
                    principal: 100,
                    interest: 23,
                    customerPaid: 123,
                    payments: [],
                },
            ],
        },
    };
    const january = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-01-01', end: '2027-01-31',
    }, '2027-02-28', 'month');
    const february = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-02-01', end: '2027-02-28',
    }, '2027-02-28', 'month');
    const march = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-03-01', end: '2027-03-31',
    }, '2027-03-31', 'month');

    assert.equal(january.summary.collected, 246);
    assert.equal(january.chart[0].collected, 246);
    assert.equal(february.summary.collected, 0);
    assert.equal(march.summary.collected, 0);
});

test('sums unpaid scheduled principal across contracts and includes disbursed contracts without a schedule', () => {
    const balanceContracts = [
        {
            _id: 'four-month-contract',
            status: 'activated',
            disbursement: { amount: 400, date: '2026-01-01' },
            paymentSchedule: {
                finalizedAt: '2026-01-01',
                totalPrincipal: 400,
                rows: [
                    { month: 1, principal: 100, interest: 10, customerPaid: 110, payments: [{ status: 'Paid', date: '2026-02-01', paymentAmount: 110 }] },
                    { month: 2, principal: 100, interest: 10, customerPaid: 0, payments: [] },
                    { month: 3, principal: 100, interest: 10, customerPaid: 0, payments: [] },
                    { month: 4, principal: 100, interest: 10, customerPaid: 0, payments: [] },
                ],
            },
        },
        {
            _id: 'two-month-contract',
            status: 'activated',
            disbursement: { amount: 100, date: '2026-01-02' },
            paymentSchedule: {
                finalizedAt: '2026-01-02',
                totalPrincipal: 100,
                rows: [
                    { month: 1, principal: 50, interest: 5, customerPaid: 55, payments: [{ status: 'Paid', date: '2026-02-02', paymentAmount: 55 }] },
                    { month: 2, principal: 50, interest: 5, customerPaid: 0, payments: [] },
                ],
            },
        },
        {
            _id: 'pending-schedule-contract',
            status: 'pending_schedule',
            accountingStatus: 'Disbursed',
            disbursement: { amount: 75, date: '2026-01-03', dvReceipt: 'DV-001' },
        },
    ];

    const allTime = buildDashboardMetrics(balanceContracts, { isAll: true }, '2026-06-01');
    const filtered = buildDashboardMetrics(balanceContracts, {
        isAll: false,
        start: '2026-01-01',
        end: '2026-01-03',
    }, '2026-06-01');

    assert.equal(allTime.summary.principalOutstanding, 350);
    assert.equal(filtered.summary.principalOutstanding, 500);
});

test('shows outstanding balances for contracts disbursed by the selected period end', () => {
    const outstandingContracts = [
        {
            _id: 'in-range',
            status: 'activated',
            paymentSchedule: {
                finalizedAt: '2026-03-02',
                totalPrincipal: 100,
                rows: [{
                    month: 1,
                    dueDate: '2026-03-10',
                    principal: 100,
                    interest: 10,
                    customerPaid: 0,
                    penaltyDays: 0,
                    payments: [],
                }],
            },
        },
        {
            _id: 'outside-range',
            status: 'activated',
            paymentSchedule: {
                finalizedAt: '2026-02-28',
                totalPrincipal: 200,
                rows: [{
                    month: 1,
                    dueDate: '2026-03-10',
                    principal: 200,
                    interest: 20,
                    customerPaid: 0,
                    penaltyDays: 0,
                    payments: [],
                }],
            },
        },
    ];

    const metrics = buildDashboardMetrics(outstandingContracts, {
        isAll: false,
        start: '2026-03-01',
        end: '2026-03-31',
    }, '2026-03-10');

    assert.equal(metrics.summary.principalOutstanding, 300);
    assert.equal(metrics.summary.interestOutstanding, 30);
    assert.equal(metrics.summary.penaltyOutstanding, 0);
});

test('uses payments through the selected period end for outstanding and late-customer cards', () => {
    const contract = {
        _id: 'payments-across-months',
        status: 'activated',
        dailyPenaltyAmount: 1,
        disbursement: { amount: 100, date: '2027-01-01' },
        paymentSchedule: {
            finalizedAt: '2027-01-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2027-01-01',
                principal: 100,
                interest: 20,
                customerPaid: 120,
                payments: [
                    { status: 'Paid', date: '2027-01-15', paymentAmount: 50 },
                    { status: 'Paid', date: '2027-02-10', paymentAmount: 70 },
                ],
            }],
        },
    };
    const january = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-01-01', end: '2027-01-31',
    }, '2027-02-28');
    const february = buildDashboardMetrics([contract], {
        isAll: false, start: '2027-02-01', end: '2027-02-28',
    }, '2027-02-28');

    assert.equal(january.summary.collected, 50);
    assert.equal(january.summary.principalOutstanding, 58.33);
    assert.equal(january.summary.interestOutstanding, 11.67);
    assert.equal(january.summary.lateCustomerCount, 1);
    assert.equal(february.summary.collected, 70);
    assert.equal(february.summary.principalOutstanding, 0);
    assert.equal(february.summary.interestOutstanding, 0);
    assert.equal(february.summary.lateCustomerCount, 0);
});

test('filters all dashboard metrics and charts across the 2000-4000 date range by year', () => {
    const allDataRange = { isAll: false, start: '2000-01-01', end: '4000-12-31' };
    const metrics = buildDashboardMetrics(contracts, allDataRange, '2026-06-01');
    const series = buildContractBarSeries(contracts, allDataRange, 'day', '2026-06-01');

    assert.equal(metrics.summary.principalDisbursed, 375);
    assert.equal(metrics.summary.principalCollected, 150);
    assert.equal(metrics.granularity, 'year');
    assert.equal(metrics.chart.length, 2001);
    assert.deepEqual(metrics.chart.find(({ date }) => date === '2026'), {
        date: '2026',
        disbursed: 375,
        collected: 177,
    });
    assert.equal(series.granularity, 'year');
    assert.equal(series.points.length, 2001);
    assert.deepEqual(series.points.find(({ date }) => date === '2026'), {
        date: '2026',
        total: 4,
        new: 3,
        renewed: 1,
        disbursedAmount: 375,
        newDisbursedAmount: 350,
        renewedDisbursedAmount: 25,
        receivedAmount: 0,
        principalPaidAmount: 0,
        redeemPrincipalAmount: 0,
        nonComplianceAmount: 0,
    });
});

test('includes the 2000 and 4000 boundary dates but excludes adjacent years', () => {
    const boundaryContracts = ['1999-12-31', '2000-01-01', '4000-12-31', '4001-01-01'].map(
        (date, index) => ({
            _id: `boundary-${index}`,
            status: 'activated',
            paymentSchedule: { finalizedAt: date, totalPrincipal: 100 },
        }),
    );
    const metrics = buildDashboardMetrics(
        boundaryContracts,
        { isAll: false, start: '2000-01-01', end: '4000-12-31' },
        '2026-06-01',
    );

    assert.equal(metrics.summary.principalDisbursed, 200);
    assert.equal(metrics.summary.contractCount, 2);
    assert.equal(metrics.statusCount, 2);
});

test('counts one customer across contracts with different Customer IDs but a shared phone', () => {
    const sameCustomerContracts = [
        {
            _id: 'loan-one',
            status: 'redeemed',
            data: { customerId: 'CUS-001', phones: ['012345678'] },
            paymentSchedule: { finalizedAt: '2026-01-01', totalPrincipal: 100, rows: [] },
        },
        {
            _id: 'loan-two',
            status: 'activated',
            data: { customerId: 'CUS-002', phones: ['012 345 678'] },
            paymentSchedule: { finalizedAt: '2026-02-01', totalPrincipal: 100, rows: [] },
        },
    ];

    assert.equal(
        buildDashboardMetrics(sameCustomerContracts, { isAll: true }, '2026-06-01').summary.customerCount,
        1,
    );
});

test('builds comparative monthly, yearly, and daily contract bar series across filtered ranges', () => {
    const monthlyAll = buildContractBarSeries(contracts, { isAll: true }, 'auto', '2026-06-01');
    assert.equal(monthlyAll.granularity, 'month');
    assert.equal(monthlyAll.points.length, 12);
    assert.deepEqual(monthlyAll.points.slice(0, 4), [
        contractBarPoint('2026-01', { total: 1, new: 1, disbursedAmount: 100, newDisbursedAmount: 100 }),
        contractBarPoint('2026-02', { total: 1, new: 1, disbursedAmount: 50, newDisbursedAmount: 50 }),
        contractBarPoint('2026-03', { total: 2, new: 1, renewed: 1, disbursedAmount: 225, newDisbursedAmount: 200, renewedDisbursedAmount: 25 }),
        contractBarPoint('2026-04'),
    ]);
    assert.equal(monthlyAll.points[11].date, '2026-12');

    const customMonthly = buildContractBarSeries(
        contracts,
        { isAll: false, start: '2026-01-01', end: '2026-03-31' },
        'month',
        '2026-06-01',
    );
    assert.equal(customMonthly.granularity, 'month');
    assert.deepEqual(customMonthly.points, [
        contractBarPoint('2026-01', { total: 1, new: 1, disbursedAmount: 100, newDisbursedAmount: 100 }),
        contractBarPoint('2026-02', { total: 1, new: 1, disbursedAmount: 50, newDisbursedAmount: 50 }),
        contractBarPoint('2026-03', { total: 2, new: 1, renewed: 1, disbursedAmount: 225, newDisbursedAmount: 200, renewedDisbursedAmount: 25 }),
    ]);

    const yearly = buildContractBarSeries(contracts, { isAll: true }, 'year', '2026-06-01');
    assert.equal(yearly.granularity, 'year');
    assert.deepEqual(yearly.points, [
        contractBarPoint('2026', {
            total: 4,
            new: 3,
            renewed: 1,
            disbursedAmount: 375,
            newDisbursedAmount: 350,
            renewedDisbursedAmount: 25,
        }),
    ]);

    const daily = buildContractBarSeries(
        contracts,
        { isAll: false, start: '2026-03-01', end: '2026-03-03' },
        'auto',
        '2026-06-01',
    );
    assert.equal(daily.granularity, 'day');
    assert.deepEqual(daily.points, [
        contractBarPoint('2026-03-01', { total: 1, new: 1, disbursedAmount: 200, newDisbursedAmount: 200 }),
        contractBarPoint('2026-03-02'),
        contractBarPoint('2026-03-03'),
    ]);
});

test('builds payment, redemption, renewal, and non-compliance amounts by chart period', () => {
    const metrics = buildDashboardMetrics(contracts, { isAll: true }, '2026-06-01');
    const series = buildContractBarSeries(contracts, { isAll: true }, 'month', '2026-06-01', metrics.dailyFinancialTotals);
    const february = series.points.find(({ date }) => date === '2026-02');
    const march = series.points.find(({ date }) => date === '2026-03');

    assert.deepEqual(series.cashTotals, {
        received: 177,
        principal: 150,
        redeem: 50,
        renewal: 25,
        nonCompliance: 7,
    });
    assert.equal(february.receivedAmount, 55);
    assert.equal(february.principalPaidAmount, 50);
    assert.equal(february.redeemPrincipalAmount, 50);
    assert.equal(march.receivedAmount, 122);
    assert.equal(march.principalPaidAmount, 100);
    assert.equal(march.renewedDisbursedAmount, 25);
    assert.equal(march.nonComplianceAmount, 7);
    assert.equal(series.points.find(({ date }) => date === '2026-01').renewedDisbursedAmount, 0);

    const dailySeries = buildContractBarSeries(
        contracts,
        { isAll: false, start: '2026-03-02', end: '2026-03-03' },
        'day',
        '2026-06-01',
        metrics.dailyFinancialTotals,
    );
    assert.equal(dailySeries.points[0].receivedAmount, 115);
    assert.equal(dailySeries.points[0].principalPaidAmount, 100);
    assert.equal(dailySeries.points[1].nonComplianceAmount, 7);

    const yearlySeries = buildContractBarSeries(
        contracts,
        { isAll: true },
        'year',
        '2026-06-01',
        metrics.dailyFinancialTotals,
    );
    assert.equal(yearlySeries.points[0].receivedAmount, 177);
    assert.equal(yearlySeries.points[0].principalPaidAmount, 150);
    assert.equal(yearlySeries.points[0].redeemPrincipalAmount, 50);
    assert.equal(yearlySeries.points[0].nonComplianceAmount, 7);
});

test('excludes unactivated pending_schedule contracts and reads DD-MM-YYYY dates', () => {
    const sampleContracts = [
        {
            _id: 'pending-schedule-dec',
            status: 'pending_schedule',
            accountingStatus: 'Disbursed',
            data: { customerId: 'CUS-010' },
            disbursement: {
                amount: 450,
                date: '05-12-2026',
                dvReceipt: 'DV-0010',
            },
        },
        {
            _id: 'activated-dec-dayfirst',
            status: 'activated',
            data: { customerId: 'CUS-011' },
            disbursement: {
                amount: 300,
                date: '08-12-2026',
                dvReceipt: 'DV-0011',
            },
            paymentSchedule: {
                finalizedAt: '2026-12-09T00:00:00.000Z',
                totalPrincipal: 300,
                rows: [
                    {
                        month: 1,
                        dueDate: '08-01-2027',
                        principal: 100,
                        interest: 15,
                        customerPaid: 115,
                        payments: [
                            { status: 'Paid', date: '10-12-2026', paymentAmount: 115 },
                        ],
                    },
                ],
            },
        },
    ];

    const decMetrics = buildDashboardMetrics(
        sampleContracts,
        { isAll: false, start: '2026-12-01', end: '2026-12-31' },
        '2026-12-10',
    );

    assert.equal(decMetrics.summary.principalDisbursed, 300);
    assert.equal(decMetrics.summary.customerCount, 1);
    assert.equal(decMetrics.summary.principalCollected, 100);
    assert.equal(decMetrics.summary.interestCollected, 15);
    assert.equal(decMetrics.contractCounts.total, 1);

    const janMetrics = buildDashboardMetrics(
        sampleContracts,
        { isAll: false, start: '2027-01-01', end: '2027-01-31' },
        '2027-01-31',
    );
    assert.equal(janMetrics.summary.principalCollected, 0);
    assert.equal(janMetrics.summary.interestCollected, 0);
});

test('counts previously activated terminal contracts once per customer', () => {
    const sampleContracts = [
        {
            _id: 'terminated-contract',
            status: 'terminated',
            data: { customerId: 'CUS-012' },
            disbursement: { amount: 120, date: '2026-12-01' },
        },
        {
            _id: 'killed-contract',
            status: 'killed',
            data: { customerId: 'CUS-012' },
            disbursement: { amount: 80, date: '2026-12-02' },
        },
        {
            _id: 'never-activated',
            status: 'pending_schedule',
            data: { customerId: 'CUS-013' },
            accountingStatus: 'Disbursed',
            disbursement: { amount: 50, date: '2026-12-03' },
        },
    ];

    const metrics = buildDashboardMetrics(sampleContracts, { isAll: true }, '2026-12-31');

    assert.equal(metrics.summary.principalDisbursed, 200);
    assert.equal(metrics.summary.customerCount, 1);
    assert.equal(metrics.contractCounts.total, 2);
});

test('excludes paid floating-point installments and paid-off remainders from lateCustomerCount', () => {
    const sampleContracts = [
        {
            _id: 'paid-float-contract',
            status: 'activated',
            contractNumber: 'CON-FLOAT-1',
            paymentSchedule: {
                finalizedAt: '2026-11-01T00:00:00.000Z',
                totalPrincipal: 100.1,
                rows: [
                    {
                        month: 1,
                        dueDate: '2026-12-01',
                        principal: 100.1,
                        interest: 10.2,
                        customerPaid: 110.3,
                        payments: [{ status: 'Paid', date: '2026-12-01', paymentAmount: 110.3 }],
                    },
                ],
            },
        },
        {
            _id: 'paid-off-remainder-contract',
            status: 'activated',
            contractNumber: 'CON-PAYOFF-1',
            paymentSchedule: {
                finalizedAt: '2026-11-01T00:00:00.000Z',
                totalPrincipal: 200,
                rows: [
                    {
                        month: 1,
                        dueDate: '2026-12-01',
                        principal: 100,
                        interest: 10,
                        customerPaid: 110,
                        payments: [{
                            status: 'Paid',
                            kind: 'payoff',
                            date: '2026-12-01',
                            paymentAmount: 210,
                        }],
                    },
                    {
                        month: 2,
                        dueDate: '2026-12-15',
                        principal: 100,
                        interest: 0,
                        customerPaid: 0,
                        payments: [],
                    },
                ],
            },
        },
    ];

    const metrics = buildDashboardMetrics(sampleContracts, { isAll: true }, '2026-12-29');
    assert.equal(metrics.summary.lateCustomerCount, 0);
    assert.deepEqual(metrics.details.lateCustomerCount, []);
});

test('excludes paid schedule fees from principal and interest paid when calculating outstanding balances', () => {
    const metrics = buildDashboardMetrics([{
        _id: 'partially-paid-with-fee',
        status: 'activated',
        dailyPenaltyAmount: 1,
        disbursement: { amount: 100, date: '2026-11-01' },
        paymentSchedule: {
            finalizedAt: '2026-11-01',
            totalPrincipal: 100,
            rows: [{
                month: 1,
                dueDate: '2026-12-01',
                principal: 100,
                interest: 20,
                customerPaid: 120,
                otherPaid: 30,
                otherCharges: [{ amount: 30, reason: 'System Fee' }],
                payments: [{
                    status: 'Paid',
                    date: '2026-12-02',
                    paymentAmount: 120,
                    otherAmount: 30,
                }],
            }],
        },
    }], { isAll: true }, '2026-12-10');

    assert.equal(metrics.summary.principalDisbursed, 100);
    assert.equal(metrics.summary.principalCollected, 75);
    assert.equal(metrics.summary.principalOutstanding, 25);
    assert.equal(metrics.summary.interestCollected, 15);
    assert.equal(metrics.summary.interestOutstanding, 5);
    assert.equal(metrics.summary.penaltyOutstanding, 9);
    assert.equal(metrics.summary.lateCustomerCount, 1);
    assert.equal(metrics.details.lateCustomerCount[0].value, 39);
});
