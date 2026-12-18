import assert from 'node:assert/strict';
import test from 'node:test';
import { buildInstallmentDueReportTableModel } from './installmentDueReportExport.js';

test('builds the report export with the late-day status and aligned columns', () => {
    const model = buildInstallmentDueReportTableModel([{
        contract: {
            _id: 'contract-1',
            contractNumber: '17',
            disbursement: { date: '2026-12-01' },
            data: { nameEn: 'Customer', nameKh: 'អតិថិជន', brand: 'Brand A', subBrand: 'Model B' },
            paymentSchedule: { termMonths: 12, rows: [] },
            comments: [{ createdAt: '2026-12-15', text: 'Follow up' }],
        },
        installment: 2,
        row: { dueDate: '2026-12-10' },
        dueStatus: 'Overdue',
        lateDays: 8,
        totalDue: 118,
        principal: 100,
        interest: 10,
        penalty: 8,
    }], 'Report Customer Late');

    assert.equal(model.columns.length, 15);
    assert.equal(model.rows[0].length, model.columns.length);
    assert.equal(model.rows[0][8], 'Overdue 8 days');
    assert.equal(model.rows[0][9], 118);
    assert.equal(model.rows[0][14], 'Follow up');
});

test('formats upcoming due status with the remaining day count', () => {
    const model = buildInstallmentDueReportTableModel([{
        contract: {
            _id: 'contract-2',
            contractNumber: '18',
            paymentSchedule: { termMonths: 12, rows: [] },
        },
        installment: 3,
        row: {},
        dueStatus: 'Upcoming',
        daysFromDue: 3,
        lateDays: 0,
        totalDue: 100,
        principal: 90,
        interest: 10,
        penalty: 0,
    }], 'Report Installment');

    assert.equal(model.rows[0][8], 'Due in 3 days');
});

test('includes paid-date, customer-paid, and waive columns when requested', () => {
    const model = buildInstallmentDueReportTableModel([{
        contract: {
            contractNumber: '19',
            paymentSchedule: { termMonths: 1, rows: [] },
        },
        installment: 1,
        row: { dueDate: '2026-12-01' },
        paidDate: '2026-12-02',
        customerPaid: 90,
        waiveDays: 1,
        waiveAmount: 5,
        comment: 'Month comment',
        dueStatus: 'Paid',
        totalDue: 100,
        principal: 80,
        interest: 20,
        lateDays: 1,
        penalty: 5,
    }], 'Report Installment', { includePaymentDetails: true });

    assert.equal(model.columns.length, 18);
    assert.equal(model.rows[0].length, model.columns.length);
    assert.equal(model.columns[8], 'Paid Date');
    assert.equal(model.columns[11], 'Customer Paid');
    assert.equal(model.columns[16], 'Waive');
    assert.equal(model.rows[0][11], 90);
    assert.equal(model.rows[0][16], '1 day / $5.00');
    assert.equal(model.rows[0][17], 'Month comment');
});
