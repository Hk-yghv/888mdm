import assert from 'node:assert/strict';
import test from 'node:test';
import {
    filterPaidRedeemRenewRows,
    getPaidRedeemRenewRows,
    summarizePaidRedeemRenewRows,
} from './paidRedeemRenewReportUtils.js';

const contracts = [
    {
        _id: 'renewed',
        status: 'redeemed',
        contractNumber: '1001',
        redemption: { type: 'Renew', status: 'Renew', redeemedAt: '2026-03-02T00:00:00Z' },
        dailyPenaltyAmount: 1,
        data: {
            nameEn: 'Renew Customer',
            deviceModel: 'iPhone 17 Pro',
            modelNumber: 'LL/A',
            capacity: '512GB',
        },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00Z',
            rows: [
                {
                    month: 1,
                    principal: 100,
                    interest: 10,
                    customerPaid: 110,
                    payments: [{
                        paymentId: 'payoff-1',
                        kind: 'payoff',
                        status: 'Paid',
                        date: '2026-03-02',
                        checkedDate: '2026-03-04',
                        paymentAmount: 337,
                        paymentMethod: 'Cash',
                        allocations: [{ month: 1, amount: 110 }, { month: 2, amount: 227, otherAmount: 7 }],
                        systemFeeAmount: 7,
                    }],
                },
                { month: 2, principal: 200, interest: 20, customerPaid: 220, payments: [] },
            ],
        },
    },
    {
        _id: 'monthly',
        status: 'activated',
        contractNumber: '1002',
        data: { nameEn: 'Monthly Customer', deviceModel: 'iPhone 16' },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00Z',
            rows: [{
                month: 1,
                principal: 50,
                interest: 5,
                payments: [
                    {
                        paymentId: 'monthly-paid',
                        status: 'Paid',
                        date: '2026-03-03',
                        checkedDate: '2026-03-04',
                        paymentAmount: 59,
                        penaltyAmount: 1,
                        systemFeeAmount: 3,
                        paymentMethod: 'ABA Bank',
                    },
                    {
                        paymentId: 'monthly-pending',
                        status: 'Pending Paid',
                        date: '2026-03-04',
                        paymentAmount: 10,
                    },
                ],
            }],
        },
    },
];

test('builds payoff and regular paid records with allocated amounts and payment labels', () => {
    const rows = getPaidRedeemRenewRows(contracts);
    const payoffRow = rows.find((row) => row.isPayoff);
    const regularRow = rows.find((row) => !row.isPayoff);

    assert.equal(rows.length, 2);
    assert.equal(payoffRow.redeemType, 'បង់ផ្តាច់');
    assert.equal(payoffRow.assetDescription, 'System Phone');
    assert.equal(payoffRow.principal, 300);
    assert.equal(payoffRow.interest, 30);
    assert.equal(payoffRow.systemFee, 7);
    assert.equal(payoffRow.waived, 2);
    assert.equal(payoffRow.paymentDate, '2026-03-04');
    assert.equal(payoffRow.paymentMethod, 'Cash');
    assert.equal(regularRow.redeemType, 'បង់ដើម');
    assert.equal(regularRow.principal, 50);
    assert.equal(regularRow.interest, 5);
    assert.equal(regularRow.systemFee, 3);
    assert.equal(regularRow.penalty, 1);
    assert.equal(regularRow.waived, 1);
    assert.equal(regularRow.paymentMethod, 'Bank');
});

test('reports standalone System Fee payments without counting them as principal, interest, or penalty', () => {
    const [row] = getPaidRedeemRenewRows([{
        _id: 'system-fee-only',
        status: 'activated',
        contractNumber: '1007',
        data: { nameEn: 'System Fee Customer' },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00Z',
            rows: [{
                month: 1,
                principal: 100,
                interest: 10,
                payments: [{
                    paymentId: 'system-fee',
                    kind: 'other',
                    status: 'Paid',
                    date: '2026-03-05',
                    paymentAmount: 4,
                    systemFeeAmount: 4,
                }],
            }],
        },
    }]);

    assert.equal(row.principal, 0);
    assert.equal(row.interest, 0);
    assert.equal(row.systemFee, 4);
    assert.equal(row.penalty, 0);
});

test('does not count early payment days as waived before the installment due date', () => {
    const [row] = getPaidRedeemRenewRows([{
        _id: 'early-payment',
        status: 'activated',
        contractNumber: '1008',
        data: { nameEn: 'Early Customer' },
        paymentSchedule: {
            finalizedAt: '2026-01-01',
            rows: [{
                month: 1,
                dueDate: '2026-03-20',
                principal: 50,
                interest: 5,
                payments: [{
                    paymentId: 'early-paid',
                    status: 'Paid',
                    date: '2026-03-01',
                    checkedDate: '2026-03-20',
                    paymentAmount: 55,
                }],
            }],
        },
    }]);

    assert.equal(row.waived, 0);
});

test('filters payoff rows by checked date and regular rows by paid date', () => {
    const rows = getPaidRedeemRenewRows(contracts);
    const filteredRows = filterPaidRedeemRenewRows(rows, {
        fromDate: '2026-03-04',
        toDate: '2026-03-04',
    });

    assert.deepEqual(filteredRows.map(({ id }) => id), ['renewed-payoff-1']);
    assert.deepEqual(summarizePaidRedeemRenewRows(rows), {
        payoffCount: 1,
        payoffPrincipal: 300,
        payoffInterest: 30,
        payoffSystemFee: 7,
        payoffPenalty: 0,
        payoffWaived: 2,
        installmentCount: 1,
        installmentPrincipal: 50,
        installmentInterest: 5,
        installmentSystemFee: 3,
        installmentPenalty: 1,
        installmentWaived: 1,
        totalCount: 2,
        totalPrincipal: 350,
        totalInterest: 35,
        totalSystemFee: 10,
        totalPenalty: 1,
        totalWaived: 3,
    });
});

test('labels a completed Redeem payoff as លោះ', () => {
    const [row] = getPaidRedeemRenewRows([{
        _id: 'redeemed',
        status: 'redeemed',
        contractNumber: '1003',
        redemption: { type: 'Redeem', status: 'Redeem' },
        data: { nameEn: 'Redeemed Customer' },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00Z',
            rows: [{
                month: 1,
                principal: 100,
                interest: 10,
                customerPaid: 110,
                payments: [{
                    kind: 'payoff',
                    status: 'Paid',
                    date: '2026-03-05',
                    paymentAmount: 110,
                    allocations: [{ month: 1, amount: 110 }],
                }],
            }],
        },
    }]);

    assert.equal(row.redeemType, 'លោះ');
});

test('shows pending Renew as an informational payoff row without affecting totals', () => {
    const [row] = getPaidRedeemRenewRows([{
        _id: 'renew-request',
        status: 'pending_redeem',
        contractNumber: '1005',
        redemption: {
            type: 'Renew',
            requestedAt: '2026-03-20T00:00:00.000Z',
        },
        data: { nameEn: 'Renew Customer' },
    }]);

    assert.equal(row.paymentDate, '2026-03-20');
    assert.equal(row.redeemType, 'បង់ផ្តាច់');
    assert.equal(row.isPayoff, true);
    assert.equal(row.isInformational, true);
    assert.equal(row.principal, null);
    assert.equal(row.interest, null);
    assert.equal(row.systemFee, null);
    assert.equal(row.penalty, null);
    assert.equal(row.waived, null);
    assert.deepEqual(summarizePaidRedeemRenewRows([row]), {
        payoffCount: 0,
        payoffPrincipal: 0,
        payoffInterest: 0,
        payoffSystemFee: 0,
        payoffPenalty: 0,
        payoffWaived: 0,
        installmentCount: 0,
        installmentPrincipal: 0,
        installmentInterest: 0,
        installmentSystemFee: 0,
        installmentPenalty: 0,
        installmentWaived: 0,
        totalCount: 0,
        totalPrincipal: 0,
        totalInterest: 0,
        totalSystemFee: 0,
        totalPenalty: 0,
        totalWaived: 0,
    });
});

test('labels a paid payoff as Renew before Confirm Unenrol', () => {
    const rows = getPaidRedeemRenewRows([{
        _id: 'pending-renew-payoff',
        status: 'pending_redeem',
        contractNumber: '1006',
        redemption: {
            type: 'Renew',
            requestedAt: '2026-03-20T00:00:00.000Z',
        },
        data: { nameEn: 'Renew Customer' },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00.000Z',
            rows: [{
                month: 1,
                principal: 100,
                interest: 10,
                payments: [{
                    paymentId: 'renew-payoff',
                    kind: 'payoff',
                    status: 'Paid',
                    date: '2026-03-20',
                    paymentAmount: 110,
                    allocations: [{ month: 1, amount: 110 }],
                }],
            }],
        },
    }]);

    assert.equal(rows.length, 1);
    const [row] = rows;
    assert.equal(row.redeemType, 'បង់ផ្តាច់');
});

test('leaves payoff type unspecified when redemption type is unconfirmed', () => {
    const contractsWithUnconfirmedType = ['activated', 'redeemed'].map((status, index) => ({
        _id: `unknown-${index}`,
        status,
        contractNumber: `100${index + 4}`,
        data: { nameEn: 'Unknown Type Customer' },
        paymentSchedule: {
            finalizedAt: '2026-01-01T00:00:00Z',
            rows: [{
                month: 1,
                principal: 100,
                interest: 10,
                payments: [{
                    kind: 'payoff',
                    status: 'Paid',
                    date: '2026-03-06',
                    paymentAmount: 110,
                    allocations: [{ month: 1, amount: 110 }],
                }],
            }],
        },
    }));

    const rows = getPaidRedeemRenewRows(contractsWithUnconfirmedType);

    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map(({ redeemType }) => redeemType), ['—', '—']);
});

test('uses the contract final installment due date as redeemDate for regular បង់ដើម rows while keeping paymentDate for filtering', () => {
    const rows = getPaidRedeemRenewRows([{
        _id: 'regular-multi-month',
        status: 'activated',
        contractNumber: '2001',
        data: { nameEn: 'Regular Customer' },
        paymentSchedule: {
            finalizedAt: '2026-10-01T00:00:00Z',
            lastDueDate: '2027-03-01',
            rows: [
                {
                    month: 1,
                    dueDate: '2026-11-01',
                    principal: 100,
                    interest: 10,
                    payments: [{
                        paymentId: 'p1',
                        status: 'Paid',
                        date: '2026-12-14',
                        paymentAmount: 110,
                    }],
                },
                {
                    month: 5,
                    dueDate: '2027-03-01',
                    principal: 100,
                    interest: 10,
                    payments: [],
                },
            ],
        },
    }]);

    assert.equal(rows.length, 1);
    assert.equal(rows[0].redeemType, 'បង់ដើម');
    assert.equal(rows[0].paymentDate, '2026-12-14');
    assert.equal(rows[0].redeemDate, '2027-03-01');
    assert.equal(filterPaidRedeemRenewRows(rows, { fromDate: '2026-12-01', toDate: '2026-12-31' }).length, 1);
});
