import test from 'node:test';
import assert from 'node:assert/strict';
import {
    filterStockPawnRows,
    getStockPawnRows,
    summarizeStockPawnRows,
} from './stockPawnReportUtils.js';

const contracts = [
    {
        _id: 'new',
        status: 'activated',
        contractNumber: '1002',
        disbursement: { date: '2026-03-02' },
        data: {
            nameEn: 'New Customer',
            principal: '2%',
            interestRate: '3%',
            pawnPrice: '$200',
            term: '6 Months',
        },
        paymentSchedule: {
            finalizedAt: '2026-03-02T00:00:00Z',
            principalInstallmentRate: 2,
            interestRate: 3,
            lastDueDate: '2026-09-02',
            rows: [],
        },
    },
    {
        _id: 'renewed',
        status: 'redeemed',
        contractNumber: '1001',
        disbursement: { date: '2026-02-01' },
        data: { nameEn: 'Returning Customer', pawnPrice: 300, term: '12 Months' },
        paymentSchedule: {
            finalizedAt: '2026-02-01T00:00:00Z',
            rows: [{ dueDate: '2027-02-01' }],
        },
        redemption: { status: 'Renew' },
    },
    {
        _id: 'not-activated',
        status: 'pending_schedule',
        paymentSchedule: { finalizedAt: '2026-03-01T00:00:00Z' },
    },
];

test('builds stock pawn rows from activated and renewed contracts', () => {
    const rows = getStockPawnRows(contracts);

    assert.deepEqual(rows.map(({ id }) => id), ['renewed', 'new']);
    assert.equal(rows[1].customerName, 'New Customer');
    assert.equal(rows[1].pawnDate, '2026-03-02');
    assert.equal(rows[1].maturityDate, '2026-09-02');
    assert.equal(rows[1].serviceRate, 2);
    assert.equal(rows[1].interestRate, 3);
    assert.equal(rows[1].pawnPrice, 200);
    assert.equal(rows[1].isRenewed, false);
    assert.equal(rows[0].maturityDate, '2027-02-01');
    assert.equal(rows[0].isRenewed, true);
});

test('marks the next contract as Renew when the same customer receives a new Customer ID', () => {
    const rows = getStockPawnRows([
        {
            _id: 'prior-renew',
            status: 'redeemed',
            createdAt: '2026-01-01T00:00:00Z',
            contractNumber: '1001',
            disbursement: { date: '2026-01-01' },
            data: { customerId: 'CUS-001', nameEn: 'Returning Customer', pawnPrice: 300 },
            paymentSchedule: { finalizedAt: '2026-01-01T00:00:00Z', rows: [] },
            redemption: {
                type: 'Renew',
                requestedAt: '2026-03-01T00:00:00Z',
            },
        },
        {
            _id: 'renewed-contract',
            status: 'activated',
            createdAt: '2026-03-02T00:00:00Z',
            contractNumber: '1002',
            disbursement: { date: '2026-03-02' },
            data: { customerId: 'CUS-NEW-001', nameEn: 'Returning Customer', pawnPrice: 450 },
            paymentSchedule: { finalizedAt: '2026-03-02T00:00:00Z', rows: [] },
        },
        {
            _id: 'unrelated-contract',
            status: 'activated',
            createdAt: '2026-03-03T00:00:00Z',
            contractNumber: '1003',
            disbursement: { date: '2026-03-03' },
            data: { customerId: 'CUS-002', nameEn: 'New Customer', pawnPrice: 200 },
            paymentSchedule: { finalizedAt: '2026-03-03T00:00:00Z', rows: [] },
        },
    ]);

    const renewedContract = rows.find(({ id }) => id === 'renewed-contract');
    const unrelatedContract = rows.find(({ id }) => id === 'unrelated-contract');
    assert.equal(renewedContract.isRenewed, true);
    assert.equal(unrelatedContract.isRenewed, false);
});

test('does not pair a same-name customer when both ID number and phone conflict', () => {
    const rows = getStockPawnRows([
        {
            _id: 'prior-renew',
            status: 'redeemed',
            createdAt: '2026-01-01T00:00:00Z',
            disbursement: { date: '2026-01-01' },
            data: {
                customerId: 'CUS-001',
                idNumber: 'ID-111',
                nameEn: 'Same Name',
                phones: ['010111111'],
            },
            paymentSchedule: { finalizedAt: '2026-01-01T00:00:00Z', rows: [] },
            redemption: { type: 'Renew', requestedAt: '2026-03-01T00:00:00Z' },
        },
        {
            _id: 'different-customer',
            status: 'activated',
            createdAt: '2026-03-02T00:00:00Z',
            disbursement: { date: '2026-03-02' },
            data: {
                customerId: 'CUS-002',
                idNumber: 'ID-222',
                nameEn: 'Same Name',
                phones: ['010222222'],
            },
            paymentSchedule: { finalizedAt: '2026-03-02T00:00:00Z', rows: [] },
        },
    ]);

    assert.equal(rows.find(({ id }) => id === 'different-customer').isRenewed, false);
});

test('keeps a follow-up contract New when the prior completed contract was Redeem', () => {
    const rows = getStockPawnRows([
        {
            _id: 'prior-contract',
            status: 'redeemed',
            createdAt: '2026-01-01T00:00:00Z',
            disbursement: { date: '2026-01-01' },
            data: { customerId: 'CUS-001', nameEn: 'KHAT SOCHENDA' },
            paymentSchedule: { finalizedAt: '2026-01-01T00:00:00Z', rows: [] },
            redemption: { type: 'Redeem' },
        },
        {
            _id: 'follow-up-contract',
            status: 'activated',
            createdAt: '2026-03-02T00:00:00Z',
            disbursement: { date: '2026-03-02' },
            data: { customerId: 'CUS-NEW-001', nameEn: 'Khat Sochenda' },
            paymentSchedule: { finalizedAt: '2026-03-02T00:00:00Z', rows: [] },
        },
    ]);

    assert.equal(rows.find(({ id }) => id === 'follow-up-contract').isRenewed, false);
});

test('keeps a same-name new submission New when the prior contract was Redeem and identifiers conflict', () => {
    const rows = getStockPawnRows([
        {
            _id: 'older-redeemed-contract',
            status: 'redeemed',
            createdAt: '2026-01-01T00:00:00Z',
            redemption: { type: 'Redeem' },
            data: {
                customerId: 'CUS-001',
                idNumber: 'ID-111',
                nameEn: 'Returning Customer',
                phones: ['010111111'],
            },
        },
        {
            _id: 'later-loan',
            status: 'activated',
            createdAt: '2026-03-02T00:00:00Z',
            data: {
                customerId: 'CUS-002',
                idNumber: 'ID-222',
                nameEn: 'Returning Customer',
                phones: ['010222222'],
            },
            paymentSchedule: { finalizedAt: '2026-03-02T00:00:00Z', rows: [] },
        },
    ]);

    assert.equal(rows.find(({ id }) => id === 'later-loan').isRenewed, false);
});

test('sorts stock pawn rows by contract number numerically before pawn date', () => {
    const rows = getStockPawnRows([
        {
            ...contracts[0],
            contractNumber: '10',
            disbursement: { date: '2026-01-01' },
        },
        {
            ...contracts[1],
            contractNumber: '2',
            disbursement: { date: '2026-12-01' },
        },
    ]);

    assert.deepEqual(rows.map(({ id }) => id), ['renewed', 'new']);
});

test('summarizes new, renewed, and combined customers and pawn prices', () => {
    assert.deepEqual(summarizeStockPawnRows(getStockPawnRows(contracts)), {
        newCount: 1,
        newPawnPrice: 200,
        renewedCount: 1,
        renewedPawnPrice: 300,
        totalCount: 2,
        totalPawnPrice: 500,
    });
});

test('filters stock pawn rows by an inclusive pawn date range', () => {
    const rows = getStockPawnRows(contracts);

    assert.deepEqual(filterStockPawnRows(rows, {
        fromDate: '2026-03-01',
        toDate: '2026-03-31',
    }).map(({ id }) => id), ['new']);
    assert.deepEqual(filterStockPawnRows(rows, { fromDate: '2026-04-01' }), []);
});
