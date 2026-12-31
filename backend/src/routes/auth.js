import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import Account from '../models/Account.js';
import Brand from '../models/Brand.js';
import SubBrand from '../models/SubBrand.js';
import TelegramBot from '../models/TelegramBot.js';
import { decryptTelegramBotToken } from '../utils/telegramBotToken.js';
import {
  TRUSTED_DEVICE_COOKIE,
  buildUpdatedTrustedDevices,
  encryptTwoFactorCode,
  getAccountTelegramChatIds,
  getTrustedDeviceCookieAttributes,
  hasValidTrustedDevice,
  hashTrustedDeviceToken,
} from '../utils/accountSecurity.js';
import {
  clearSessionCookie,
  publicAccountSession,
  registerAccountSession,
  requireAccountAuth,
  revokeAccountSession,
  setSessionCookie,
} from '../middleware/accountAuth.js';
import { loginIpRateLimiter } from '../middleware/loginIpRateLimit.js';
import {
  getRetryAfterSeconds,
  recordAccountLoginFailure,
} from '../utils/progressiveLoginLockout.js';
import { getSecurityIpLock, recordLoginSecurityEvent } from '../services/securityMonitor.js';

const router = Router();
const scrypt = promisify(scryptCallback);
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_TWO_FACTOR_ATTEMPTS = 5;

function getCookieValue(req, name) {
  const cookies = String(req.headers.cookie || '').split(';');
  const cookie = cookies.find((item) => item.trim().startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.trim().slice(name.length + 1)) : '';
}

function authError(message, status = 401) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function hashChallengeToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

function hashTwoFactorCode(accountId, code) {
  const secret = process.env.ACCOUNT_SESSION_SECRET || '';
  if (secret.length < 32) throw authError('ACCOUNT_SESSION_SECRET must be configured with at least 32 characters', 503);
  return createHmac('sha256', secret).update(`${accountId}:${code}`).digest('hex');
}

function hashesMatch(expectedHex, actualHex) {
  const expected = Buffer.from(expectedHex || '', 'hex');
  const actual = Buffer.from(actualHex || '', 'hex');
  return expected.length === 32 && actual.length === 32 && timingSafeEqual(expected, actual);
}

function getRequestIp(req) {
  const ip = req.ip || req.socket?.remoteAddress || '';
  return ip.toLowerCase();
}

function sendLoginLockedResponse(res, retryAfterSeconds) {
  return res
    .set('Retry-After', String(retryAfterSeconds))
    .status(429)
    .json({ message: 'Username or password is incorrect' });
}

async function respondToFailedLogin(req, res, account, now, username) {
  let accountRetryAfterSeconds = 0;
  if (account) {
    accountRetryAfterSeconds = recordAccountLoginFailure(account, now);
    await account.save();
  }
  let ipLock;
  let countThreshold;
  try {
    const securityResult = await recordLoginSecurityEvent({
      type: 'login_failure',
      ip: getRequestIp(req),
      username,
      accountId: account?._id || null,
      description: account ? 'Password did not match the Account.' : 'Username or credentials were invalid.',
      now,
    });
    countThreshold = securityResult.countThreshold;
  } finally {
    ipLock = loginIpRateLimiter.recordFailure(getRequestIp(req), countThreshold);
  }

  const retryAfterSeconds = Math.max(accountRetryAfterSeconds, ipLock.retryAfterSeconds);
  if (retryAfterSeconds) return sendLoginLockedResponse(res, retryAfterSeconds);
  return res.status(401).json({ message: 'Username or password is incorrect' });
}

async function passwordMatches(password, storedHash) {
  const [algorithm, saltHex, hashHex, extra] = String(storedHash || '').split('$');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(saltHex || '') || !/^[a-f0-9]{128}$/i.test(hashHex || '') || extra) {
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

async function sendTwoFactorCode(account, code) {
  const botFilter = account.isSuperAdmin
    ? { _id: account.telegramBotId }
    : { _id: account.telegramBotId, brandId: account.brandId };
  const bot = await TelegramBot.findOne(botFilter)
    .select('+tokenEncrypted')
    .lean();
  if (!bot) throw authError('The Account 2FA Telegram Bot is unavailable', 503);

  const chatIds = getAccountTelegramChatIds(account);
  if (!chatIds.length) {
    throw authError('Account 2FA is not configured with a Telegram ID', 503);
  }

  const token = decryptTelegramBotToken(bot.tokenEncrypted);
  const deliverToChat = async (chatId) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        parse_mode: 'HTML',
        text: `Your SYSTEM MDM verification code is <code>${code}</code>\nTap the code above to copy. It expires in 5 minutes.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await response.json();
    if (!response.ok || !result?.ok) {
      throw new Error('Telegram rejected delivery');
    }
  };

  const deliveries = await Promise.allSettled(chatIds.map(deliverToChat));
  if (!deliveries.some((outcome) => outcome.status === 'fulfilled')) {
    throw authError('Telegram could not send the verification code; check the Bot and Telegram ID settings', 502);
  }
}

async function getSessionData(accountId) {
  const account = await Account.findById(accountId)
    .populate('brandId', 'brandId code name dailyPenaltyAmount')
    .populate('subBrandIds', 'subBrandId code name contractPrefix contractDigits orReceiptPrefix orReceiptDigits dvReceiptPrefix dvReceiptDigits')
    .populate('subBrandId', 'subBrandId code name contractPrefix contractDigits orReceiptPrefix orReceiptDigits dvReceiptPrefix dvReceiptDigits')
    .lean();
  if (!account) throw authError('This Account session is no longer active');
  if (account.isSuperAdmin) {
    const [brands, subBrands] = await Promise.all([
      Brand.find({}).sort({ createdAt: 1, _id: 1 }).lean(),
      SubBrand.find({}).populate('brandId', 'brandId code name').sort({ createdAt: 1, _id: 1 }).lean(),
    ]);
    return publicAccountSession({ ...account, brands, subBrands });
  }
  return publicAccountSession(account);
}

router.post('/login', loginIpRateLimiter, async (req, res, next) => {
  try {
    const username = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rememberDevice = Boolean(req.body?.rememberDevice);
    const ip = getRequestIp(req);
    const ipLock = await getSecurityIpLock(ip);
    if (ipLock?.mode === 'block') {
      await recordLoginSecurityEvent({
        type: 'login_blocked',
        ip,
        username,
        description: 'A manually blocked IP attempted to sign in.',
      });
      return res.status(403).json({ message: 'Sign in is blocked for this IP address. Contact a SuperAdmin.' });
    }
    if (ipLock?.mode === 'count') {
      const retryAfterSeconds = getRetryAfterSeconds(ipLock.blockedUntil);
      if (retryAfterSeconds > 0) {
        await recordLoginSecurityEvent({
          type: 'login_blocked',
          ip,
          username,
          description: 'Automatic Count cooldown is active for this IP.',
        });
        return sendLoginLockedResponse(res, retryAfterSeconds);
      }
    }
    if (!/^@[a-z0-9._-]{2,63}$/.test(username) || !password || password.length > 128) {
      return await respondToFailedLogin(req, res, null, new Date(), username);
    }

    const account = await Account.findOne({ username })
      .select('+passwordHash +authVersion +loginAttempts +loginLockoutLevel +loginLockedUntil +twoFactorChallengeHash +twoFactorCodeHash +twoFactorExpiresAt +twoFactorAttempts +twoFactorRememberDevice +trustedDevices');
    const now = new Date();
    if (!account || !account.isActive) {
      return await respondToFailedLogin(req, res, null, now, username);
    }
    if (account.loginLockedUntil && account.loginLockedUntil > now) {
      await recordLoginSecurityEvent({
        type: 'login_blocked',
        ip,
        username,
        accountId: account._id,
        description: 'Account login cooldown is active.',
        now,
      });
      return sendLoginLockedResponse(res, getRetryAfterSeconds(account.loginLockedUntil, now));
    }

    if (!await passwordMatches(password, account.passwordHash)) {
      return await respondToFailedLogin(req, res, account, now, username);
    }

    account.loginAttempts = 0;
    account.loginLockoutLevel = 0;
    account.loginLockedUntil = null;
    await account.save();
    loginIpRateLimiter.recordSuccess(getRequestIp(req));
    await recordLoginSecurityEvent({
      type: 'login_success',
      ip,
      username,
      accountId: account._id,
      description: account.twoFactorEnabled
        ? 'Username and password accepted; two-factor verification is required.'
        : 'Username and password accepted.',
      now,
    });
    const rawDeviceToken = getCookieValue(req, TRUSTED_DEVICE_COOKIE);
    const isDeviceTrusted = account.twoFactorEnabled
      && hasValidTrustedDevice(account, rawDeviceToken, now.getTime());

    if (account.twoFactorEnabled && !isDeviceTrusted) {
      const chatIds = getAccountTelegramChatIds(account);
      if (!account.telegramBotId || !chatIds.length) {
        return res.status(503).json({ message: 'Account 2FA is not configured with a Telegram Bot and Telegram ID' });
      }
      const challengeToken = randomBytes(32).toString('base64url');
      const code = String(randomInt(0, 1000000)).padStart(6, '0');
      const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
      account.twoFactorChallengeHash = hashChallengeToken(challengeToken);
      account.twoFactorCodeHash = hashTwoFactorCode(account._id, code);
      account.twoFactorCodeEncrypted = encryptTwoFactorCode(code);
      account.twoFactorExpiresAt = expiresAt;
      account.twoFactorAttempts = 0;
      account.twoFactorRememberDevice = rememberDevice;
      await account.save();
      try {
        await sendTwoFactorCode(account, code);
      } catch (error) {
        account.twoFactorChallengeHash = '';
        account.twoFactorCodeHash = '';
        account.twoFactorCodeEncrypted = '';
        account.twoFactorExpiresAt = null;
        account.twoFactorAttempts = 0;
        account.twoFactorRememberDevice = false;
        await account.save();
        throw error;
      }
      return res.json({ requiresTwoFactor: true, challengeToken });
    }

    const session = await registerAccountSession(account._id, req);
    setSessionCookie(res, session.account, session.sessionId);
    return res.json(await getSessionData(account._id));
  } catch (error) {
    return next(error);
  }
});

router.post('/verify-two-factor', async (req, res, next) => {
  try {
    const challengeToken = typeof req.body?.challengeToken === 'string' ? req.body.challengeToken : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!challengeToken || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ message: 'Enter the six-digit verification code' });
    }

    const account = await Account.findOne({ twoFactorChallengeHash: hashChallengeToken(challengeToken) })
      .select('+authVersion +twoFactorChallengeHash +twoFactorCodeHash +twoFactorExpiresAt +twoFactorAttempts +twoFactorRememberDevice +trustedDevices');
    if (!account || !account.isActive || !account.twoFactorEnabled
      || !account.twoFactorExpiresAt || account.twoFactorExpiresAt <= new Date()
      || account.twoFactorAttempts >= MAX_TWO_FACTOR_ATTEMPTS) {
      return res.status(401).json({ message: 'Verification code is invalid or expired' });
    }

    if (!hashesMatch(account.twoFactorCodeHash, hashTwoFactorCode(account._id, code))) {
      account.twoFactorAttempts += 1;
      if (account.twoFactorAttempts >= MAX_TWO_FACTOR_ATTEMPTS) {
        account.twoFactorChallengeHash = '';
        account.twoFactorCodeHash = '';
        account.twoFactorCodeEncrypted = '';
        account.twoFactorExpiresAt = null;
        account.twoFactorRememberDevice = false;
      }
      await account.save();
      return res.status(401).json({ message: 'Verification code is invalid or expired' });
    }

    const shouldRememberDevice = Boolean(req.body?.rememberDevice ?? account.twoFactorRememberDevice);
    let deviceTokenToSet = '';
    if (shouldRememberDevice) {
      const existingToken = getCookieValue(req, TRUSTED_DEVICE_COOKIE);
      deviceTokenToSet = hashTrustedDeviceToken(existingToken)
        ? existingToken
        : randomBytes(32).toString('base64url');
      account.trustedDevices = buildUpdatedTrustedDevices(
        account.trustedDevices,
        deviceTokenToSet,
        new Date(),
      );
    }

    account.twoFactorChallengeHash = '';
    account.twoFactorCodeHash = '';
    account.twoFactorCodeEncrypted = '';
    account.twoFactorExpiresAt = null;
    account.twoFactorAttempts = 0;
    account.twoFactorRememberDevice = false;
    await account.save();
    const session = await registerAccountSession(account._id, req);
    setSessionCookie(res, session.account, session.sessionId);
    if (deviceTokenToSet) {
      res.append(
        'Set-Cookie',
        `${TRUSTED_DEVICE_COOKIE}=${encodeURIComponent(deviceTokenToSet)}; ${getTrustedDeviceCookieAttributes()}`,
      );
    }
    return res.json(await getSessionData(account._id));
  } catch (error) {
    return next(error);
  }
});

router.get('/session', requireAccountAuth, async (req, res, next) => {
  try {
    return res.json(await getSessionData(req.account._id));
  } catch (error) {
    return next(error);
  }
});

router.get('/session/command', requireAccountAuth, async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    const activeSession = req.activeAccountSession;
    if (activeSession?.pendingCommand !== 'reload') return res.json({ command: null });

    const result = await Account.updateOne(
      {
        _id: req.account._id,
        activeSessions: {
          $elemMatch: {
            sessionId: activeSession.sessionId,
            pendingCommand: 'reload',
          },
        },
      },
      {
        $set: {
          'activeSessions.$.pendingCommand': '',
          'activeSessions.$.commandIssuedAt': null,
        },
      },
    );
    return res.json({ command: result.modifiedCount === 1 ? 'reload' : null });
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    await revokeAccountSession(req);
    clearSessionCookie(res);
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
