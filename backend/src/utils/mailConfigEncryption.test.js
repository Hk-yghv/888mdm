import assert from 'node:assert/strict';
import test from 'node:test';
import { decryptMailConfigSecret, encryptMailConfigSecret } from './mailConfigEncryption.js';

test('encrypts Mail Config secrets at rest and decrypts them with the configured key', () => {
  const previousKey = process.env.MAIL_CONFIG_ENCRYPTION_KEY;
  process.env.MAIL_CONFIG_ENCRYPTION_KEY = 'a'.repeat(64);
  try {
    const secret = 'private-config-secret';
    const encrypted = encryptMailConfigSecret(secret);

    assert.notEqual(encrypted, secret);
    assert.equal(encrypted.includes(secret), false);
    assert.equal(decryptMailConfigSecret(encrypted), secret);
    const [version, iv, authTag, ciphertext] = encrypted.split(':');
    const tamperedCiphertext = `${ciphertext.slice(0, -2)}${ciphertext.endsWith('00') ? '01' : '00'}`;
    assert.throws(() => decryptMailConfigSecret(`${version}:${iv}:${authTag}:${tamperedCiphertext}`));
  } finally {
    if (previousKey === undefined) delete process.env.MAIL_CONFIG_ENCRYPTION_KEY;
    else process.env.MAIL_CONFIG_ENCRYPTION_KEY = previousKey;
  }
});

test('requires a dedicated 32-byte Mail Config encryption key', () => {
  const previousKey = process.env.MAIL_CONFIG_ENCRYPTION_KEY;
  delete process.env.MAIL_CONFIG_ENCRYPTION_KEY;
  try {
    assert.throws(
      () => encryptMailConfigSecret('secret'),
      (error) => error.status === 503 && error.message.includes('MAIL_CONFIG_ENCRYPTION_KEY'),
    );
  } finally {
    if (previousKey !== undefined) process.env.MAIL_CONFIG_ENCRYPTION_KEY = previousKey;
  }
});
