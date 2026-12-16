import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getInstallmentReportDetailRows,
    getCurrentMonthRange,
    summarizeInstallmentReport,
} from './installmentReportUtils.js';

const contracts = [{
    _id: 'contract-1',
    status: 'activated',
    data: {
        customerId: 'ID-1',
        nameEn: 'Customer One',
        brand: 'Brand A',
        subBrand: 'Branch A',
        subBrandId: 'sub-1',
    },
    contractNumber: 'C-1',
    disbursement: { date: '2026-01-01', dvReceipt: 'DV-1' },
    dailyPenaltyAmount: 1,
    paymentSchedule: {
        finalizedAt: '2026-01-01',
        amount: 200,
        rows: [
            {
                month: 1,
                dueDate: '2026-01-10',
                principal: 100,
                interest: 10,
                customerPaid: 110,
                paidDate: '2026-01-10',
                payments: [{
                    orReceipt: 'OR-1',
                    paymentAmount: 110,
                    paymentMethod: 'Cash',
                    submittedBy: 'Cashier',
                    checkedBy: 'Checker',
                    checkedDate: '2026-01-10',
                    status: 'Paid',
                    date: '2026-01-10',
                    recordedAt: '2026-01-10T10:00:00Z',
                }],
            },
            {
                month: 2,
                dueDate: '2026-02-10',
                principal: 100,
                interest: 8,
                customerPaid: 0,
                penaltyDays: 5,
                payments: [
                    {
                        orReceipt: 'OR-REJECTED',
                        paymentAmount: 108,
                        status: 'Rejected',
                        recordedAt: '2026-02-11T10:00:00Z',
                    },
                    {
                        orReceipt: 'OR-2',
                        paymentAmount: 50,
                        kind: 'penalty',
                        status: 'Paid',
                        paymentType: 'Non-Compliance-1',
                        paymentMethod: 'ABA',
                        submittedBy: 'Cashier',
                        checkedBy: 'Checker',
                        checkedDate: '2026-02-12',
                        recordedAt: '2026-02-12T10:00:00Z',
                    },
                ],
            },
        ],
    },
}];

test('summarizes per-subbrand totals, paid amounts, customer counts, and latest receipts', () => {
    const [summary] = summarizeInstallmentReport(contracts, {}, '2026-02-13');

    assert.equal(summary.totalCustomers, 1);
    assert.equal(summary.oldCustomers, 0);
    assert.equal(summary.activatedCustomers, 1);
    assert.equal(summary.oldActivatedCustomers, 0);
    assert.equal(summary.redeemCustomers, 0);
    assert.equal(summary.oldRedeemCustomers, 0);
    assert.equal(summary.amount, 200);
    assert.equal(summary.principalTotal, 200);
    assert.equal(summary.interestTotal, 18);
    assert.equal(summary.principalPaid, 100);
    assert.equal(summary.interestPaid, 10);
    assert.equal(summary.latePenaltyTotal, 5);
    assert.equal(summary.nonComplianceTotal, 50);
    assert.equal(summary.nonCompliancePaid, 50);
    assert.equal(summary.principalInterestLateNonComplianceTotal, 273);
    assert.equal(summary.principalInterestLateNonCompliancePaid, 160);
    assert.equal(summary.outstandingBalance, 113);
    assert.equal(summary.lastDvReceipt, 'DV-1');
    assert.equal(summary.lastOrReceipt, 'OR-2');
});

test('keeps schedule More charges in Other and includes them in the paid balance', () => {
    const contract = {
        ...contracts[0],
        paymentSchedule: {
            ...contracts[0].paymentSchedule,
            rows: [{
                month: 1,
                dueDate: '2026-02-20',
                principal: 100,
                interest: 10,
                customerPaid: 125,
                otherPaid: 15,
                otherCharges: [{ amount: 15, reason: 'Accessory fee' }],
            }],
        },
    };
    const [summary] = summarizeInstallmentReport([contract], {}, '2026-02-13');

    assert.equal(summary.otherTotal, 15);
    assert.equal(summary.otherPaid, 15);
    assert.equal(summary.principalPaid, 100);
    assert.equal(summary.interestPaid, 10);
    assert.equal(summary.principalInterestLateNonComplianceTotal, 125);
    assert.equal(summary.principalInterestLateNonCompliancePaid, 125);
    assert.equal(summary.outstandingBalance, 0);
});

test('counts customers with at least two finalized contracts as old in each status total', () => {
    const repeatContract = {
        ...contracts[0],
        _id: 'contract-2',
        status: 'redeemed',
        contractNumber: 'C-2',
        paymentSchedule: {
            ...contracts[0].paymentSchedule,
            amount: 100,
            rows: [{ month: 1, dueDate: '2026-02-20', principal: 100, interest: 0, customerPaid: 0 }],
        },
    };
    const newCustomerContract = {
        ...repeatContract,
        _id: 'contract-3',
        status: 'activated',
        contractNumber: 'C-3',
        data: { ...repeatContract.data, customerId: 'ID-2' },
    };
    const [summary] = summarizeInstallmentReport(
        [...contracts, repeatContract, newCustomerContract],
        {},
        '2026-02-13',
    );

    assert.equal(summary.totalCustomers, 2);
    assert.equal(summary.oldCustomers, 1);
    assert.equal(summary.activatedCustomers, 2);
    assert.equal(summary.oldActivatedCustomers, 1);
    assert.equal(summary.redeemCustomers, 1);
    assert.equal(summary.oldRedeemCustomers, 1);
    assert.equal(summary.principalInterestLateNonComplianceTotal, 473);
    assert.equal(summary.principalInterestLateNonCompliancePaid, 160);
});

test('defaults the date filter to the first through last day of the current month', () => {
    const range = getCurrentMonthRange(new Date('2026-12-04T06:00:00.000Z'));

    assert.equal(range.fromDate, '2026-12-01');
    assert.equal(range.toDate, '2026-12-31');
    assert.equal(range.start.getDate(), 1);
    assert.equal(range.end.getDate(), 31);
});

test('uses the correct last day for shorter months', () => {
    const range = getCurrentMonthRange(new Date('2026-02-13T06:00:00.000Z'));

    assert.equal(range.fromDate, '2026-02-01');
    assert.equal(range.toDate, '2026-02-28');
});

test('filters detail rows by due date, subbrand, and paid state, excluding rejected payments', () => {
    const filteredRows = getInstallmentReportDetailRows(contracts, {
        fromDate: '2026-02-01',
        toDate: '2026-02-28',
        subBrand: 'id:sub-1',
        status: 'unpaid',
    }, '2026-02-13');

    assert.equal(filteredRows.length, 1);
    assert.equal(filteredRows[0].payment.orReceipt, 'OR-2');
    assert.equal(filteredRows[0].dueStatus, 'Overdue');
    assert.equal(
        getInstallmentReportDetailRows(contracts, { status: 'paid' }, '2026-02-13').length,
        1,
    );
});
