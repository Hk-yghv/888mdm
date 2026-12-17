import { Router } from 'express';
import mongoose from 'mongoose';
import Contract from '../models/Contract.js';
import Brand from '../models/Brand.js';
import CustomerPortalCredential from '../models/CustomerPortalCredential.js';
import CustomerPortalTelegramLink from '../models/CustomerPortalTelegramLink.js';
import { appConnection } from '../db/connections.js';
import { requireAccountAuth, requireSubBrandContext } from '../middleware/accountAuth.js';
import { getTenantContext, runWithTenantContext } from '../middleware/tenantContext.js';
import { findEligibleCustomerContracts } from '../utils/customerPortalEligibility.js';
import {
  createCustomerPortalQrToken,
  createCustomerPortalSession,
  CUSTOMER_PORTAL_SESSION_TTL_SECONDS,
  decryptCustomerPortalToken,
  encryptCustomerPortalToken,
  hashCustomerPortalToken,
  serializeCustomerPortalContracts,
  verifyCustomerPortalSession,
} from '../utils/customerPortal.js';

const router = Router();
const PORTAL_COOKIE = 'customer_portal_session';
const CUSTOMER_ROUTE = '/customer';
const CONTRACT_FIELDS = [
  '_id',
  'status',
  'contractNumber',
  'registrationDate',
  'createdAt',
  'redemption.status',
  'redemption.type',
  'redemption.redeemedAt',
  'disbursement.date',
  'disbursement.time',
  'disbursement.recordedAt',
  'disbursement.amount',
  'disbursement.dvReceipt',
  'disbursement.paymentMethod2',
  'paymentMethod2',
  'paymentSchedule.amount',
  'paymentSchedule.principalInstallmentRate',
  'paymentSchedule.interestRate',
  'paymentSchedule.termMonths',
  'paymentSchedule.termPeriods',
  'paymentSchedule.rows',
  'data.customerId',
  'data.nameEn',
  'data.nameKh',
  'data.gender',
  'data.dob',
  'data.phones',
  'data.phone',
  'data.telephone',
  'data.idType',
  'data.idNumber',
  'data.relativePhones',
  'data.currentHouse',
  'data.currentStreet',
  'data.currentVillage',
  'data.currentCommune',
  'data.currentDistrict',
  'data.currentProvince',
  'data.birthHouse',
  'data.birthStreet',
  'data.birthVillage',
  'data.birthCommune',
  'data.birthDistrict',
  'data.birthProvince',
  'data.brand',
  'data.subBrand',
  'data.product',
  'data.deviceModel',
  'data.modelNumber',
  'data.version',
  'data.color',
  'data.capacity',
  'data.serialNumber',
  'data.imei',
  'data.principal',
  'data.pawnPrice',
  'data.interestRate',
  'data.term',
  'data.frequency',
  'data.frequencyCode',
].join(' ');

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Content-Type-Options', 'nosniff');
  return next();
});

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireQrPermission(req) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  const permission = permissions[CUSTOMER_ROUTE];
  if (permission?.read !== true || permission.portal_qr !== true) {
    throw routeError(403, 'Customer QR access permission is required');
  }
}

function getCookie(req, name) {
  const cookies = String(req.headers.cookie || '').split(';');
  const cookie = cookies.find((item) => item.trim().startsWith(`${name}=`));
  if (!cookie) return '';
  const value = cookie.trim().slice(name.length + 1);
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

function getPortalCookieAttributes(maxAge) {
  const sameSite = process.env.SESSION_COOKIE_SAME_SITE || 'Lax';
  if (!['Strict', 'Lax', 'None'].includes(sameSite)) {
    throw routeError(503, 'SESSION_COOKIE_SAME_SITE must be Strict, Lax, or None');
  }
  const secure = process.env.NODE_ENV === 'production' || sameSite === 'None';
  return `HttpOnly; SameSite=${sameSite}; Path=/api/customer-portal; Max-Age=${maxAge};${secure ? ' Secure;' : ''}`;
}

function setPortalSessionCookie(res, sessionToken) {
  res.setHeader(
    'Set-Cookie',
    `${PORTAL_COOKIE}=${encodeURIComponent(sessionToken)}; ${getPortalCookieAttributes(CUSTOMER_PORTAL_SESSION_TTL_SECONDS)}`,
  );
}

function clearPortalSessionCookie(res) {
  res.setHeader('Set-Cookie', `${PORTAL_COOKIE}=; ${getPortalCookieAttributes(0)}`);
}

async function getPortalSessionCredential(req, res) {
  const session = verifyCustomerPortalSession(getCookie(req, PORTAL_COOKIE));
  if (!session) {
    clearPortalSessionCookie(res);
    throw routeError(401, 'Scan your Customer QR code to sign in');
  }
  if (session.sub.startsWith('telegram:')) {
    const linkId = session.sub.slice('telegram:'.length);
    const link = mongoose.isValidObjectId(linkId)
      ? await CustomerPortalTelegramLink.findById(linkId)
        .select('_id telegramUserId customerId brandId subBrandIds phone sessionVersion active')
        .lean()
        .exec()
      : null;
    if (!link
      || !link.active
      || Number(link.sessionVersion) !== session.version) {
      clearPortalSessionCookie(res);
      throw routeError(401, 'Your Telegram Customer Portal session has expired');
    }
    return { ...link, isTelegramSession: true };
  }
  const credential = await CustomerPortalCredential.findById(session.sub)
    .select('_id customerId brandId subBrandIds sessionVersion revokedAt')
    .lean()
    .exec();
  if (!credential
    || credential.revokedAt
    || Number(credential.sessionVersion) !== session.version) {
    clearPortalSessionCookie(res);
    throw routeError(401, 'This Customer QR access has been revoked or replaced');
  }
  return credential;
}

function getCredentialTenantContext(credential) {
  const subBrandIds = (credential.subBrandIds || []).map(String);
  return {
    brandId: String(credential.brandId),
    subBrandId: subBrandIds[0] || '',
    availableSubBrandIds: subBrandIds,
    allSubBrands: true,
    isSuperAdmin: false,
  };
}

router.post('/session/qr', async (req, res, next) => {
  try {
    if (appConnection.readyState !== 1) {
      throw routeError(503, 'Customer sign-in is temporarily unavailable');
    }
    const qrPayload = typeof req.body?.qrPayload === 'string'
      ? req.body.qrPayload.trim()
      : typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!qrPayload || qrPayload.length > 512) {
      throw routeError(401, 'This Customer QR code is invalid');
    }
    let token = qrPayload;
    if (qrPayload.includes('.')) {
      try {
        token = decryptCustomerPortalToken(qrPayload);
      } catch (error) {
        if (error.status) throw error;
        throw routeError(401, 'This Customer QR code is invalid');
      }
    }
    if (token.length < 40 || token.length > 100) {
      throw routeError(401, 'This Customer QR code is invalid');
    }
    const credential = await CustomerPortalCredential.findOne({
      tokenHash: hashCustomerPortalToken(token),
      revokedAt: null,
    })
      .select('_id customerId brandId subBrandIds sessionVersion')
      .lean()
      .exec();
    if (!credential) throw routeError(401, 'This Customer QR code has been revoked or replaced');
    const eligibleContracts = await findEligibleCustomerContracts(
      credential.customerId,
      { brandId: credential.brandId, subBrandIds: credential.subBrandIds },
    );
    if (!eligibleContracts.length) {
      throw routeError(403, 'Only customers with an Activated, Redeem, or Renew contract can sign in');
    }

    setPortalSessionCookie(res, createCustomerPortalSession(credential));
    return res.json({ authenticated: true });
  } catch (error) {
    return next(error);
  }
});

router.post('/session/logout', async (req, res, next) => {
  try {
    const session = verifyCustomerPortalSession(getCookie(req, PORTAL_COOKIE));
    if (session?.sub.startsWith('telegram:')) {
      const linkId = session.sub.slice('telegram:'.length);
      if (mongoose.isValidObjectId(linkId)) {
        await CustomerPortalTelegramLink.findOneAndUpdate(
          { _id: linkId, sessionVersion: session.version },
          { $set: { active: false }, $inc: { sessionVersion: 1 } },
        ).exec();
      }
    }
    clearPortalSessionCookie(res);
    return res.json({ loggedOut: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/me', async (req, res, next) => {
  try {
    if (appConnection.readyState !== 1) {
      throw routeError(503, 'Customer data is temporarily unavailable');
    }
    const credential = await getPortalSessionCredential(req, res);
    const tenantContext = getCredentialTenantContext(credential);
    if (!tenantContext.subBrandId) throw routeError(403, 'This Customer QR code has no active data scope');

    const eligibleContracts = await findEligibleCustomerContracts(
      credential.customerId,
      { brandId: credential.brandId, subBrandIds: credential.subBrandIds },
    );
    if (!eligibleContracts.length) {
      clearPortalSessionCookie(res);
      throw routeError(403, 'Only customers with an Activated, Redeem, or Renew contract can sign in');
    }

    const [contracts, brand] = await Promise.all([
      runWithTenantContext(tenantContext, () => Contract.find({
        'data.customerId': credential.customerId,
      })
        .select(CONTRACT_FIELDS)
        .sort({ createdAt: 1, _id: 1 })
        .lean()
        .exec()),
      Brand.findById(credential.brandId).select('dailyPenaltyAmount').lean().exec(),
    ]);
    if (!contracts.length) throw routeError(404, 'Customer contract history was not found');

    const publicContracts = serializeCustomerPortalContracts(contracts, {
      dailyPenaltyAmount: brand?.dailyPenaltyAmount ?? 1,
    });
    const customer = publicContracts[publicContracts.length - 1].data;
    return res.json({
      customer: {
        ...customer,
        customerId: credential.customerId,
      },
      contracts: publicContracts,
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/credentials', requireAccountAuth, requireSubBrandContext, async (req, res, next) => {
  try {
    requireQrPermission(req);
    if (appConnection.readyState !== 1) {
      throw routeError(503, 'Customer QR storage is temporarily unavailable');
    }
    if (!mongoose.isValidObjectId(req.brandId) || !mongoose.isValidObjectId(req.subBrandId)) {
      throw routeError(409, 'Select a Brand and Subbrand before creating a Customer QR code');
    }
    const customerId = typeof req.body?.customerId === 'string' ? req.body.customerId.trim() : '';
    if (!customerId || customerId.length > 100) {
      throw routeError(400, 'A valid Customer ID is required');
    }
    const subBrandIds = [...new Set((req.availableSubBrandIds || []).map(String))];
    if (!subBrandIds.length) throw routeError(403, 'No accessible Subbrands are available for this Customer');

    const tenantContext = {
      ...getTenantContext(),
      allSubBrands: true,
      availableSubBrandIds: subBrandIds,
    };
    const customerExists = await runWithTenantContext(tenantContext, () => Contract.exists({
      'data.customerId': customerId,
    }).exec());
    if (!customerExists) throw routeError(404, 'Customer was not found in your accessible Subbrands');

    const token = createCustomerPortalQrToken();
    const credential = await CustomerPortalCredential.findOneAndUpdate(
      { brandId: req.brandId, customerId },
      {
        $set: {
          tokenHash: hashCustomerPortalToken(token),
          tokenEncrypted: encryptCustomerPortalToken(token),
          subBrandIds,
          createdBy: String(req.account?._id || req.account?.accountId || 'Unknown'),
          revokedAt: null,
        },
        $inc: { sessionVersion: 1 },
      },
      { new: true, upsert: true, setDefaultsOnInsert: false, runValidators: true },
    )
      .select('_id sessionVersion +tokenEncrypted')
      .lean()
      .exec();

    return res.status(201).json({
      qrPayload: credential.tokenEncrypted,
      credentialId: String(credential._id),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/credentials/:customerId', requireAccountAuth, requireSubBrandContext, async (req, res, next) => {
  try {
    requireQrPermission(req);
    if (appConnection.readyState !== 1) {
      throw routeError(503, 'Customer QR storage is temporarily unavailable');
    }
    const customerId = typeof req.params.customerId === 'string' ? req.params.customerId.trim() : '';
    if (!customerId || customerId.length > 100) {
      throw routeError(400, 'A valid Customer ID is required');
    }
    const subBrandIds = (req.availableSubBrandIds || []).map(String);
    const credential = await CustomerPortalCredential.findOne({
      brandId: req.brandId,
      customerId,
      subBrandIds: { $in: subBrandIds },
      revokedAt: null,
    })
      .select('_id +tokenEncrypted')
      .lean()
      .exec();
    if (!credential) return res.json({ active: false });
    return res.json({ active: true, qrPayload: credential.tokenEncrypted });
  } catch (error) {
    return next(error);
  }
});

router.delete('/credentials/:customerId', requireAccountAuth, requireSubBrandContext, async (req, res, next) => {
  try {
    requireQrPermission(req);
    if (appConnection.readyState !== 1) {
      throw routeError(503, 'Customer QR storage is temporarily unavailable');
    }
    const customerId = typeof req.params.customerId === 'string' ? req.params.customerId.trim() : '';
    if (!customerId || customerId.length > 100) {
      throw routeError(400, 'A valid Customer ID is required');
    }
    const subBrandIds = (req.availableSubBrandIds || []).map(String);
    const credential = await CustomerPortalCredential.findOneAndUpdate(
      {
        brandId: req.brandId,
        customerId,
        subBrandIds: { $in: subBrandIds },
        revokedAt: null,
      },
      { $set: { revokedAt: new Date() }, $inc: { sessionVersion: 1 } },
      { new: true },
    )
      .select('_id')
      .lean()
      .exec();
    if (!credential) throw routeError(404, 'No active Customer QR access was found');
    return res.json({ revoked: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
