import { createHash, createHmac, randomBytes, randomInt, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Router } from 'express';
import Account from '../models/Account.js';
import Brand from '../models/Brand.js';
import SubBrand from '../models/SubBrand.js';
import TelegramBot from '../models/TelegramBot.js';
import { decryptTelegramBotToken } from '../utils/telegramBotToken.js';
import {
  clearSessionCookie,
  publicAccountSession,
  registerAccountSession,
  requireAccountAuth,
  revokeAccountSession,
  setSessionCookie,
} from '../middleware/accountAuth.js';
import { loginIpRateLimiter } from '../middleware/loginIpRateLimit.js';

const router = Router();
const scrypt = promisify(scryptCallback);
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const MAX_TWO_FACTOR_ATTEMPTS = 5;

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

  const token = decryptTelegramBotToken(bot.tokenEncrypted);
  let response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: account.telegramChatId,
        text: `Your SYSTEM MDM verification code is ${code}. It expires in 5 minutes.`,
      }),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw authError('Telegram could not be reached to send the verification code', 502);
  }

  let result;
  try {
    result = await response.json();
  } catch {
    throw authError('Telegram returned an invalid response while sending the verification code', 502);
  }
  if (!response.ok || !result?.ok) {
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
    if (!/^@[a-z0-9._-]{2,63}$/.test(username) || !password || password.length > 128) {
      return res.status(401).json({ message: 'Username or password is incorrect' });
    }

    const account = await Account.findOne({ username })
      .select('+passwordHash +authVersion +loginAttempts +loginLockedUntil +twoFactorChallengeHash +twoFactorCodeHash +twoFactorExpiresAt +twoFactorAttempts');
    const now = new Date();
    if (!account || !account.isActive || (account.loginLockedUntil && account.loginLockedUntil > now)) {
      return res.status(401).json({ message: 'Username or password is incorrect' });
    }

    if (!await passwordMatches(password, account.passwordHash)) {
      account.loginAttempts = (account.loginAttempts || 0) + 1;
      if (account.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
        account.loginAttempts = 0;
        account.loginLockedUntil = new Date(now.getTime() + LOGIN_LOCK_MS);
      }
      await account.save();
      return res.status(401).json({ message: 'Username or password is incorrect' });
    }

    account.loginAttempts = 0;
    account.loginLockedUntil = null;
    if (account.twoFactorEnabled) {
      if (!account.telegramBotId || !account.telegramChatId) {
        return res.status(503).json({ message: 'Account 2FA is not configured with a Telegram Bot and Telegram ID' });
      }
      const challengeToken = randomBytes(32).toString('base64url');
      const code = String(randomInt(0, 1000000)).padStart(6, '0');
      const expiresAt = new Date(now.getTime() + CHALLENGE_TTL_MS);
      account.twoFactorChallengeHash = hashChallengeToken(challengeToken);
      account.twoFactorCodeHash = hashTwoFactorCode(account._id, code);
      account.twoFactorExpiresAt = expiresAt;
      account.twoFactorAttempts = 0;
      await account.save();
      try {
        await sendTwoFactorCode(account, code);
      } catch (error) {
        account.twoFactorChallengeHash = '';
        account.twoFactorCodeHash = '';
        account.twoFactorExpiresAt = null;
        account.twoFactorAttempts = 0;
        await account.save();
        throw error;
      }
      return res.json({ requiresTwoFactor: true, challengeToken });
    }

    await account.save();
    const session = await registerAccountSession(account._id);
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
      .select('+authVersion +twoFactorChallengeHash +twoFactorCodeHash +twoFactorExpiresAt +twoFactorAttempts');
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
        account.twoFactorExpiresAt = null;
      }
      await account.save();
      return res.status(401).json({ message: 'Verification code is invalid or expired' });
    }

    account.twoFactorChallengeHash = '';
    account.twoFactorCodeHash = '';
    account.twoFactorExpiresAt = null;
    account.twoFactorAttempts = 0;
    await account.save();
    const session = await registerAccountSession(account._id);
    setSessionCookie(res, session.account, session.sessionId);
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
