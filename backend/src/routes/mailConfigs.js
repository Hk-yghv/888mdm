import { Router } from 'express';
import mongoose from 'mongoose';
import Contract from '../models/Contract.js';
import MailConfig from '../models/MailConfig.js';
import MailConfigEditHistory from '../models/MailConfigEditHistory.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { decryptMailConfigSecret, encryptMailConfigSecret } from '../utils/mailConfigEncryption.js';
import { getMailConfigEditChanges } from '../utils/mailConfigEditHistory.js';
import { getMailConfigDeviceHistory, getMailConfigDeviceSummary } from '../utils/mailConfigDevices.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  getMaxListOrderNumber,
  parseListPagination,
} from '../utils/listPagination.js';

const router = Router();
const SETTINGS_ROUTE = '/settings/mail_config/list';
const CONFIG_TYPES = new Set(['Mail', 'iCloud', 'Apple ID', 'Apple Business']);
const SECRET_FIELDS = [
  ['oldPassword', 'oldPasswordEncrypted', 'Old Password'],
  ['newPassword', 'newPasswordEncrypted', 'New Password'],
  ['twoFactor', 'twoFactorEncrypted', 'Two Factor'],
  ['pin', 'pinEncrypted', 'Pin'],
];

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requirePermission(req, res, action) {
  if (req.isSuperAdmin) return true;
  const permissions = req.account?.permissions || {};
  if (!Object.keys(permissions).length) return true;
  if (permissions[SETTINGS_ROUTE]?.read === true
    && (!action || permissions[SETTINGS_ROUTE]?.[action] === true)) {
    return true;
  }
  res.status(403).json({ message: `Mail Config ${action || 'read'} permission is required` });
  return false;
}

function requireTenant(req, res) {
  if (req.brandId && req.subBrandId && !req.allSubBrands) return true;
  res.status(409).json({ message: 'Select a Brand and Subbrand before managing Mail Config' });
  return false;
}

function readText(value, label, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) throw requestError(`${label} is required`);
    return '';
  }
  if (typeof value !== 'string') throw requestError(`${label} must be text`);
  const text = value.trim();
  if (required && !text) throw requestError(`${label} is required`);
  if (text.length > maxLength) throw requestError(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

function readPhoneNumbers(value, label = 'Phone number') {
  if (!Array.isArray(value)) throw requestError(`${label} must be a list`);
  return value.map((phoneNumber) => readText(phoneNumber, label, 50)).filter(Boolean);
}

function readPhoneNumberLimit(value, fallback = 1) {
  if (value === undefined) return fallback;
  const number = typeof value === 'number' ? value : Number(value);
  if (!Number.isSafeInteger(number) || number < 0 || number > 50) {
    throw requestError('Phone number slots must be a whole number from 0 to 50');
  }
  return number;
}

function readSecretValues(body, existing = null) {
  const values = {};
  SECRET_FIELDS.forEach(([bodyKey, modelKey, label]) => {
    const clearKey = `clear${bodyKey[0].toUpperCase()}${bodyKey.slice(1)}`;
    if (body[clearKey] !== undefined && typeof body[clearKey] !== 'boolean') {
      throw requestError(`${clearKey} must be true or false`);
    }
    if (body[clearKey]) {
      values[modelKey] = '';
      return;
    }
    const value = readText(body[bodyKey], label, 1000);
    if (value) values[modelKey] = encryptMailConfigSecret(value);
    else if (!existing) values[modelKey] = '';
  });
  return values;
}

function buildValues(body, existing = null) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Mail Config details must be an object');
  }
  if (!CONFIG_TYPES.has(body.type || existing?.type)) {
    throw requestError('Select a valid Mail Config type');
  }

  const type = body.type || existing?.type;
  if (existing && type !== existing.type) throw requestError('Mail Config type cannot be changed');
  const phoneNumbers = body.phoneNumbers === undefined
    ? existing?.phoneNumbers || []
    : readPhoneNumbers(body.phoneNumbers);
  const phoneNumberLimit = readPhoneNumberLimit(body.phoneNumberLimit, existing?.phoneNumberLimit ?? 1);
  if (phoneNumbers.length > phoneNumberLimit) {
    throw requestError('Phone number slots cannot be fewer than the entered phone numbers');
  }

  return {
    type,
    name: readText(body.name ?? existing?.name, 'Name', 120, true),
    account: readText(body.account ?? existing?.account, type, 200, true),
    phoneNumbers,
    phoneNumberLimit,
    description: readText(body.description ?? existing?.description ?? '', 'Description', 1000),
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
    ...readSecretValues(body, existing),
  };
}

function toPublicConfig(config, deviceSummary = {}) {
  const value = config.toObject ? config.toObject() : config;
  return {
    _id: String(value._id),
    configId: value.configId,
    orderNum: value.orderNum ?? null,
    type: value.type,
    name: value.name,
    account: value.account,
    oldPasswordConfigured: Boolean(value.oldPasswordEncrypted),
    newPasswordConfigured: Boolean(value.newPasswordEncrypted),
    twoFactorConfigured: Boolean(value.twoFactorEncrypted),
    pinConfigured: Boolean(value.pinEncrypted),
    phoneNumbers: value.phoneNumbers || [],
    phoneNumberLimit: value.phoneNumberLimit ?? 1,
    description: value.description || '',
    createBy: value.createBy || '',
    createdAt: value.createdAt || null,
    updatedAt: value.updatedAt || null,
    ...deviceSummary,
  };
}

function getConfigFilter(req) {
  return { brandId: req.brandId, subBrandId: req.subBrandId };
}

async function getRelatedContracts(configIds) {
  if (!configIds.length) return [];
  return Contract.find({
    $or: [
      { 'mailConfig.id': { $in: configIds } },
      { 'mailConfigHistory.configId': { $in: configIds } },
    ],
  })
    .select('_id contractNumber status deviceStatus data.deviceModel data.serialNumber data.imei mailConfig mailConfigHistory createdAt updatedAt')
    .lean();
}

router.use((_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.get('/', async (req, res, next) => {
  try {
    if (!requirePermission(req, res) || !requireTenant(req, res)) return;
    const type = req.query.type;
    if (type && !CONFIG_TYPES.has(type)) {
      return res.status(400).json({ message: 'Invalid Mail Config type' });
    }

    const scopeFilter = {
      ...getConfigFilter(req),
      ...(type ? { type } : {}),
    };
    const filter = { ...scopeFilter };
    const pagination = parseListPagination(req.query);
    const searchFilter = buildListSearch(req.query.search, [
      'configId',
      'name',
      'account',
      'phoneNumbers',
      'description',
      'createBy',
    ]);
    if (searchFilter) filter.$and = [searchFilter];
    const result = await executeListQuery(
      MailConfig.find(filter).sort(getSettingsOrderSort(req.query.order)),
      MailConfig,
      filter,
      pagination,
    );
    const configs = result.items;
    const contracts = await getRelatedContracts(configs.map(({ _id }) => String(_id)));
    return res.json({
      ...formatListResponse('configs', {
        ...result,
        items: configs.map((config) => toPublicConfig(
          config,
          getMailConfigDeviceSummary(config._id, contracts),
        )),
      }),
      ...(pagination ? { maxOrderNum: await getMaxListOrderNumber(MailConfig, scopeFilter) } : {}),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/history', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'history') || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const config = await MailConfig.findOne({
      _id: req.params.id,
      ...getConfigFilter(req),
    }).select('_id');
    if (!config) return res.status(404).json({ message: 'Mail Config was not found' });

    const contracts = await Contract.find({
      $or: [
        { 'mailConfig.id': String(config._id) },
        { 'mailConfigHistory.configId': String(config._id) },
      ],
    })
      .select('_id contractNumber status deviceStatus data.deviceModel data.serialNumber data.imei mailConfig mailConfigHistory createdAt updatedAt')
      .lean();
    return res.json({ devices: getMailConfigDeviceHistory(config._id, contracts) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/edit-history', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'history') || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const config = await MailConfig.findOne({
      _id: req.params.id,
      ...getConfigFilter(req),
    }).select('_id');
    if (!config) return res.status(404).json({ message: 'Mail Config was not found' });

    const history = await MailConfigEditHistory.find({
      mailConfigId: config._id,
      ...getConfigFilter(req),
    }).sort({ changedAt: -1, _id: -1 }).lean();
    return res.json({
      history: history.map(({ _id, changedAt, changedBy, changes }) => ({
        _id: String(_id),
        changedAt,
        changedBy,
        changes,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/secrets', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'view_secrets') || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const config = await MailConfig.findOne({
      _id: req.params.id,
      ...getConfigFilter(req),
    }).select('oldPasswordEncrypted newPasswordEncrypted twoFactorEncrypted pinEncrypted');
    if (!config) return res.status(404).json({ message: 'Mail Config was not found' });

    const reveal = (encrypted) => encrypted ? decryptMailConfigSecret(encrypted) : '';
    return res.json({
      secrets: {
        oldPassword: reveal(config.oldPasswordEncrypted),
        newPassword: reveal(config.newPasswordEncrypted),
        twoFactor: reveal(config.twoFactorEncrypted),
        pin: reveal(config.pinEncrypted),
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!requirePermission(req, res) || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const config = await MailConfig.findOne({
      _id: req.params.id,
      ...getConfigFilter(req),
    }).lean();
    if (!config) return res.status(404).json({ message: 'Mail Config was not found' });
    return res.json({ config: toPublicConfig(config) });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'create') || !requireTenant(req, res)) return;
    const values = buildValues(req.body);
    const sequence = await nextSequenceValue('mailConfig');
    const configId = `MCF-${String(sequence).padStart(8, '0')}`;
    const valuesForOrder = { brandId: req.brandId, subBrandId: req.subBrandId, type: values.type };
    const orderNum = await nextSettingsOrderNumber(MailConfig, `mailConfig:${req.brandId}:${req.subBrandId}:${values.type}`, valuesForOrder);
    const config = await MailConfig.create({
      ...values,
      configId,
      orderNum,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
      createBy: req.account.name || req.account.username || req.account.accountId || String(req.account._id),
    });
    return res.status(201).json({ config: toPublicConfig(config) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This Mail Config ID already exists' });
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'edit') || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const session = await MailConfig.startSession();
    let config;
    try {
      await session.withTransaction(async () => {
        const filter = { _id: req.params.id, ...getConfigFilter(req) };
        const existing = await MailConfig.findOne(filter).session(session);
        if (!existing) throw requestError('Mail Config was not found', 404);

        const values = buildValues(req.body, existing);
        const changes = getMailConfigEditChanges(existing, req.body, values);
        config = await MailConfig.findOneAndUpdate(
          filter,
          { $set: values },
          { new: true, runValidators: true, session },
        );
        if (!config) throw requestError('Mail Config changed while saving; refresh and retry', 409);

        if (changes.length) {
          await MailConfigEditHistory.create([{
            mailConfigId: existing._id,
            configId: existing.configId,
            type: existing.type,
            brandId: req.brandId,
            subBrandId: req.subBrandId,
            changedBy: req.account.name || req.account.username || req.account.accountId || String(req.account._id),
            changes,
          }], { session });
        }
      });
    } finally {
      await session.endSession();
    }
    return res.json({ config: toPublicConfig(config) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!requirePermission(req, res, 'delete') || !requireTenant(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid Mail Config ID' });
    }
    const config = await MailConfig.findOne({
      _id: req.params.id,
      ...getConfigFilter(req),
    });
    if (!config) return res.status(404).json({ message: 'Mail Config was not found' });

    const hasAttachedDevice = await Contract.exists({
      'mailConfig.id': String(config._id),
      deviceStatus: { $in: ['Enroled', 'Pending Unenrole'] },
    });
    if (hasAttachedDevice) {
      return res.status(409).json({
        message: 'This Mail Config cannot be deleted while a device is attached. Remove the device config first.',
      });
    }

    await Contract.updateMany(
      { 'mailConfig.id': String(config._id) },
      { $set: { mailConfig: null } },
    );
    await config.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
