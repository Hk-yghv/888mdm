import { Router } from 'express';
import mongoose from 'mongoose';
import Contract from '../models/Contract.js';
import Brand from '../models/Brand.js';
import CustomerPortalCredential from '../models/CustomerPortalCredential.js';
import CustomerPortalTelegramChallenge from '../models/CustomerPortalTelegramChallenge.js';
import CustomerPortalTelegramLink from '../models/CustomerPortalTelegramLink.js';
import { appConnection } from '../db/connections.js';
import {
  findEligibleCustomerContracts,
  getContractPhoneNumbers,
  getCustomerPortalTenantContext,
  matchesCustomerPortalTelegramLink,
  normalizeCustomerPhone,
  summarizeEligibleCustomer,
} from '../utils/customerPortalEligibility.js';
import {
  createCustomerPortalSession,
  decryptCustomerPortalToken,
  hashCustomerPortalToken,
} from '../utils/customerPortal.js';
import { verifyTelegramWebAppInitData } from '../utils/telegramWebApp.js';
import { requestCustomerPortalContact } from '../services/customerPortalTelegramBot.js';

const router = Router();
const BOT_TOKEN_ENV = 'CUSTOMER_TELEGRAM_BOT_TOKEN';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function getTelegramUser(req) {
  const token = process.env[BOT_TOKEN_ENV]?.trim();
  if (!token) throw routeError(503, 'Telegram Mini App sign-in is not configured');
  const initData = req.get('X-Telegram-Init-Data') || '';
  const user = verifyTelegramWebAppInitData(initData, token);
  if (!user) throw routeError(401, 'Telegram sign-in expired or could not be verified. Reopen the Mini App from the bot.');
  return user;
}

function setPortalSessionCookie(res, sessionToken, maxAgeSeconds) {
  const sameSite = process.env.SESSION_COOKIE_SAME_SITE || 'Lax';
  if (!['Strict', 'Lax', 'None'].includes(sameSite)) {
    throw routeError(503, 'SESSION_COOKIE_SAME_SITE must be Strict, Lax, or None');
  }
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'None';
  res.setHeader(
    'Set-Cookie',
    `customer_portal_session=${encodeURIComponent(sessionToken)}; HttpOnly; SameSite=${sameSite}; Path=/api/customer-portal; Max-Age=${maxAgeSeconds};${secure ? ' Secure;' : ''}`,
  );
}

function getCredentialScope(credential) {
  return {
    brandId: credential.brandId,
    subBrandIds: credential.subBrandIds || [],
  };
}

function getContractScope(contracts) {
  const brandIds = [...new Set(contracts.map((contract) => String(contract.data?.brandId || '')))];
  if (brandIds.length !== 1 || !mongoose.isValidObjectId(brandIds[0])) {
    throw routeError(409, 'Customer ID is ambiguous. Please use the Customer Portal QR instead.');
  }
  const subBrandIds = [...new Set(contracts
    .map((contract) => String(contract.data?.subBrandId || ''))
    .filter((id) => mongoose.isValidObjectId(id)))];
  if (!subBrandIds.length) throw routeError(403, 'Customer record has no valid Subbrand access scope');
  return { brandId: brandIds[0], subBrandIds };
}

async function findCustomerForLookup({ qrPayload, customerId }) {
  let credential = null;
  let contracts;
  let scope;
  let resolvedCustomerId = customerId;

  if (qrPayload) {
    if (qrPayload.length > 512) {
      throw routeError(401, 'This Customer Portal QR code is invalid');
    }
    let token = qrPayload;
    if (qrPayload.includes('.')) {
      try {
        token = decryptCustomerPortalToken(qrPayload);
      } catch (error) {
        if (error.status) throw error;
        throw routeError(401, 'This Customer Portal QR code is invalid');
      }
    }
    if (token.length < 40 || token.length > 100) {
      throw routeError(401, 'This Customer Portal QR code is invalid');
    }
    credential = await CustomerPortalCredential.findOne({
      tokenHash: hashCustomerPortalToken(token),
      revokedAt: null,
    })
      .select('_id customerId brandId subBrandIds')
      .lean()
      .exec();
    if (!credential) throw routeError(401, 'This Customer Portal QR code has been revoked or replaced');
    resolvedCustomerId = credential.customerId;
    scope = getCredentialScope(credential);
    contracts = await findEligibleCustomerContracts(resolvedCustomerId, scope);
  } else {
    contracts = await findEligibleCustomerContracts(resolvedCustomerId);
    if (contracts.length) {
      scope = getContractScope(contracts);
      const historicalContracts = await Contract.find({ 'data.customerId': resolvedCustomerId })
        .select('data.brandId data.subBrandId')
        .lean()
        .exec();
      const historicalSubBrandIds = historicalContracts
        .filter((contract) => String(contract.data?.brandId || '') === scope.brandId)
        .map((contract) => String(contract.data?.subBrandId || ''))
        .filter((id) => mongoose.isValidObjectId(id));
      scope.subBrandIds = [...new Set([...scope.subBrandIds, ...historicalSubBrandIds])];
    }
  }

  if (!contracts?.length) {
    throw routeError(403, 'Only customers with an Activated, Redeem, or Renew contract can sign in');
  }
  if (!scope?.brandId || !scope.subBrandIds?.length) {
    scope = getContractScope(contracts);
  }

  const phoneNumbers = [...new Set(contracts
    .flatMap(getContractPhoneNumbers)
    .map(normalizeCustomerPhone)
    .filter(Boolean))];
  if (!phoneNumbers.length) {
    throw routeError(403, 'No registered customer phone number was found. Please contact staff to update the customer record.');
  }

  return { credential, contracts, scope, customerId: resolvedCustomerId, phoneNumbers };
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  return next();
});

router.post('/lookup', async (req, res, next) => {
  try {
    if (appConnection.readyState !== 1) throw routeError(503, 'Customer data is temporarily unavailable');
    const user = getTelegramUser(req);
    const qrPayload = typeof req.body?.qrPayload === 'string' ? req.body.qrPayload.trim() : '';
    const legacyToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    const customerId = typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
    if (Boolean(qrPayload || legacyToken) === Boolean(customerId) || (qrPayload && legacyToken)) {
      throw routeError(400, 'Provide a Customer Portal QR code or a Customer ID');
    }
    if (customerId.length > 100) throw routeError(400, 'A valid Customer ID is required');

    const customer = await findCustomerForLookup({ qrPayload: qrPayload || legacyToken, customerId });
    await CustomerPortalTelegramChallenge.deleteMany({
      telegramUserId: String(user.id),
      status: { $ne: 'completed' },
    }).exec();
    const challenge = await CustomerPortalTelegramChallenge.create({
      telegramUserId: String(user.id),
      customerId: customer.customerId,
      brandId: customer.scope.brandId,
      subBrandIds: customer.scope.subBrandIds,
      credentialId: customer.credential?._id || null,
      phoneNumbers: customer.phoneNumbers,
      status: 'awaiting_confirmation',
      expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
    });

    const summary = summarizeEligibleCustomer(customer.contracts, customer.customerId);
    return res.json({
      challengeId: String(challenge._id),
      customer: {
        customerId: summary.customerId,
        name: summary.name,
        nameEn: summary.nameEn,
        nameKh: summary.nameKh,
        contractNumber: summary.contractNumber,
        product: summary.product,
        deviceModel: summary.deviceModel,
        status: summary.status,
        redemptionType: summary.redemptionType,
        phoneHint: summary.phoneHint,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/confirm', async (req, res, next) => {
  try {
    const user = getTelegramUser(req);
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    if (!mongoose.isValidObjectId(challengeId)) throw routeError(400, 'A valid sign-in confirmation is required');
    const challenge = await CustomerPortalTelegramChallenge.findOne({
      _id: challengeId,
      telegramUserId: String(user.id),
      status: 'awaiting_confirmation',
      expiresAt: { $gt: new Date() },
    }).exec();
    if (!challenge) throw routeError(409, 'This confirmation expired. Please try the QR or Customer ID again.');

    challenge.status = 'pending_contact';
    challenge.expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
    await challenge.save();
    try {
      await requestCustomerPortalContact(String(user.id));
    } catch (error) {
      challenge.status = 'awaiting_confirmation';
      challenge.expiresAt = new Date(Date.now() + CHALLENGE_TTL_MS);
      await challenge.save();
      throw error;
    }
    return res.json({ contactRequested: true });
  } catch (error) {
    return next(error);
  }
});

router.post('/cancel', async (req, res, next) => {
  try {
    const user = getTelegramUser(req);
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
    if (!mongoose.isValidObjectId(challengeId)) throw routeError(400, 'A valid sign-in confirmation is required');
    await CustomerPortalTelegramChallenge.deleteOne({
      _id: challengeId,
      telegramUserId: String(user.id),
      status: { $ne: 'completed' },
    }).exec();
    return res.json({ cancelled: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/session', async (req, res, next) => {
  try {
    if (appConnection.readyState !== 1) throw routeError(503, 'Customer data is temporarily unavailable');
    const user = getTelegramUser(req);
    const link = await CustomerPortalTelegramLink.findOne({
      telegramUserId: String(user.id),
      active: true,
    }).lean().exec();
    if (!link) return res.json({ authenticated: false });

    const scope = getCredentialScope(link);
    const eligibleContracts = await findEligibleCustomerContracts(link.customerId, scope);
    if (!eligibleContracts.length) {
      return res.json({ authenticated: false, reason: 'not_eligible' });
    }
    const hasVerifiedIdentity = eligibleContracts.some((contract) => (
      matchesCustomerPortalTelegramLink(contract, user.id, link.phone)
    ));
    if (!hasVerifiedIdentity) {
      return res.json({ authenticated: false, reason: 'identity_mismatch' });
    }
    const brand = await Brand.findById(link.brandId).select('_id').lean().exec();
    if (!brand) return res.json({ authenticated: false, reason: 'not_eligible' });

    const sessionToken = createCustomerPortalSession({
      _id: `telegram:${link._id}`,
      sessionVersion: link.sessionVersion,
    });
    setPortalSessionCookie(res, sessionToken, 30 * 24 * 60 * 60);
    return res.json({ authenticated: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
