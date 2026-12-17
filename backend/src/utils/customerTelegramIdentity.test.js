import test from 'node:test';
import assert from 'node:assert/strict';
import { getSavedCustomerTelegramIdentity } from './customerTelegramIdentity.js';

test('returns the first complete Telegram identity from customer contract history', () => {
  assert.deepEqual(getSavedCustomerTelegramIdentity([
    { data: { telegramUid: ' ', telegramPhone: '012345678' } },
    { data: { telegramUid: ' 123456 ', telegramPhone: ' +855 12 345 678 ' } },
    { data: { telegramUid: '654321', telegramPhone: '098765432' } },
  ]), {
    telegramUid: '123456',
    telegramPhone: '+855 12 345 678',
  });
});

test('does not return an incomplete saved Telegram identity', () => {
  assert.equal(getSavedCustomerTelegramIdentity([
    { data: { telegramUid: '123456', telegramPhone: '' } },
    { data: { telegramPhone: '012345678' } },
  ]), null);
});
