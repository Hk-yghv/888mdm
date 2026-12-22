import test from 'node:test';
import assert from 'node:assert/strict';
import { getReceiptAmounts, getReceiptDetails } from './receiptDetails.js';

test('maps installment receipt data and classifies Cash and regular Paid', () => {
    const details = getReceiptDetails({
        contract: {
            contractNumber: '1',
            data: { nameEn: 'Customer', product: 'Phone' },
        },
        row: { principal: 20, interest: 3 },
        payment: {
            orReceipt: 'OR-1',
            paymentAmount: 25,
            penaltyAmount: 2,
            paymentMethod: 'Cash',
            status: 'Paid',
            comment: 'Customer paid',
        },
    });

    assert.equal(details.customerName, 'Customer');
    assert.equal(details.contractNumber, 'HV-HQ-0000001');
    assert.equal(details.product, 'Phone');
    assert.equal(details.paymentMethod, 'Cash');
    assert.deepEqual(details.amounts, { principal: 20, interest: 3, penalty: 2, systemFee: 0, other: 0, total: 25 });
    assert.equal(details.isCash, true);
    assert.equal(details.isBank, false);
    assert.equal(details.penaltyReason, 'Late payment penalty');
    assert.equal(details.isPaid, true);
    assert.equal(details.isPaidOff, false);
});

test('classifies bank payment and payoff without checking the continuation box', () => {
    const details = getReceiptDetails({
        contract: {},
        row: { principal: 100, interest: 5 },
        payment: { paymentMethod: 'ABA Bank', status: 'Paid', kind: 'payoff' },
    });

    assert.equal(details.isBank, true);
    assert.equal(details.isPaid, false);
    assert.equal(details.isPaidOff, true);
});

test('sums principal and interest across all installments allocated to a payoff receipt', () => {
    const receipt = {
        contract: {
            paymentSchedule: {
                rows: [
                    { month: 1, principal: 100, interest: 10, customerPaid: 110 },
                    { month: 2, principal: 100, interest: 10, customerPaid: 110 },
                    { month: 3, principal: 100, interest: 8, customerPaid: 113 },
                    { month: 4, principal: 100, interest: 7, customerPaid: 109 },
                ],
            },
        },
        row: { month: 3, principal: 100, interest: 8 },
        payment: {
            kind: 'payoff',
            status: 'Paid',
            paymentAmount: 222,
            allocations: [
                { month: 3, amount: 113 },
                { month: 4, amount: 109 },
            ],
        },
    };
    const amounts = getReceiptAmounts(receipt);
    const details = getReceiptDetails(receipt);

    assert.deepEqual(amounts, { principal: 200, interest: 15, penalty: 7, systemFee: 0, other: 0, total: 222 });
    assert.deepEqual(details.amountBreakdown, {
        principal: [100, 100],
        interest: [8, 7],
    });
});

test('sums every allocated month for a legacy Paid off receipt without a payment kind', () => {
    const amounts = getReceiptAmounts({
        contract: {
            paymentSchedule: {
                rows: [
                    { month: 1, principal: 100, interest: 8, customerPaid: 108 },
                    { month: 2, principal: 100, interest: 10, customerPaid: 110 },
                    { month: 3, principal: 100, interest: 6, customerPaid: 106 },
                ],
            },
        },
        row: { month: 1, principal: 100, interest: 8 },
        payment: {
            status: 'Paid off',
            paymentAmount: 324,
            allocations: [
                { month: 1, amount: 108 },
                { month: 2, amount: 110 },
                { month: 3, amount: 106 },
            ],
        },
    });

    assert.deepEqual(amounts, { principal: 300, interest: 24, penalty: 0, systemFee: 0, other: 0, total: 324 });
});

test('recognizes legacy Pay by Cash values including Khmer account labels', () => {
    const englishCash = getReceiptDetails({
        contract: {},
        row: {},
        payment: { payBy: 'Cash' },
    });
    const khmerCash = getReceiptDetails({
        contract: {},
        row: {},
        payment: { fromAccount: 'ទទួលជាសាច់ប្រាក់' },
    });
    const legacyBank = getReceiptDetails({
        contract: {},
        row: {},
        payment: { method: 'ABA Bank' },
    });

    assert.equal(englishCash.isCash, true);
    assert.equal(englishCash.paymentMethod, 'Cash');
    assert.equal(khmerCash.isCash, true);
    assert.equal(khmerCash.isBank, false);
    assert.equal(legacyBank.paymentMethod, 'ABA Bank');
});

test('marks Non-Compliance and routes ERASE PHONE comments to the Erased checkbox', () => {
    const details = getReceiptDetails({
        contract: {},
        row: {},
        payment: {
            kind: 'penalty',
            paymentType: 'Non-Compliance-1',
            paymentAmount: 8,
            paymentMethod: 'ABA',
            status: 'Paid',
            comment: 'ERASE PHONE',
        },
    });

    assert.equal(details.amounts.penalty, 8);
    assert.equal(details.penaltyReason, 'Non-Compliance');
    assert.equal(details.isBank, true);
    assert.equal(details.isErasedPhone, true);
    assert.equal(details.otherReason, '');
    assert.equal(details.isPaid, false);
});

test('shows schedule Non-Compliance with late penalty in the penalty total, not System Fee', () => {
    const details = getReceiptDetails({
        contract: {},
        row: {
            principal: 100,
            interest: 23,
            otherPaid: 18,
            otherCharges: [
                { amount: 10, reason: 'Extra fee', category: 'systemFee' },
                { amount: 8, reason: 'Non-Compliance', category: 'nonCompliance' },
            ],
        },
        payment: {
            paymentAmount: 145,
            penaltyAmount: 4,
            otherAmount: 18,
            systemFeeAmount: 18,
            status: 'Paid',
        },
    });

    assert.deepEqual(details.amounts, {
        principal: 100,
        interest: 23,
        penalty: 12,
        systemFee: 10,
        other: 0,
        total: 145,
    });
    assert.deepEqual(details.penaltyBreakdown, [4, 8]);
    assert.equal(details.penaltyReason, 'Late payment penalty + Non-Compliance');
});

test('splits Non-Compliance from System Fee across payoff allocations', () => {
    const amounts = getReceiptAmounts({
        contract: {
            paymentSchedule: {
                rows: [{
                    month: 2,
                    principal: 100,
                    interest: 23,
                    customerPaid: 145,
                    otherPaid: 18,
                    otherCharges: [
                        { amount: 10, reason: 'Extra fee', category: 'systemFee' },
                        { amount: 8, reason: 'Non-Compliance', category: 'nonCompliance' },
                    ],
                }],
            },
        },
        row: { month: 2, principal: 100, interest: 23, otherPaid: 18 },
        payment: {
            kind: 'payoff',
            status: 'Paid',
            paymentAmount: 145,
            penaltyAmount: 4,
            otherAmount: 18,
            allocations: [{ month: 2, amount: 145, otherAmount: 18 }],
        },
    });

    assert.deepEqual(amounts, {
        principal: 100,
        interest: 23,
        penalty: 12,
        systemFee: 10,
        other: 0,
        total: 145,
    });
});

test('places other comments beside the Other checkbox and does not check payment type for penalties', () => {
    const details = getReceiptDetails({
        contract: {},
        row: {},
        payment: { kind: 'penalty', status: 'Paid', comment: 'Customer requested follow-up' },
    });

    assert.equal(details.otherReason, 'Customer requested follow-up');
    assert.equal(details.isErasedPhone, false);
    assert.equal(details.isPaid, false);
    assert.equal(getReceiptAmounts({ row: {}, payment: {} }).total, 0);
});

test('shows an unenrole extra receipt as a System Fee with its reason', () => {
    const details = getReceiptDetails({
        contract: { contractNumber: '1', data: { nameEn: 'Customer' } },
        row: {},
        payment: {
            kind: 'other',
            orReceipt: 'OR-2',
            paymentAmount: 12.5,
            otherAmount: 12.5,
            otherReason: 'Device release fee',
            status: 'Paid',
        },
    });

    assert.deepEqual(details.amounts, { principal: 0, interest: 0, penalty: 0, systemFee: 12.5, other: 0, total: 12.5 });
    assert.equal(details.systemFeeReason, 'Device release fee');
    assert.equal(details.isPaid, false);
});

test('separates schedule System Fees from principal and penalty on a single payoff receipt', () => {
    const amounts = getReceiptAmounts({
        contract: {
            paymentSchedule: {
                rows: [{
                    month: 1,
                    principal: 100,
                    interest: 10,
                    customerPaid: 125,
                    otherPaid: 15,
                }],
            },
        },
        row: { month: 1, principal: 100, interest: 10 },
        payment: {
            kind: 'payoff',
            status: 'Paid',
            paymentAmount: 125,
            otherAmount: 15,
            allocations: [{ month: 1, amount: 125, otherAmount: 15 }],
        },
    });

    assert.deepEqual(amounts, { principal: 100, interest: 10, penalty: 0, systemFee: 15, other: 0, total: 125 });
});

test('keeps miscellaneous Other amounts separate from System Fees', () => {
    const details = getReceiptDetails({
        contract: {},
        row: {},
        payment: {
            kind: 'other',
            paymentAmount: 7,
            systemFeeAmount: 5,
            systemFeeReason: 'System charge',
            otherMiscAmount: 2,
            status: 'Paid',
        },
    });

    assert.deepEqual(details.amounts, {
        principal: 0,
        interest: 0,
        penalty: 0,
        systemFee: 5,
        other: 2,
        total: 7,
    });
    assert.equal(details.systemFeeReason, 'System charge');
});
