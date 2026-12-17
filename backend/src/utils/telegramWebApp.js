import { createHmac, timingSafeEqual } from 'node:crypto';

export function verifyTelegramWebAppInitData(initData, botToken, {
  now = Date.now(),
  maxAgeSeconds = 10 * 60,
} = {}) {
  if (typeof initData !== 'string' || !initData || typeof botToken !== 'string' || !botToken) return null;

  const params = new URLSearchParams(initData);
  const receivedHash = params.get('hash') || '';
  const authDate = Number(params.get('auth_date'));
  const userText = params.get('user');
  if (!/^[a-f0-9]{64}$/i.test(receivedHash)
    || !Number.isInteger(authDate)
    || !userText
    || authDate > Math.floor(now / 1000) + 60
    || Math.floor(now / 1000) - authDate > maxAgeSeconds) {
    return null;
  }

  const dataCheckString = [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calculatedHash = createHmac('sha256', secretKey).update(dataCheckString).digest();
  const actualHash = Buffer.from(receivedHash, 'hex');
  if (actualHash.length !== calculatedHash.length || !timingSafeEqual(actualHash, calculatedHash)) return null;

  try {
    const user = JSON.parse(userText);
    if (user.id === undefined || user.id === null || !/^\d+$/.test(String(user.id))) return null;
    return { ...user, id: String(user.id) };
  } catch {
    return null;
  }
}
