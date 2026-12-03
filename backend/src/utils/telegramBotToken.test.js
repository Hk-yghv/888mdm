import test from 'node:test';
import assert from 'node:assert/strict';
import { decryptTelegramBotToken, encryptTelegramBotToken } from './telegramBotToken.js';

test('encrypts Bot tokens at rest and decrypts them with the configured key', () => {
  const previousKey = process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
  process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = 'a'.repeat(64);
  try {
    const token = '123456:example-test-token';
    const encrypted = encryptTelegramBotToken(token);

    assert.notEqual(encrypted, token);
    assert.equal(encrypted.includes(token), false);
    assert.equal(decryptTelegramBotToken(encrypted), token);
  } finally {
    if (previousKey === undefined) delete process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
    else process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = previousKey;
  }
});

test('rejects token encryption when the encryption key is missing or malformed', () => {
  const previousKey = process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
  delete process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
  try {
    assert.throws(
      () => encryptTelegramBotToken('123456:example-test-token'),
      /TELEGRAM_TOKEN_ENCRYPTION_KEY must be configured/,
    );
  } finally {
    if (previousKey === undefined) delete process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY;
    else process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY = previousKey;
  }
});
