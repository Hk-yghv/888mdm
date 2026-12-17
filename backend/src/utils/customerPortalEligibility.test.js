import test from 'node:test';
import assert from 'node:assert/strict';
import { isEligibleCustomerPortalContract } from './customerPortalEligibility.js';

test('allows Activated and confirmed Redeem or Renew contracts only', () => {
  assert.equal(isEligibleCustomerPortalContract({ status: 'activated' }), true);
  assert.equal(isEligibleCustomerPortalContract({
    status: 'pending_unenrole',
    redemption: { type: 'Redeem' },
  }), true);
  assert.equal(isEligibleCustomerPortalContract({
    status: 'redeemed',
    redemption: { status: 'Renew' },
  }), true);
  assert.equal(isEligibleCustomerPortalContract({
    status: 'pending_redeem',
    redemption: { type: 'Renew' },
  }), false);
  assert.equal(isEligibleCustomerPortalContract({
    status: 'terminated',
    redemption: { type: 'Redeem' },
  }), false);
});

