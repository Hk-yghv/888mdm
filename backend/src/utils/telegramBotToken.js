import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function getEncryptionKey() {
  const value = process.env.TELEGRAM_TOKEN_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    const error = new Error('TELEGRAM_TOKEN_ENCRYPTION_KEY must be configured as 64 hexadecimal characters');
    error.status = 503;
    throw error;
  }
  return Buffer.from(value, 'hex');
}

export function encryptTelegramBotToken(token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptTelegramBotToken(value) {
  const [version, ivText, authTagText, encryptedText] = String(value || '').split(':');
  if (version !== 'v1' || !ivText || !authTagText || !encryptedText) {
    throw new Error('Stored Telegram Bot token has an invalid encrypted format');
  }

  try {
    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivText, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagText, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    throw new Error('Could not decrypt the stored Telegram Bot token; verify TELEGRAM_TOKEN_ENCRYPTION_KEY');
  }
}
