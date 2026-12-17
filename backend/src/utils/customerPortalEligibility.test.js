import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isEligibleCustomerPortalContract,
  matchesCustomerPortalTelegramLink,
} from './customerPortalEligibility.js';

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

test('matches Telegram relogin to the saved account ID and current customer phone', () => {
  const contract = {
    data: {
      telegramUid: '123456',
      telegramPhone: '+855 12 345 678',
      phones: ['012345678'],
    },
  };

  assert.equal(matchesCustomerPortalTelegramLink(contract, 123456, '012345678'), true);
  assert.equal(matchesCustomerPortalTelegramLink(contract, 654321, '012345678'), false);
  assert.equal(matchesCustomerPortalTelegramLink(contract, 123456, '098765432'), false);
  assert.equal(matchesCustomerPortalTelegramLink({
    ...contract,
    data: { ...contract.data, phones: ['098765432'] },
  }, 123456, '012345678'), false);
});

