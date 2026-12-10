import assert from 'node:assert/strict';
import test from 'node:test';
import { getRedeemDate } from './redeemDateUtils.js';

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
