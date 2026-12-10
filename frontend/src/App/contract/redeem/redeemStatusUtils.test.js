import assert from 'node:assert/strict';
import test from 'node:test';
import { getRedeemStatus } from './redeemStatusUtils.js';

test('shows Renew requests as Pending until the request is confirmed', () => {
    assert.equal(getRedeemStatus({
        status: 'pending_redeem',
        redemption: { type: 'Renew' },
    }), 'Pending');
});

test('shows Renew only after the request reaches redeemed status', () => {
    assert.equal(getRedeemStatus({
        status: 'redeemed',
        redemption: { type: 'Renew' },
    }), 'Renew');
});

test('keeps ordinary pending and confirmed Redeem statuses', () => {
    assert.equal(getRedeemStatus({ status: 'pending_redeem' }), 'Pending');
    assert.equal(getRedeemStatus({ status: 'redeemed', redemption: { type: 'Redeem' } }), 'Redeem');
});
