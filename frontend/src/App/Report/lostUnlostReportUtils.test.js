import assert from 'node:assert/strict';
import test from 'node:test';
import {
    filterLostUnlostRows,
    getLostUnlostRows,
    summarizeLostUnlostRows,
} from './lostUnlostReportUtils.js';

const makeContract = () => ({
    _id: 'contract-1',
    contractNumber: '1001',
    status: 'redeemed',
    disbursement: { date: '2026-01-02' },
    data: {
        nameEn: 'Customer One',
        phones: ['012345678', '098765432'],
        deviceModel: 'Model X',
        modelNumber: 'MX-1',
        capacity: '128GB',
    },
    paymentSchedule: {
        lastDueDate: '2026-04-10',
        rows: [
            {
                month: 1,
                principal: 100,
                interest: 10,
                dueDate: '2026-02-10',
                customerPaid: 110,
                paidDate: '2026-01-05',
                payments: [{
                    paymentAmount: 110,
                    penaltyAmount: 0,
                    date: '2026-01-04',
                    checkedDate: '2026-01-05',
                    status: 'Paid',
                }],
            },
            {
                month: 2,
                principal: 100,
                interest: 10,
                dueDate: '2026-03-10',
                customerPaid: 110,
                paidDate: '2026-01-20',
                payments: [{
                    kind: 'payoff',
                    paymentAmount: 220,
                    allocations: [{ month: 2, amount: 110 }, { month: 3, amount: 110 }],
                    date: '2026-01-19',
                    checkedDate: '2026-01-20',
                    status: 'Paid',
                }],
            },
            {
                month: 3,
                principal: 100,
                interest: 10,
                dueDate: '2026-04-10',
                customerPaid: 110,
                paidDate: '2026-01-20',
            },
        ],
    },
    lostModeHistory: [
        { date: '2026-01-10', time: '10:00 AM', createdAt: '2026-01-10T10:00:00Z' },
        { date: '2026-02-01', time: '10:00 AM', createdAt: '2026-02-01T10:00:00Z' },
    ],
    unlostModeHistory: [
        { date: '2026-01-22', time: '10:00 AM', createdAt: '2026-01-22T10:00:00Z' },
    ],
});

test('uses saved event snapshots and falls back to as-of schedule balances for older records', () => {
    const rows = getLostUnlostRows([makeContract()]);

    assert.deepEqual(rows.map(({ eventType, eventDate, principalAmount, interestAmount }) => (
        [eventType, eventDate, principalAmount, interestAmount]
    )), [
        ['lost', '2026-01-10', 200, 20],
        ['unlost', '2026-01-22', 0, 0],
        ['lost', '2026-02-01', 0, 0],
    ]);
    assert.equal(rows[0].daysLate, 0);
    assert.equal(rows[0].lostStatus, 1);
    assert.equal(rows[1].unlostStatus, 1);
    assert.equal(rows[1].customerName, 'Customer One');
    assert.equal(rows[1].phoneNumber, '012345678, 098765432');
    assert.equal(rows[1].pawnDate, '2026-01-02');
    assert.equal(rows[1].assetDescription, 'System Phone:Model X MX-1 / 128GB');
});

test('uses confirmed payments only by the event date when deriving a legacy snapshot', () => {
    const contract = makeContract();
    contract.unlostModeHistory = [];
    contract.paymentSchedule.rows[0].payments[0].checkedDate = '2026-01-15';
    const row = getLostUnlostRows([contract])
        .find((item) => item.eventDate === '2026-01-10');

    assert.equal(row.principalAmount, 300);
    assert.equal(row.interestAmount, 30);
    assert.equal(row.daysLate, 0);
});

test('reads overdue days and financial snapshots captured at Lost and Unlost time', () => {
    const contract = makeContract();
    contract.lostModeHistory = [{ date: '07-12-2026', time: '11:00 AM' }];
    contract.unlostModeHistory = [{ date: '07-12-2026', time: '10:00 AM' }];
    contract.lostModeHistory[0].reason = 'Could not contact customer';
    contract.lostModeHistory[0].lateDays = 12;
    contract.lostModeHistory[0].principalAmount = 125;
    contract.lostModeHistory[0].interestAmount = 25;
    contract.unlostModeHistory[0].reason = 'Customer paid';
    contract.unlostModeHistory[0].lateDays = 13;
    contract.unlostModeHistory[0].principalAmount = 100;
    contract.unlostModeHistory[0].interestAmount = 20;
    const rows = getLostUnlostRows([contract]);

    assert.deepEqual(rows.map(({ eventType, reason, daysLate, principalAmount, interestAmount }) => (
        [eventType, reason, daysLate, principalAmount, interestAmount]
    )), [
        ['unlost', 'Customer paid', 13, 100, 20],
        ['lost', 'Could not contact customer', 12, 125, 25],
    ]);
});

test('sorts Lost and Unlost events by time within the same date', () => {
    const contract = makeContract();
    contract.lostModeHistory = [
        { date: '07-12-2026', time: '12:00 PM' },
        { date: '07-12-2026', time: '12:00 AM' },
    ];
    contract.unlostModeHistory = [
        { date: '07-12-2026', time: '11:00 AM' },
        { date: '07-12-2026', time: '01:00 PM' },
    ];

    const rows = getLostUnlostRows([contract]);

    assert.deepEqual(rows.map(({ eventType, eventTime }) => [eventType, eventTime]), [
        ['lost', 0],
        ['unlost', 660],
        ['lost', 720],
        ['unlost', 780],
    ]);
});

test('filters rows by inclusive event-date range', () => {
    const rows = getLostUnlostRows([makeContract()]);

    assert.deepEqual(filterLostUnlostRows(rows, {
        fromDate: '2026-01-15',
        toDate: '2026-02-01',
    }).map(({ eventDate }) => eventDate), ['2026-01-22', '2026-02-01']);
});

test('summarizes Lost and Unlost counts and outstanding amounts independently', () => {
    assert.deepEqual(summarizeLostUnlostRows([
        { eventType: 'lost', principalAmount: 125.25, daysLate: 5 },
        { eventType: 'unlost', principalAmount: 100, daysLate: 2 },
        { eventType: 'lost', principalAmount: 0.1, daysLate: 0 },
    ]), {
        lostCount: 2,
        lostAmount: 125.35,
        unlostCount: 1,
        unlostAmount: 100,
        daysLateTotal: 7,
        totalCount: 3,
    });
});
