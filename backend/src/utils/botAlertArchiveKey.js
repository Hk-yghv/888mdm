import { createHash } from 'node:crypto';

export function hashAlertKey(value) {
  const key = String(value || '');
  if (!key) throw new TypeError('Bot Alert idempotency key is required');
  return createHash('sha256').update(key).digest('hex');
}
