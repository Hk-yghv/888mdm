import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import Account from '../models/Account.js';
import Brand from '../models/Brand.js';
import SubBrand from '../models/SubBrand.js';
import { runWithTenantContext } from './tenantContext.js';
import { getAllowedFrontendOrigins } from '../utils/frontendOrigins.js';

const SESSION_COOKIE = 'mdm_session';
const SESSION_TTL_SECONDS = 12 * 60 * 60;

function authError(message, status = 401) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getSessionSecret() {
  const secret = process.env.ACCOUNT_SESSION_SECRET || '';
  if (secret.length < 32) {
    throw authError('ACCOUNT_SESSION_SECRET must be configured with at least 32 characters', 503);
  }
  return secret;
}

function signPayload(payload) {
  return createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
}

function getCookieAttributes() {
  const sameSite = process.env.SESSION_COOKIE_SAME_SITE || 'Lax';
  if (!['Strict', 'Lax', 'None'].includes(sameSite)) {
    throw authError('SESSION_COOKIE_SAME_SITE must be Strict, Lax, or None', 503);
  }
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'None';
  return `HttpOnly; SameSite=${sameSite}; Path=/;${secure ? ' Secure;' : ''}`;
}

export function createSessionToken(account, sessionId) {
  const payload = Buffer.from(JSON.stringify({
    sub: String(account._id),
    version: Number(account.authVersion) || 0,
    ...(sessionId ? { sid: sessionId } : {}),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString('base64url');
  return `${payload}.${signPayload(payload)}`;
}

export function verifySessionToken(token) {
  if (typeof token !== 'string') return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra) return null;

  const expected = Buffer.from(signPayload(payload));
  const received = Buffer.from(signature);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.sub || !Number.isInteger(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch {
    return null;
  }
}

function getCookie(req, name) {
  const cookies = String(req.headers.cookie || '').split(';');
  const cookie = cookies.find((item) => item.trim().startsWith(`${name}=`));
  return cookie ? cookie.trim().slice(name.length + 1) : '';
}

export function setSessionCookie(res, account, sessionId) {
  const token = createSessionToken(account, sessionId);
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE}=${encodeURIComponent(token)}; ${getCookieAttributes()} Max-Age=${SESSION_TTL_SECONDS}`,
  );
}

function getSessionDeviceLabel(userAgent) {
  if (!userAgent) return 'Unknown device';
  const browser = /Edg(?:e|A|iOS)?\//i.test(userAgent)
    ? 'Edge'
    : /OPR\//i.test(userAgent)
      ? 'Opera'
      : /Firefox\//i.test(userAgent)
        ? 'Firefox'
        : /Chrome\//i.test(userAgent)
          ? 'Chrome'
          : /Safari\//i.test(userAgent)
            ? 'Safari'
            : 'Browser';
  const platform = /iPhone|iPad|iPod/i.test(userAgent)
    ? 'iOS'
    : /Android/i.test(userAgent)
      ? 'Android'
      : /Windows/i.test(userAgent)
        ? 'Windows'
        : /Macintosh|Mac OS X/i.test(userAgent)
          ? 'macOS'
          : /Linux/i.test(userAgent)
            ? 'Linux'
            : 'device';
  return `${browser} on ${platform}`;
}

export async function registerAccountSession(accountId, req) {
  const sessionId = randomBytes(32).toString('base64url');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);
  const userAgent = String(req?.get?.('user-agent') || '').slice(0, 500);
  const ipAddress = String(req?.ip || req?.socket?.remoteAddress || '').slice(0, 64);
  const account = await Account.findOneAndUpdate(
    { _id: accountId, isActive: true },
    [{
      $set: {
        activeSessions: {
          $slice: [
            {
              $concatArrays: [
                {
                  $filter: {
                    input: { $ifNull: ['$activeSessions', []] },
                    as: 'session',
                    cond: {
                      $and: [
                        { $eq: ['$$session.authVersion', { $ifNull: ['$authVersion', 0] }] },
                        { $gt: ['$$session.expiresAt', now] },
                      ],
                    },
                  },
                },
                [{
                  sessionId: { $literal: sessionId },
                  authVersion: { $ifNull: ['$authVersion', 0] },
                  createdAt: { $literal: now },
                  lastSeenAt: { $literal: now },
                  expiresAt: { $literal: expiresAt },
                  deviceLabel: { $literal: getSessionDeviceLabel(userAgent) },
                  ipAddress: { $literal: ipAddress },
                  pendingCommand: { $literal: '' },
                  commandIssuedAt: { $literal: null },
                }],
              ],
            },
            { $multiply: [-1, { $ifNull: ['$maxDeviceSessions', 1] }] },
          ],
        },
      },
    }],
    { new: true },
  ).select('+authVersion');
  if (!account) throw authError('This Account session is no longer active');
  return { account, sessionId };
}

export async function revokeAccountSession(req) {
  if (!getAllowedFrontendOrigins().has(req.get('origin'))) {
    throw authError('Request Origin is not allowed. Configure FRONTEND_ORIGIN or STAFF_SYSTEM_ORIGIN to match the app URL.', 403);
  }
  const token = verifySessionToken(getCookie(req, SESSION_COOKIE));
  if (!token?.sid) return;
  await Account.updateOne(
    { _id: token.sub },
    { $pull: { activeSessions: { sessionId: token.sid } } },
  );
}

export function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', `${SESSION_COOKIE}=; ${getCookieAttributes()} Max-Age=0`);
}

function isPaymentHistoryImageRequest(req) {
  if (req.method !== 'GET') return false;
  const pathname = new URL(req.originalUrl || req.url, 'http://localhost').pathname;
  return /^\/api\/contracts\/[a-f\d]{24}\/history-image\/[^/]+$/i.test(pathname);
}

function hasAllowedRequestOrigin(req, allowedOrigins) {
  const origin = req.get('origin');
  if (origin) return allowedOrigins.has(origin);
  if (!isPaymentHistoryImageRequest(req) || req.get('sec-fetch-dest') !== 'image') return false;

  const referer = req.get('referer');
  if (!referer) return false;
  try {
    return allowedOrigins.has(new URL(referer).origin);
  } catch {
    return false;
  }
}

export async function requireAccountAuth(req, res, next) {
  try {
    const allowedOrigins = getAllowedFrontendOrigins();
    if (!hasAllowedRequestOrigin(req, allowedOrigins)) {
      return res.status(403).json({
        message: 'Request Origin is not allowed. Configure FRONTEND_ORIGIN or STAFF_SYSTEM_ORIGIN to match the app URL.',
      });
    }

    const token = verifySessionToken(getCookie(req, SESSION_COOKIE));
    if (!token) return res.status(401).json({ message: 'Please log in to continue' });

    const account = await Account.findById(token.sub)
      .select('accountId name username brandId roleId subBrandId subBrandIds twoFactorEnabled isActive isSuperAdmin authVersion maxDeviceSessions permissions defaultPage +activeSessions')
      .lean();
    const now = Date.now();
    const maxDeviceSessions = Math.min(20, Math.max(1, Math.floor(Number(account?.maxDeviceSessions) || 1)));
    const currentSessions = (account?.activeSessions || []).filter((session) => (
      Number(session.authVersion) === token.version
      && new Date(session.expiresAt).getTime() > now
    ));
    const activeSession = currentSessions.slice(-maxDeviceSessions).find((session) => (
      session.sessionId === token.sid
    ));
    if (!account?.isActive || (Number(account.authVersion) || 0) !== token.version || !activeSession) {
      clearSessionCookie(res);
      return res.status(401).json({ message: 'This Account session is no longer active' });
    }
    req.activeAccountSession = activeSession;

    const lastSeenMs = activeSession.lastSeenAt ? new Date(activeSession.lastSeenAt).getTime() : 0;
    if (!lastSeenMs || now - lastSeenMs >= 45_000) {
      Account.updateOne(
        { _id: account._id, 'activeSessions.sessionId': activeSession.sessionId },
        { $set: { 'activeSessions.$.lastSeenAt': new Date(now) } },
      ).catch(() => {});
    }

    let brandId = String(account.brandId || '');
    let availableBrandIds = brandId ? [brandId] : [];
    let availableSubBrandIds = account.subBrandIds?.length
      ? account.subBrandIds.map(String)
      : account.subBrandId ? [String(account.subBrandId)] : [];
    if (account.isSuperAdmin) {
      const brands = await Brand.find({}).select('_id').sort({ createdAt: 1, _id: 1 }).lean();
      availableBrandIds = brands.map(({ _id }) => String(_id));
      const requestedBrandId = req.get('x-brand-id');
      if (requestedBrandId && !availableBrandIds.includes(requestedBrandId)) {
        return res.status(403).json({ message: 'The selected Brand is not available' });
      }
      brandId = requestedBrandId || availableBrandIds[0] || '';
      const subBrands = brandId
        ? await SubBrand.find({ brandId }).select('_id').sort({ createdAt: 1, _id: 1 }).lean()
        : [];
      availableSubBrandIds = subBrands.map(({ _id }) => String(_id));
    } else {
      const requestedBrandId = req.get('x-brand-id');
      if (requestedBrandId && requestedBrandId !== brandId) {
        return res.status(403).json({ message: 'This Account does not have access to the selected Brand' });
      }
    }

    const requestedSubBrandId = req.get('x-subbrand-id');
    const allSubBrands = requestedSubBrandId === 'all';
    if (allSubBrands && !availableSubBrandIds.length) {
      return res.status(403).json({ message: 'This Account has no Subbrands available to select all' });
    }
    if (requestedSubBrandId && !allSubBrands && !availableSubBrandIds.includes(requestedSubBrandId)) {
      return res.status(403).json({ message: 'This Account does not have access to the selected Subbrand' });
    }
    if (allSubBrands && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      return res.status(409).json({ message: 'Select a specific Subbrand before making changes' });
    }
    req.account = account;
    req.isSuperAdmin = Boolean(account.isSuperAdmin);
    req.availableBrandIds = availableBrandIds;
    req.brandId = brandId;
    req.availableSubBrandIds = availableSubBrandIds;
    req.allSubBrands = allSubBrands;
    req.subBrandId = allSubBrands ? availableSubBrandIds[0] || '' : requestedSubBrandId || availableSubBrandIds[0] || '';
    return runWithTenantContext(
      {
        brandId: req.brandId,
        subBrandId: req.subBrandId,
        availableSubBrandIds: req.availableSubBrandIds,
        isSuperAdmin: req.isSuperAdmin,
        allSubBrands,
      },
      () => next(),
    );
  } catch (error) {
    return next(error);
  }
}

export function requireSubBrandContext(req, res, next) {
  if (!req.subBrandId) {
    return res.status(409).json({ message: 'This Account must be assigned a Subbrand to access this data' });
  }
  return next();
}

export function publicAccountSession(account) {
  const brands = Array.isArray(account.brands)
    ? account.brands
    : account.brandId ? [account.brandId] : [];
  return {
    account: {
      _id: String(account._id),
      accountId: account.accountId,
      name: account.name,
      profileImage: account.profileImage || '',
      username: account.username,
      twoFactorEnabled: Boolean(account.twoFactorEnabled),
      isSuperAdmin: Boolean(account.isSuperAdmin),
      permissions: account.permissions || {},
      defaultPage: account.defaultPage || '',
    },
    brand: account.brandId || brands[0] || null,
    brands,
    subBrands: Array.isArray(account.subBrands)
      ? account.subBrands
      : account.subBrandIds?.length
      ? account.subBrandIds
      : account.subBrandId ? [account.subBrandId] : [],
  };
}
