import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getCurrentInstallmentRows,
    filterInstallmentContractsByStatus,
    filterInstallmentRowsByDueStatus,
    filterInstallmentRowsByPaymentStatus,
    filterInstallmentRowsByPaymentType,
    getInstallmentRows,
    getInstallmentReportRows,
    getUnpaidInstallmentRows,
    sortInstallmentRowsByDueStatus,
} from './installmentRows.js';

test('selects the next unpaid installment and calculates its overdue balance', () => {
    const contracts = [{
        _id: 'contract-1',
        dailyPenaltyAmount: 1,
        paymentSchedule: {
            rows: [
                { month: 1, dueDate: '2026-12-01', principal: 100, interest: 10, customerPaid: 110 },
                { month: 2, dueDate: '2026-12-10', principal: 100, interest: 10, customerPaid: 0 },
            ],
        },
    }];

    const rows = getInstallmentRows(contracts, '2026-12-18');
    const currentRows = getCurrentInstallmentRows(rows);

    assert.equal(currentRows.length, 1);
    assert.equal(currentRows[0].installment, 2);
    assert.equal(currentRows[0].dueStatus, 'Overdue');
    assert.equal(currentRows[0].lateDays, 8);
    assert.equal(currentRows[0].penalty, 8);
    assert.equal(currentRows[0].remainingDue, 118);
});

test('adds Non-Compliance charges to the monthly repayment due', () => {
    const rows = getInstallmentRows([{
        _id: 'contract-non-compliance',
        paymentSchedule: {
            rows: [{
                month: 1,
                dueDate: '2026-12-30',
                principal: 100,
                interest: 10,
                customerPaid: 0,
                otherCharges: [
                    { amount: 5, reason: 'System fee' },
                    { amount: 12.5, reason: 'Non-Compliance', category: 'nonCompliance' },
                ],
            }],
        },
    }], '2026-12-20');

    assert.equal(rows[0].totalDue, 127.5);
    assert.equal(rows[0].remainingDue, 127.5);
});

test('returns every unpaid installment when no date range is selected', () => {
    const contracts = [{
        _id: 'contract-2',
        paymentSchedule: {
            rows: [
                { month: 1, dueDate: '2026-12-01', principal: 100, interest: 0, customerPaid: 100 },
                { month: 2, dueDate: '2026-12-10', principal: 100, interest: 0, customerPaid: 100 },
                { month: 3, dueDate: '2026-12-20', principal: 100, interest: 0, customerPaid: 0 },
                { month: 4, dueDate: '2026-12-30', principal: 100, interest: 0, customerPaid: 0 },
            ],
        },
    }];

    const unpaidRows = getUnpaidInstallmentRows(contracts, { today: '2026-12-18' });

    assert.deepEqual(unpaidRows.map((item) => item.installment), [3, 4]);
    assert.deepEqual(unpaidRows.map((item) => item.remainingDue), [100, 100]);
});

test('filters unpaid installments by days until due, due today, and overdue', () => {
    const rows = [
        { daysFromDue: 3, lateDays: 0, remainingDue: 100 },
        { daysFromDue: 1, lateDays: 0, remainingDue: 100 },
        { daysFromDue: 0, lateDays: 0, remainingDue: 100 },
        { daysFromDue: -2, lateDays: 2, remainingDue: 100 },
    ];

    assert.deepEqual(filterInstallmentRowsByDueStatus(rows, 'due3'), [rows[0]]);
    assert.deepEqual(filterInstallmentRowsByDueStatus(rows, 'due1'), [rows[1]]);
    assert.deepEqual(filterInstallmentRowsByDueStatus(rows, 'today'), [rows[2]]);
    assert.deepEqual(filterInstallmentRowsByDueStatus(rows, 'overdue'), [rows[3]]);
    assert.equal(filterInstallmentRowsByDueStatus(rows).length, 4);
});

test('filters contracts by lifecycle and redemption type', () => {
    const contracts = [
        { _id: 'activated', status: 'activated' },
        { _id: 'pending-redeem', status: 'pending_redeem', redemption: { type: 'Redeem' } },
        { _id: 'redeemed', status: 'redeemed', redemption: { type: 'Redeem' } },
        { _id: 'renewed', status: 'redeemed', redemption: { type: 'Renew' } },
    ];

    assert.deepEqual(filterInstallmentContractsByStatus(contracts, 'activated').map(({ _id }) => _id), ['activated']);
    assert.deepEqual(filterInstallmentContractsByStatus(contracts, 'redeem').map(({ _id }) => _id), ['pending-redeem', 'redeemed', 'renewed']);
    assert.deepEqual(filterInstallmentContractsByStatus(contracts, 'loah').map(({ _id }) => _id), ['pending-redeem', 'redeemed']);
    assert.deepEqual(filterInstallmentContractsByStatus(contracts, 'payoff').map(({ _id }) => _id), ['renewed']);
    assert.equal(filterInstallmentContractsByStatus(contracts, 'all').length, contracts.length);
});

test('classifies paid-off schedules and filters by payment type and payment status', () => {
    const contracts = [{
        _id: 'contract-3',
        paymentSchedule: {
            rows: [
                {
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                    payments: [{ status: 'Paid', kind: 'installment', date: '2026-12-19' }],
                },
                { month: 2, dueDate: '2026-12-25', principal: 100, interest: 0, customerPaid: 0 },
                {
                    month: 3,
                    dueDate: '2026-12-30',
                    principal: 100,
                    interest: 0,
                    customerPaid: 0,
                    payments: [{
                        status: 'Paid',
                        kind: 'payoff',
                        date: '2026-12-30',
                        allocations: [{ month: 3, amount: 100 }, { month: 4, amount: 100 }],
                    }],
                },
                { month: 4, dueDate: '2027-01-05', principal: 100, interest: 0, customerPaid: 0 },
            ],
        },
    }];

    const rows = getInstallmentReportRows(contracts, { today: '2026-11-18' });

    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'payoff').map((item) => item.installment), [3, 4]);
    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'principal').map((item) => item.installment), [1, 2]);
    assert.deepEqual(filterInstallmentRowsByPaymentStatus(rows, 'paid').map((item) => item.installment), [1, 3, 4]);
    assert.deepEqual(filterInstallmentRowsByPaymentStatus(rows, 'unpaid').map((item) => item.installment), [2]);
    assert.equal(rows.find((item) => item.installment === 4).dueStatus, 'Paid off');
});

test('requires a paid date and customer payment, and classifies the final installment as payoff', () => {
    const contracts = [{
        _id: 'contract-4',
        paymentSchedule: {
            termMonths: 3,
            rows: [
                {
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                },
                {
                    month: 2,
                    dueDate: '2026-12-25',
                    principal: 100,
                    interest: 0,
                    customerPaid: 0,
                    paidDate: '2026-12-24',
                },
                {
                    month: 3,
                    dueDate: '2026-12-30',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                    payments: [{
                        status: 'Paid',
                        kind: 'installment',
                        date: '2026-12-30',
                    }],
                },
            ],
        },
    }];

    const rows = getInstallmentReportRows(contracts, { today: '2026-12-18' });

    assert.deepEqual(filterInstallmentRowsByPaymentStatus(rows, 'paid').map((item) => item.installment), [3]);
    assert.deepEqual(filterInstallmentRowsByPaymentStatus(rows, 'unpaid').map((item) => item.installment), [1, 2]);
    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'principal').map((item) => item.installment), [1, 2]);
    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'payoff').map((item) => item.installment), [3]);
});

test('matches the repayment schedule auto-waive days and amount', () => {
    const contracts = [{
        _id: 'contract-5',
        dailyPenaltyAmount: 2,
        paymentSchedule: {
            rows: [{
                month: 1,
                dueDate: '2026-12-20',
                principal: 100,
                interest: 0,
                customerPaid: 100,
                penaltyWaivedDays: 1,
                payments: [{
                    status: 'Paid',
                    kind: 'installment',
                    date: '2026-12-20',
                    checkedDate: '2026-12-22',
                }],
            }],
        },
    }];

    const [row] = getInstallmentReportRows(contracts, { today: '2026-12-20' });

    assert.equal(row.waiveDays, 2);
    assert.equal(row.waiveAmount, 4);
});

test('only counts auto-waive days after the installment due date', () => {
    const contracts = [
        {
            _id: 'early-payment',
            dailyPenaltyAmount: 1,
            paymentSchedule: {
                rows: [{
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                    payments: [{
                        status: 'Paid',
                        kind: 'installment',
                        date: '2026-12-01',
                        checkedDate: '2026-12-20',
                    }],
                }],
            },
        },
        {
            _id: 'late-payment',
            dailyPenaltyAmount: 1,
            paymentSchedule: {
                rows: [{
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                    payments: [{
                        status: 'Paid',
                        kind: 'installment',
                        date: '2026-12-21',
                        checkedDate: '2026-12-22',
                    }],
                }],
            },
        },
    ];

    const rows = getInstallmentReportRows(contracts, { today: '2026-12-22' });

    assert.equal(rows[0].waiveDays, 0);
    assert.equal(rows[1].waiveDays, 1);
});

test('keeps comments attached to their installment month', () => {
    const contracts = [{
        _id: 'contract-6',
        comments: [
            { text: 'Contract-wide comment', createdAt: '2026-12-10' },
            { text: 'Second month comment', createdAt: '2027-01-11' },
        ],
        paymentSchedule: {
            rows: [
                {
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    payments: [{
                        status: 'Paid',
                        kind: 'installment',
                        date: '2026-12-19',
                        comment: 'Payment form note',
                    }],
                },
                { month: 2, dueDate: '2027-01-25', principal: 100, interest: 0 },
                { month: 3, dueDate: '2027-02-25', principal: 100, interest: 0 },
            ],
        },
    }];

    const rows = getInstallmentReportRows(contracts, { today: '2026-12-18' });

    assert.deepEqual(rows.map((item) => item.comment), [
        'Contract-wide comment',
        'Second month comment',
        '',
    ]);
});

test('filters payoff rows by explicit allocations and the final installment', () => {
    const contracts = [{
        _id: 'contract-7',
        paymentSchedule: {
            rows: [
                {
                    month: 1,
                    dueDate: '2026-12-20',
                    principal: 100,
                    interest: 0,
                    customerPaid: 100,
                    paidDate: '2026-12-19',
                },
                {
                    month: 2,
                    dueDate: '2026-12-25',
                    principal: 100,
                    interest: 0,
                    customerPaid: 0,
                    payments: [{
                        status: 'Paid',
                        kind: 'payoff',
                        date: '2026-12-25',
                        allocations: [{ month: 2, amount: 100 }],
                    }],
                },
                { month: 3, dueDate: '2027-01-25', principal: 100, interest: 0 },
                { month: 4, dueDate: '2027-02-25', principal: 100, interest: 0 },
            ],
        },
    }];

    const rows = getInstallmentReportRows(contracts, { today: '2026-12-18' });

    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'payoff').map((item) => item.installment), [2, 4]);
    assert.deepEqual(filterInstallmentRowsByPaymentType(rows, 'principal').map((item) => item.installment), [1, 3]);
});

test('sorts installment rows by due status priority with longest overdue first and furthest upcoming last', () => {
    const sorted = sortInstallmentRowsByDueStatus([
        { id: 'paid', dueStatus: 'Paid', lateDays: 0, dueDay: 90, contract: { contractNumber: 'C-5' } },
        { id: 'upcoming-far', dueStatus: 'Upcoming', lateDays: 0, dueDay: 115, contract: { contractNumber: 'C-4' } },
        { id: 'overdue-short', dueStatus: 'Overdue', lateDays: 2, dueDay: 98, contract: { contractNumber: 'C-2' } },
        { id: 'pending', dueStatus: 'Pending Paid', lateDays: 0, dueDay: 99, contract: { contractNumber: 'C-6' } },
        { id: 'today', dueStatus: 'Due Today', lateDays: 0, dueDay: 100, contract: { contractNumber: 'C-3' } },
        { id: 'upcoming-soon', dueStatus: 'Upcoming', lateDays: 0, dueDay: 102, contract: { contractNumber: 'C-7' } },
        { id: 'overdue-long', dueStatus: 'Overdue', lateDays: 10, dueDay: 90, contract: { contractNumber: 'C-1' } },
    ]);

    assert.deepEqual(sorted.map((item) => item.id), [
        'overdue-long',
        'overdue-short',
        'today',
        'upcoming-soon',
        'upcoming-far',
        'pending',
        'paid',
    ]);
});
