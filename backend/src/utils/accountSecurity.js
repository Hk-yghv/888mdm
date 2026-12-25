import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const ACCOUNT_ONLINE_WINDOW_MS = 150 * 1000;
export const TRUSTED_DEVICE_COOKIE = 'mdm_device';
const TRUSTED_DEVICE_COOKIE_TTL_SECONDS = 400 * 24 * 60 * 60;
const MAX_TRUSTED_DEVICES = 20;
const MAX_TWO_FACTOR_ATTEMPTS = 5;
const MAX_PROFILE_IMAGE_BYTES = 5 * 1024 * 1024;
const PROFILE_IMAGE_URI_PATTERN = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;

export function readProfileImageData(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw securityError('Profile image must be a Base64 data URI');

  const match = value.match(PROFILE_IMAGE_URI_PATTERN);
  if (!match) throw securityError('Profile image must be a JPEG, PNG, WebP, or GIF image');
  if (match[2].length > Math.ceil(MAX_PROFILE_IMAGE_BYTES / 3) * 4) {
    throw securityError('Profile image must be 5 MB or smaller');
  }

  const image = Buffer.from(match[2], 'base64');
  if (image.length > MAX_PROFILE_IMAGE_BYTES || image.toString('base64') !== match[2]) {
    throw securityError('Profile image must be a valid Base64 image no larger than 5 MB');
  }
  const mimeType = match[1];
  const isValidImage = mimeType === 'image/jpeg'
    ? image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
    : mimeType === 'image/png'
      ? image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : mimeType === 'image/gif'
        ? image.length >= 6 && ['GIF87a', 'GIF89a'].includes(image.toString('ascii', 0, 6))
        : image.length >= 12
          && image.toString('ascii', 0, 4) === 'RIFF'
          && image.toString('ascii', 8, 12) === 'WEBP';
  if (!isValidImage) throw securityError('Profile image contents do not match the selected image type');
  return value;
}

export function addOneMonth(date = new Date()) {
  const base = new Date(date.getTime());
  const targetDay = base.getUTCDate();
  base.setUTCDate(1);
  base.setUTCMonth(base.getUTCMonth() + 1);
  const daysInTargetMonth = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + 1, 0)).getUTCDate();
  base.setUTCDate(Math.min(targetDay, daysInTargetMonth));
  return base;
}

export function hashTrustedDeviceToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token || token.length < 16) return '';
  return createHash('sha256').update(`device:${token}`).digest('hex');
}

export function hasValidTrustedDevice(account, rawDeviceToken, now = Date.now()) {
  const tokenHash = hashTrustedDeviceToken(rawDeviceToken);
  if (!tokenHash) return false;
  const trustedDevices = Array.isArray(account?.trustedDevices) ? account.trustedDevices : [];
  return trustedDevices.some((entry) => (
    entry?.tokenHash === tokenHash
    && new Date(entry.expiresAt || 0).getTime() > now
  ));
}

export function buildUpdatedTrustedDevices(existingDevices = [], rawDeviceToken, now = new Date()) {
  const tokenHash = hashTrustedDeviceToken(rawDeviceToken);
  if (!tokenHash) return [];
  const nowMs = now.getTime();
  const unexpired = (Array.isArray(existingDevices) ? existingDevices : []).filter((entry) => (
    entry?.tokenHash
    && entry.tokenHash !== tokenHash
    && new Date(entry.expiresAt || 0).getTime() > nowMs
  ));
  unexpired.push({
    tokenHash,
    trustedAt: now,
    expiresAt: addOneMonth(now),
  });
  return unexpired.slice(-MAX_TRUSTED_DEVICES);
}

export function getTrustedDeviceCookieAttributes() {
  const sameSite = process.env.SESSION_COOKIE_SAME_SITE || 'Lax';
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'None';
  return `HttpOnly; SameSite=${sameSite}; Path=/;${secure ? ' Secure;' : ''} Max-Age=${TRUSTED_DEVICE_COOKIE_TTL_SECONDS}`;
}

function securityError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getOtpEncryptionKey() {
  const secret = process.env.ACCOUNT_SESSION_SECRET || '';
  if (secret.length < 32) {
    throw securityError('ACCOUNT_SESSION_SECRET must be configured with at least 32 characters', 503);
  }
  return createHash('sha256').update(`otp:${secret}`).digest();
}

export function encryptTwoFactorCode(code) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', getOtpEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(code), 'utf8'), cipher.final()]);
  return `v1:${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptTwoFactorCode(value) {
  const [version, ivText, authTagText, encryptedText] = String(value || '').split(':');
  if (version !== 'v1' || !ivText || !authTagText || !encryptedText) return '';
  try {
    const decipher = createDecipheriv('aes-256-gcm', getOtpEncryptionKey(), Buffer.from(ivText, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagText, 'hex'));
    return Buffer.concat([
      decipher.update(Buffer.from(encryptedText, 'hex')),
      decipher.final(),
    ]).toString('utf8');
  } catch {
    return '';
  }
}

export function normalizeTelegramChatIds(rawChatIds, fallbackChatId = '', required = false) {
  const candidates = [];
  const collect = (entry) => {
    if (entry === undefined || entry === null) return;
    if (Array.isArray(entry)) {
      entry.forEach(collect);
      return;
    }
    if (typeof entry !== 'string') {
      throw securityError('Telegram ID must be text');
    }
    for (const part of entry.split(/[\r\n,]+/)) {
      const trimmed = part.trim();
      if (trimmed) candidates.push(trimmed);
    }
  };

  if (rawChatIds !== undefined) {
    collect(rawChatIds);
  } else {
    collect(fallbackChatId);
  }

  const uniqueIds = [];
  const seen = new Set();
  for (const chatId of candidates) {
    if (chatId.length > 20 || !/^-?\d{1,20}$/.test(chatId)) {
      throw securityError('Telegram ID must contain only digits and may start with a minus sign');
    }
    if (!seen.has(chatId)) {
      seen.add(chatId);
      uniqueIds.push(chatId);
    }
  }

  if (required && uniqueIds.length === 0) {
    throw securityError('Telegram ID is required');
  }

  return {
    telegramChatIds: uniqueIds,
    telegramChatId: uniqueIds[0] || '',
  };
}

export function getAccountTelegramChatIds(account) {
  const fromArray = Array.isArray(account?.telegramChatIds)
    ? account.telegramChatIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];
  if (fromArray.length > 0) return [...new Set(fromArray)];
  const primary = String(account?.telegramChatId || '').trim();
  return primary ? [primary] : [];
}

export function getActiveTwoFactorOtp(account, now = Date.now()) {
  if (!account?.twoFactorEnabled || !account?.twoFactorExpiresAt || !account?.twoFactorCodeEncrypted) {
    return null;
  }
  if (Number(account.twoFactorAttempts || 0) >= MAX_TWO_FACTOR_ATTEMPTS) {
    return null;
  }
  const expiresAtMs = new Date(account.twoFactorExpiresAt).getTime();
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= now) {
    return null;
  }
  const code = decryptTwoFactorCode(account.twoFactorCodeEncrypted);
  if (!/^\d{6}$/.test(code)) return null;
  return {
    code,
    expiresAt: new Date(expiresAtMs).toISOString(),
  };
}

export function getAccountOnlineStatus(account, now = Date.now(), onlineWindowMs = ACCOUNT_ONLINE_WINDOW_MS) {
  const maxDeviceSessions = Math.min(20, Math.max(1, Math.floor(Number(account?.maxDeviceSessions) || 1)));
  const authVersion = Number(account?.authVersion) || 0;
  const activeSessions = Array.isArray(account?.activeSessions) ? account.activeSessions : [];
  const validSessions = activeSessions.filter((session) => (
    Number(session?.authVersion || 0) === authVersion
    && new Date(session?.expiresAt || 0).getTime() > now
  )).slice(-maxDeviceSessions);

  const onlineDeviceCount = validSessions.filter((session) => {
    const seenAt = new Date(session?.lastSeenAt || session?.createdAt || 0).getTime();
    return Number.isFinite(seenAt) && seenAt >= now - onlineWindowMs;
  }).length;

  return {
    maxDeviceSessions,
    onlineDeviceCount,
    isOnline: onlineDeviceCount > 0,
  };
}
