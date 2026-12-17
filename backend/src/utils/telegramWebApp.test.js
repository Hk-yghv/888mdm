import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { verifyTelegramWebAppInitData } from './telegramWebApp.js';

const botToken = 'test-telegram-bot-token';

function createInitData(user, authDate) {
  const params = new URLSearchParams({
    auth_date: String(authDate),
    query_id: 'AAEAAExample',
    user: JSON.stringify(user),
  });
  const checkString = [...params.entries()]
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  params.set('hash', createHmac('sha256', secretKey).update(checkString).digest('hex'));
  return params.toString();
}

test('verifies fresh Telegram Mini App init data and returns the Telegram user id as a string', () => {
  const now = Date.UTC(2026, 11, 17, 2, 0, 0);
  const initData = createInitData({ id: 123456, first_name: 'Customer' }, Math.floor(now / 1000));

  assert.deepEqual(verifyTelegramWebAppInitData(initData, botToken, { now }), {
    id: '123456',
    first_name: 'Customer',
  });
});

test('rejects tampered, expired, and invalid-user Telegram init data', () => {
  const now = Date.UTC(2026, 11, 17, 2, 0, 0);
  const freshData = createInitData({ id: 123456 }, Math.floor(now / 1000));
  const expiredData = createInitData({ id: 123456 }, Math.floor(now / 1000) - 601);
  const invalidUserData = createInitData({ id: 'not-a-number' }, Math.floor(now / 1000));

  assert.equal(verifyTelegramWebAppInitData(`${freshData}&first_name=Changed`, botToken, { now }), null);
  assert.equal(verifyTelegramWebAppInitData(expiredData, botToken, { now }), null);
  assert.equal(verifyTelegramWebAppInitData(invalidUserData, botToken, { now }), null);
  assert.equal(verifyTelegramWebAppInitData(freshData, 'wrong-bot-token', { now }), null);
});
