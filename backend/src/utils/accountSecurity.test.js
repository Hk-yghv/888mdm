import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addOneMonth,
  buildUpdatedTrustedDevices,
  encryptTwoFactorCode,
  getAccountOnlineStatus,
  getAccountTelegramChatIds,
  getActiveTwoFactorOtp,
  hasValidTrustedDevice,
  normalizeTelegramChatIds,
  readProfileImageData,
} from './accountSecurity.js';

test('normalizes multiple Telegram IDs without capping at two', () => {
  const result = normalizeTelegramChatIds(['1001', '-1002', '1003', '1001', ''], '', true);
  assert.deepEqual(result, {
    telegramChatIds: ['1001', '-1002', '1003'],
    telegramChatId: '1001',
  });

  assert.deepEqual(getAccountTelegramChatIds({ telegramChatId: '999' }), ['999']);
  assert.deepEqual(
    getAccountTelegramChatIds({ telegramChatId: '999', telegramChatIds: ['111', '222', '333'] }),
    ['111', '222', '333'],
  );

  assert.throws(() => normalizeTelegramChatIds([], '', true), { status: 400 });
  assert.throws(() => normalizeTelegramChatIds(['abc'], '', false), { status: 400 });
});

test('encrypts and exposes unexpired active OTPs and hides expired ones', () => {
  const previousSecret = process.env.ACCOUNT_SESSION_SECRET;
  process.env.ACCOUNT_SESSION_SECRET = '0123456789abcdef0123456789abcdef';
  try {
    const encrypted = encryptTwoFactorCode('482910');
    const now = Date.UTC(2026, 11, 25, 10, 0, 0);

    const active = getActiveTwoFactorOtp({
      twoFactorEnabled: true,
      twoFactorCodeEncrypted: encrypted,
      twoFactorExpiresAt: new Date(now + 120_000),
      twoFactorAttempts: 0,
    }, now);
    assert.deepEqual(active, {
      code: '482910',
      expiresAt: new Date(now + 120_000).toISOString(),
    });

    assert.equal(getActiveTwoFactorOtp({
      twoFactorEnabled: true,
      twoFactorCodeEncrypted: encrypted,
      twoFactorExpiresAt: new Date(now - 1000),
      twoFactorAttempts: 0,
    }, now), null);

    assert.equal(getActiveTwoFactorOtp({
      twoFactorEnabled: true,
      twoFactorCodeEncrypted: encrypted,
      twoFactorExpiresAt: new Date(now + 120_000),
      twoFactorAttempts: 5,
    }, now), null);
  } finally {
    if (previousSecret === undefined) delete process.env.ACCOUNT_SESSION_SECRET;
    else process.env.ACCOUNT_SESSION_SECRET = previousSecret;
  }
});

test('computes online device count and status bounded by maxDeviceSessions', () => {
  const now = Date.UTC(2026, 11, 25, 10, 0, 0);
  const status = getAccountOnlineStatus({
    maxDeviceSessions: 2,
    authVersion: 3,
    activeSessions: [
      { sessionId: 'stale-version', authVersion: 2, createdAt: new Date(now - 10_000), lastSeenAt: new Date(now - 10_000), expiresAt: new Date(now + 60_000) },
      { sessionId: 'old-device', authVersion: 3, createdAt: new Date(now - 300_000), lastSeenAt: new Date(now - 300_000), expiresAt: new Date(now + 60_000) },
      { sessionId: 'live-1', authVersion: 3, createdAt: new Date(now - 120_000), lastSeenAt: new Date(now - 20_000), expiresAt: new Date(now + 60_000) },
      { sessionId: 'live-2', authVersion: 3, createdAt: new Date(now - 60_000), lastSeenAt: new Date(now - 10_000), expiresAt: new Date(now + 60_000) },
    ],
  }, now);

  assert.deepEqual(status, {
    maxDeviceSessions: 2,
    onlineDeviceCount: 2,
    isOnline: true,
  });

  const offline = getAccountOnlineStatus({
    maxDeviceSessions: 3,
    authVersion: 1,
    activeSessions: [
      { sessionId: 'idle', authVersion: 1, createdAt: new Date(now - 500_000), lastSeenAt: new Date(now - 200_000), expiresAt: new Date(now + 60_000) },
    ],
  }, now);
  assert.deepEqual(offline, {
    maxDeviceSessions: 3,
    onlineDeviceCount: 0,
    isOnline: false,
  });
});

test('trusts a remembered device for exactly one calendar month and expires afterward', () => {
  const deviceToken = 'device-secret-token-value-123456';
  const trustedAt = new Date(Date.UTC(2026, 0, 31, 8, 30, 0));
  const updated = buildUpdatedTrustedDevices([], deviceToken, trustedAt);

  assert.equal(updated.length, 1);
  assert.equal(updated[0].expiresAt.toISOString(), addOneMonth(trustedAt).toISOString());
  assert.equal(updated[0].expiresAt.toISOString(), '2026-02-28T08:30:00.000Z');

  assert.equal(
    hasValidTrustedDevice({ trustedDevices: updated }, deviceToken, Date.UTC(2026, 1, 28, 8, 29, 59)),
    true,
  );
  assert.equal(
    hasValidTrustedDevice({ trustedDevices: updated }, deviceToken, Date.UTC(2026, 1, 28, 8, 30, 1)),
    false,
  );
  assert.equal(
    hasValidTrustedDevice({ trustedDevices: updated }, 'other-device-token-value-123456', Date.UTC(2026, 1, 10)),
    false,
  );
});

test('validates profile image data URIs and rejects invalid image payloads', () => {
  const validPngBase64 = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]).toString('base64');
  const validUri = `data:image/png;base64,${validPngBase64}`;

  assert.equal(readProfileImageData(''), '');
  assert.equal(readProfileImageData(validUri), validUri);
  assert.throws(() => readProfileImageData('not-an-image'), { status: 400 });
  assert.throws(() => readProfileImageData('data:image/png;base64,ZmFrZQ=='), { status: 400 });
});
