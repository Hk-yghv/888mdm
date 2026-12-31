import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

function getEncryptionKey() {
  const value = process.env.MAIL_CONFIG_ENCRYPTION_KEY || '';
  if (!/^[a-f0-9]{64}$/i.test(value)) {
    const error = new Error('MAIL_CONFIG_ENCRYPTION_KEY must be configured as 64 hexadecimal characters');
    error.status = 503;
    throw error;
  }
  return Buffer.from(value, 'hex');
}

export function encryptMailConfigSecret(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptMailConfigSecret(value) {
  const [version, ivText, authTagText, encryptedText] = String(value || '').split(':');
  if (version !== 'v1' || !ivText || !authTagText || !encryptedText) {
    throw new Error('Stored Mail Config secret has an invalid encrypted format');
  }

  try {
    const decipher = createDecipheriv('aes-256-gcm', getEncryptionKey(), Buffer.from(ivText, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagText, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    const error = new Error('Could not decrypt the stored Mail Config secret; verify MAIL_CONFIG_ENCRYPTION_KEY');
    error.status = 503;
    throw error;
  }
}
