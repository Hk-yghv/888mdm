import { createHash } from 'node:crypto';

export const DAILY_BOT_ALERT_TYPES = Object.freeze(['INS', 'DFF']);

export function hashAlertKey(value) {
  const key = String(value || '');
  if (!key) throw new TypeError('Bot Alert idempotency key is required');
  return createHash('sha256').update(key).digest('hex');
}
