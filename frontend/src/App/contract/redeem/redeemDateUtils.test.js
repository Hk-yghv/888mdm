import assert from 'node:assert/strict';
import test from 'node:test';
import { getPaidPaymentComment, getRedeemDate } from './redeemDateUtils.js';

test('uses the confirmed Paid off check date and time ahead of the redeem request date', () => {
    const redeemDate = getRedeemDate({
        redemption: {
            requestedAt: '2026-12-01T00:00:00.000Z',
            redeemedAt: '2026-12-03T00:00:00.000Z',
        },
        paymentSchedule: {
            rows: [{
                payments: [
                    {
                        kind: 'payoff',
                        status: 'Pending Paid',
                        date: '2026-12-04',
                    },
                    {
                        kind: 'payoff',
                        status: 'Paid',
                        date: '2026-12-02',
                        checkedDate: '2026-12-05',
                        checkedTime: '02:19 PM',
                    },
                ],
            }],
        },
    });

    assert.deepEqual(redeemDate, {
        date: '2026-12-05',
        time: '02:19 PM',
    });
});

test('falls back to the redeem request date when there is no confirmed Paid off', () => {
    const redeemDate = getRedeemDate({
        redemption: {
            requestedAt: '2026-12-01T00:00:00.000Z',
        },
        paymentSchedule: {
            rows: [{
                payments: [{
                    kind: 'payoff',
                    status: 'Pending Paid',
                    date: '2026-12-04',
                }],
            }],
        },
    });

    assert.deepEqual(redeemDate, {
        date: '2026-12-01T00:00:00.000Z',
        time: '',
    });
});

test('uses the confirmed PaidOff comment instead of contract comments', () => {
    assert.equal(getPaidPaymentComment({
        comments: [{ text: 'Contract comment' }],
        paymentSchedule: {
            rows: [{
                payments: [
                    { status: 'Paid', comment: 'Installment comment', date: '2026-12-01' },
                    { status: 'Paid', kind: 'payoff', comment: 'PaidOff comment', date: '2026-12-02' },
                    { status: 'Pending Paid', kind: 'payoff', comment: 'Unconfirmed comment', date: '2026-12-03' },
                ],
            }],
        },
    }), 'PaidOff comment');
});

test('falls back to the latest confirmed Paid comment when there is no PaidOff comment', () => {
    assert.equal(getPaidPaymentComment({
        paymentSchedule: {
            rows: [
                { payments: [{ status: 'Paid', comment: 'Earlier comment', date: '2026-12-01' }] },
                { payments: [{ status: 'Paid', comment: 'Latest comment', date: '2026-12-02' }] },
            ],
        },
    }), 'Latest comment');
    assert.equal(getPaidPaymentComment({
        paymentSchedule: {
            rows: [{ payments: [{ status: 'Pending Paid', comment: 'Pending comment' }] }],
        },
    }), '');
});
