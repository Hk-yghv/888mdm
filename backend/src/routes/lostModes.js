import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import Contract from '../models/Contract.js';
import LostModeBotSetting from '../models/LostModeBotSetting.js';
import LostModeSetting from '../models/LostModeSetting.js';
import TelegramBot from '../models/TelegramBot.js';
import Account from '../models/Account.js';
import { renderAlertDescription, sendLostModeAlert } from '../services/telegramAlerts.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { encryptTelegramBotToken } from '../utils/telegramBotToken.js';
import { isValidBotSendTime } from '../utils/botSendTime.js';
import { isWorkflowAlertCode, WORKFLOW_ALERT_CODE_SET } from '../utils/workflowAlertCodes.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import { parseContractListQuery } from '../utils/contractListQuery.js';
import { getContractTenantFilter } from '../middleware/tenantContext.js';
import { getLostModeFinancialSnapshot } from '../utils/lostModeFinancialSnapshot.js';
import { getContractSystemIdentifier } from '../utils/contractSystemIdentifier.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  getMaxListOrderNumber,
  parseListPagination,
  readListSearch,
} from '../utils/listPagination.js';

const router = Router();
const ACTION_CONTRACT_STATUSES = ['activated', 'pending_redeem'];

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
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

function getAlertType(code) {
  if (code.startsWith('WF_')) return 'WF';
  if (code.startsWith('INS_')) return 'INS';
  if (code.startsWith('DFF_')) return 'DFF';
  return 'LMS';
}

function readDays(value, label, fallback) {
  const days = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(days) || days < 0 || days > 365) {
    throw requestError(`${label} must be a whole number between 0 and 365`);
  }
  return days;
}

function buildLostModeValues(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Lost Mode details must be an object');
  }
  const code = readText(body.code, 'Code', 50, true).toUpperCase();
  if (!/^[A-Z0-9_-]+$/.test(code)) throw requestError('Code may contain only letters, numbers, hyphens, and underscores');
  const singleDayBefore = code.match(/^INS_BEFORE_DUE_(\d+)$/);
  if (singleDayBefore && (!Number.isSafeInteger(Number(singleDayBefore[1])) || Number(singleDayBefore[1]) > 365)) {
    throw requestError('INS_BEFORE_DUE day value must be between 0 and 365');
  }
  if (code.startsWith('WF_') && !WORKFLOW_ALERT_CODE_SET.has(code)) {
    throw requestError(`Workflow Code Alert must be one of: ${[...WORKFLOW_ALERT_CODE_SET].join(', ')}`);
  }
  if (!mongoose.isValidObjectId(body.brandId)) throw requestError('Select a valid Brand');
  const alertType = getAlertType(code);
  const phoneNumber = readText(body.phoneNumber, 'Phone Number', 50, alertType === 'LMS');
  if (typeof body.sendOnDayOffStart !== 'undefined' && typeof body.sendOnDayOffStart !== 'boolean') {
    throw requestError('Send on Day Off start must be true or false');
  }
  return {
    code,
    brandId: body.brandId,
    description: readText(body.description, 'Description', 1000, true),
    phoneNumber,
    daysBeforeDue: readDays(body.daysBeforeDue, 'Days before due date', 3),
    daysAfterDue: readDays(body.daysAfterDue, 'Days after due date', 7),
    daysBeforeDayOff: readDays(body.daysBeforeDayOff, 'Days before Day Off', 1),
    sendOnDayOffStart: body.sendOnDayOffStart ?? true,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
}

function buildTelegramBotValues(body, requireToken) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Telegram Bot details must be an object');
  }
  if (!mongoose.isValidObjectId(body.brandId)) throw requestError('Select a valid Brand');
  const token = readText(body.token, 'Token', 256, requireToken);
  const values = {
    brandId: body.brandId,
    name: readText(body.name, 'Name', 120, true),
    username: readText(body.username, 'Username', 120, true),
    description: readText(body.description, 'Description', 1000),
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
  if (token) values.tokenEncrypted = encryptTelegramBotToken(token);
  return values;
}

function publicTelegramBot(bot) {
  const values = typeof bot.toObject === 'function' ? bot.toObject() : { ...bot };
  const tokenConfigured = Boolean(values.tokenEncrypted);
  delete values.tokenEncrypted;
  return { ...values, tokenConfigured };
}

async function buildBotValues(body, currentBrandId) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Bot Send details must be an object');
  }
  if (!mongoose.isValidObjectId(body.lostModeSettingId)) {
    throw requestError('Select a valid Lost Mode code');
  }
  if (!mongoose.isValidObjectId(body.botId)) throw requestError('Select a Telegram Bot');
  const [lostModeSetting, telegramBot] = await Promise.all([
    LostModeSetting.findOne({ _id: body.lostModeSettingId, brandId: currentBrandId }).select('brandId code'),
    TelegramBot.findOne({ _id: body.botId, brandId: currentBrandId }).select('brandId'),
  ]);
  if (!lostModeSetting) throw requestError('Selected Lost Mode code was not found');
  if (!telegramBot) throw requestError('Selected Telegram Bot was not found');
  if (String(lostModeSetting.brandId) !== String(telegramBot.brandId)) {
    throw requestError('Selected Telegram Bot must belong to the same Brand as the Code Alert/Send');
  }
  const telegramId = readText(body.telegramId, 'Telegram ID', 64, true);
  if (!/^-?\d+$/.test(telegramId)) throw requestError('Telegram ID must contain only digits and an optional leading minus sign');
  const topicId = readText(body.topicId, 'Topic ID', 20);
  if (topicId && (!/^\d+$/.test(topicId) || !Number.isSafeInteger(Number(topicId)) || Number(topicId) <= 0)) {
    throw requestError('Topic ID must be a positive whole number');
  }
  const sendTime = isWorkflowAlertCode(lostModeSetting.code)
    ? 'Now'
    : body.sendTime === undefined || body.sendTime === ''
      ? '08:00'
      : readText(body.sendTime, 'Send time', 5, true);
  if (!isValidBotSendTime(sendTime, lostModeSetting.code)) {
    const isLmsCode = typeof lostModeSetting.code === 'string'
      && lostModeSetting.code.trim().toUpperCase().startsWith('LMS_');
    if (sendTime === 'Now' && !isLmsCode && !isWorkflowAlertCode(lostModeSetting.code)) {
      throw requestError('Now is only available for LMS_ and WF_ Code Alert/Send settings');
    }
    throw requestError('Send time must be HH:mm, or Now for an LMS_ or WF_ alert');
  }
  const values = {
    lostModeSettingId: body.lostModeSettingId,
    botId: body.botId,
    brandId: telegramBot.brandId,
    telegramId,
    topicId,
    sendTime,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
  if (body.description !== undefined) values.description = readText(body.description, 'Description', 1000);
  return values;
}

function formatId(prefix, value) {
  return `${prefix}-${String(value).padStart(8, '0')}`;
}

function handleDuplicate(error, res, label) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: `${label} already exists` });
  return true;
}

function validateActionDetails(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Lost Mode action details must be an object');
  }
  const performedBy = readText(body.performedBy, 'Lost Mode By', 120, true);
  const date = readText(body.date, 'Date', 10, true);
  const time = readText(body.time, 'Time', 10, true);
  const dateMatch = date.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!dateMatch) throw requestError('Date must use DD-MM-YYYY format');
  const [, dayText, monthText, yearText] = dateMatch;
  const dateValue = new Date(Number(yearText), Number(monthText) - 1, Number(dayText));
  if (dateValue.getFullYear() !== Number(yearText)
    || dateValue.getMonth() !== Number(monthText) - 1
    || dateValue.getDate() !== Number(dayText)) {
    throw requestError('Date is invalid');
  }
  if (!/^(0[1-9]|1[0-2]):[0-5]\d (AM|PM)$/.test(time)) {
    throw requestError('Time must use hh:mm AM/PM format');
  }
  return {
    performedBy,
    date,
    time,
    reason: readText(body.reason, 'Reason', 1000),
  };
}

function getAutomaticLostModeDetails(account, now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return {
    performedBy: account?.name || account?.username || 'System',
    date: `${values.day}-${values.month}-${values.year}`,
    time: `${values.hour}:${values.minute} ${values.dayPeriod.toUpperCase()}`,
    reason: '',
  };
}

function requireSuperAdmin(req) {
  if (!req.isSuperAdmin) throw requestError('Only the Super Admin can edit Lost Mode history', 403);
}

function getHistoryField(value) {
  if (value === 'lost') return 'lostModeHistory';
  if (value === 'unlost') return 'unlostModeHistory';
  if (value === 'rejected') return 'rejectedLostModeHistory';
  throw requestError('History type must be lost, unlost, or rejected');
}

function parseHistoryIndex(value) {
  const index = Number(value);
  if (!Number.isInteger(index) || index < 0) throw requestError('Invalid Lost Mode history index');
  return index;
}

function readSnapshotValue(body, field, { integer = false } = {}) {
  if (body[field] === undefined || body[field] === '') return undefined;
  const value = Number(body[field]);
  if (!Number.isFinite(value) || value < 0 || (integer && !Number.isInteger(value))) {
    throw requestError(`${field} must be a non-negative ${integer ? 'whole number' : 'amount'}`);
  }
  return integer ? value : Math.round((value + Number.EPSILON) * 100) / 100;
}

function getBrandName(brand) {
  return typeof brand === 'object' && brand ? brand.name : '';
}

async function ensureConfigurationMatchesBrand(setting, data) {
  if (data.brandId && mongoose.isValidObjectId(data.brandId)) {
    if (String(setting.brandId?._id || setting.brandId) !== String(data.brandId)) {
      throw requestError('Selected Lost Mode configuration does not match the device Brand');
    }
    return;
  }
  const configuredBrandName = getBrandName(setting.brandId).trim().toLocaleLowerCase();
  const contractBrandName = typeof data.brand === 'string' ? data.brand.trim().toLocaleLowerCase() : '';
  if (!configuredBrandName || configuredBrandName !== contractBrandName) {
    throw requestError('Selected Lost Mode configuration does not match the device Brand');
  }
}

router.get('/settings', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/lost_mode/list', 'lost');
    const baseFilter = showAllBrands ? {} : { brandId: req.brandId };
    const filter = { ...baseFilter };
    const search = readListSearch(req.query.search);
    if (search) {
      const [directSearch, matchingBrands] = await Promise.all([
        Promise.resolve(buildListSearch(search, ['lostModeId', 'code', 'description', 'phoneNumber'], [
          'orderNum',
          'daysBeforeDue',
          'daysAfterDue',
          'daysBeforeDayOff',
        ])),
        Brand.find(buildListSearch(search, ['brandId', 'code', 'name'])).select('_id').lean(),
      ]);
      filter.$or = [...directSearch.$or, { brandId: { $in: matchingBrands.map(({ _id }) => _id) } }];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(LostModeSetting.find(filter)
      .populate('brandId', 'brandId code name')
      .sort(getSettingsOrderSort(req.query.order)), LostModeSetting, filter, pagination);
    return res.json({
      ...formatListResponse('settings', result),
      ...(pagination ? {
        maxOrderNum: await getMaxListOrderNumber(LostModeSetting, { brandId: req.brandId }),
      } : {}),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/settings', async (req, res, next) => {
  try {
    const values = buildLostModeValues(req.body);
    if (String(values.brandId) !== req.brandId) throw requestError('Lost Mode settings can only be created in your Brand', 403);
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const lostModeId = formatId('LM', await nextSequenceValue('lostModeId'));
    const orderNum = await nextSettingsOrderNumber(
      LostModeSetting,
      `lostMode:${values.brandId}`,
      { brandId: values.brandId },
    );
    const setting = await LostModeSetting.create({ ...values, lostModeId, orderNum });
    await setting.populate('brandId', 'brandId code name');
    return res.status(201).json({ setting });
  } catch (error) {
    if (handleDuplicate(error, res, 'A Lost Mode setting with this Code and Brand')) return undefined;
    return next(error);
  }
});

router.put('/settings/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Lost Mode setting ID');
    const values = buildLostModeValues(req.body);
    if (String(values.brandId) !== req.brandId) throw requestError('Lost Mode settings can only be assigned to your Brand', 403);
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const setting = await LostModeSetting.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    ).populate('brandId', 'brandId code name');
    if (!setting) return res.status(404).json({ message: 'Lost Mode setting was not found' });
    return res.json({ setting });
  } catch (error) {
    if (handleDuplicate(error, res, 'A Lost Mode setting with this Code and Brand')) return undefined;
    return next(error);
  }
});

router.delete('/settings/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Lost Mode setting ID');
    if (await LostModeBotSetting.exists({ lostModeSettingId: req.params.id, brandId: req.brandId })) {
      return res.status(409).json({ message: 'Delete the related Bot Send settings first' });
    }
    const setting = await LostModeSetting.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!setting) return res.status(404).json({ message: 'Lost Mode setting was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/bots', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/lost_mode/list', 'telegram');
    const baseFilter = showAllBrands ? {} : { brandId: req.brandId };
    const filter = { ...baseFilter };
    const search = readListSearch(req.query.search);
    if (search) {
      const [directSearch, matchingBrands] = await Promise.all([
        Promise.resolve(buildListSearch(search, ['telegramBotId', 'name', 'username', 'description'])),
        Brand.find(buildListSearch(search, ['brandId', 'code', 'name'])).select('_id').lean(),
      ]);
      filter.$or = [...directSearch.$or, { brandId: { $in: matchingBrands.map(({ _id }) => _id) } }];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(TelegramBot.find(filter)
      .select('+tokenEncrypted')
      .populate('brandId', 'brandId code name')
      .sort(getSettingsOrderSort(req.query.order)), TelegramBot, filter, pagination);
    return res.json({
      ...formatListResponse('bots', {
        ...result,
        items: result.items.map(publicTelegramBot),
      }),
      ...(pagination ? {
        maxOrderNum: await getMaxListOrderNumber(TelegramBot, { brandId: req.brandId }),
      } : {}),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/bots', async (req, res, next) => {
  try {
    const values = buildTelegramBotValues(req.body, true);
    if (String(values.brandId) !== req.brandId) throw requestError('Telegram Bots can only be created in your Brand', 403);
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const telegramBotId = formatId('TGB', await nextSequenceValue('telegramBotId'));
    const orderNum = await nextSettingsOrderNumber(
      TelegramBot,
      `telegramBot:${values.brandId}`,
      { brandId: values.brandId },
    );
    const bot = await TelegramBot.create({ ...values, telegramBotId, orderNum });
    await bot.populate('brandId', 'brandId code name');
    return res.status(201).json({ bot: publicTelegramBot(bot) });
  } catch (error) {
    return next(error);
  }
});

router.put('/bots/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Telegram Bot ID');
    const values = buildTelegramBotValues(req.body, false);
    if (String(values.brandId) !== req.brandId) throw requestError('Telegram Bots can only be assigned to your Brand', 403);
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const bot = await TelegramBot.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    )
      .select('+tokenEncrypted')
      .populate('brandId', 'brandId code name');
    if (!bot) return res.status(404).json({ message: 'Telegram Bot was not found' });
    return res.json({ bot: publicTelegramBot(bot) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/bots/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Telegram Bot ID');
    if (await LostModeBotSetting.exists({ botId: req.params.id, brandId: req.brandId })) {
      return res.status(409).json({ message: 'Remove or change the related Bot Send settings first' });
    }
    if (await Account.exists({ telegramBotId: req.params.id, isSuperAdmin: true })) {
      return res.status(409).json({ message: 'This Telegram Bot is required by the protected Administrator Account' });
    }
    if (await Account.exists({ telegramBotId: req.params.id, brandId: req.brandId })) {
      return res.status(409).json({ message: 'Reassign Accounts using this Telegram Bot before deleting it' });
    }
    const bot = await TelegramBot.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!bot) return res.status(404).json({ message: 'Telegram Bot was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/bot-settings', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/lost_mode/list', 'bot');
    const baseFilter = showAllBrands ? {} : { brandId: req.brandId };
    const filter = { ...baseFilter };
    const search = readListSearch(req.query.search);
    if (search) {
      const [directSearch, lostModeSettings, telegramBots, brands] = await Promise.all([
        Promise.resolve(buildListSearch(search, [
          'botSettingId',
          'telegramId',
          'topicId',
          'sendTime',
        ], ['orderNum'])),
        LostModeSetting.find(buildListSearch(search, ['lostModeId', 'code', 'description'])).select('_id').lean(),
        TelegramBot.find(buildListSearch(search, ['telegramBotId', 'name', 'username'])).select('_id').lean(),
        Brand.find(buildListSearch(search, ['brandId', 'code', 'name'])).select('_id').lean(),
      ]);
      filter.$or = [
        ...directSearch.$or,
        { lostModeSettingId: { $in: lostModeSettings.map(({ _id }) => _id) } },
        { botId: { $in: telegramBots.map(({ _id }) => _id) } },
        { brandId: { $in: brands.map(({ _id }) => _id) } },
      ];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(LostModeBotSetting.find(filter)
      .populate('botId', 'telegramBotId name username brandId')
      .populate({ path: 'lostModeSettingId', select: 'lostModeId code brandId', populate: { path: 'brandId', select: 'brandId code name' } })
      .populate('brandId', 'brandId code name')
      .sort(getSettingsOrderSort(req.query.order)), LostModeBotSetting, filter, pagination);
    return res.json({
      ...formatListResponse('settings', result),
      ...(pagination ? {
        maxOrderNum: await getMaxListOrderNumber(LostModeBotSetting, { brandId: req.brandId }),
      } : {}),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/bot-settings', async (req, res, next) => {
  try {
    const values = await buildBotValues(req.body, req.brandId);
    const botSettingId = formatId('LMB', await nextSequenceValue('lostModeBotId'));
    const orderNum = await nextSettingsOrderNumber(
      LostModeBotSetting,
      `lostModeBot:${req.brandId}`,
      { brandId: req.brandId },
    );
    const setting = await LostModeBotSetting.create({
      ...values,
      botSettingId,
      orderNum,
    });
    await setting.populate([
      { path: 'botId', select: 'telegramBotId name username brandId' },
      { path: 'brandId', select: 'brandId code name' },
      { path: 'lostModeSettingId', select: 'lostModeId code brandId', populate: { path: 'brandId', select: 'brandId code name' } },
    ]);
    return res.status(201).json({ setting });
  } catch (error) {
    if (handleDuplicate(error, res, 'A Bot Send setting for this Lost Mode code and Telegram ID')) return undefined;
    return next(error);
  }
});

router.put('/bot-settings/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Bot Send setting ID');
    const values = await buildBotValues(req.body, req.brandId);
    const setting = await LostModeBotSetting.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    );
    if (!setting) return res.status(404).json({ message: 'Bot Send setting was not found' });
    await setting.populate([
      { path: 'botId', select: 'telegramBotId name username brandId' },
      { path: 'brandId', select: 'brandId code name' },
      { path: 'lostModeSettingId', select: 'lostModeId code brandId', populate: { path: 'brandId', select: 'brandId code name' } },
    ]);
    return res.json({ setting });
  } catch (error) {
    if (handleDuplicate(error, res, 'A Bot Send setting for this Lost Mode code and Telegram ID')) return undefined;
    return next(error);
  }
});

router.patch('/bot-settings/:id/active', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Bot Send setting ID');
    if (typeof req.body?.isActive !== 'boolean') throw requestError('Active status must be true or false');
    const setting = await LostModeBotSetting.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: { isActive: req.body.isActive } },
      { new: true, runValidators: true },
    );
    if (!setting) return res.status(404).json({ message: 'Bot Send setting was not found' });
    await setting.populate([
      { path: 'botId', select: 'telegramBotId name username brandId' },
      { path: 'brandId', select: 'brandId code name' },
      { path: 'lostModeSettingId', select: 'lostModeId code brandId', populate: { path: 'brandId', select: 'brandId code name' } },
    ]);
    return res.json({ setting });
  } catch (error) {
    return next(error);
  }
});

router.delete('/bot-settings/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Bot Send setting ID');
    const setting = await LostModeBotSetting.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!setting) return res.status(404).json({ message: 'Bot Send setting was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/devices', async (req, res, next) => {
  try {
    const deviceFilter = {
      $or: [
        { 'data.deviceModel': { $exists: true, $ne: '' } },
        { 'data.serialNumber': { $exists: true, $ne: '' } },
      ],
    };
    const pagination = req.query.paginate === 'true' && req.query.tab === 'action'
      ? parseContractListQuery(req.query)
      : null;
    const filter = pagination
      ? { $and: [
        deviceFilter,
        { status: { $in: ACTION_CONTRACT_STATUSES } },
        pagination.filter,
        getContractTenantFilter(),
      ] }
      : deviceFilter;
    const query = Contract.find(filter)
      .select('_id contractNumber status deviceStatus data.customerId data.nameEn data.nameKh data.brand data.brandId data.subBrand data.deviceModel data.serialNumber data.imei data.lostMode pendingLostMode lostModeHistory unlostModeHistory rejectedLostModeHistory')
      .sort({ createdAt: -1, _id: -1 })
      .lean();
    if (pagination) {
      const [contracts, totalCount] = await Promise.all([
        query.skip(pagination.skip).limit(pagination.limit).exec(),
        Contract.countDocuments(filter).exec(),
      ]);
      return res.json({ contracts, totalCount, page: pagination.page, limit: pagination.limit });
    }
    return res.json({ contracts: await query.exec() });
  } catch (error) {
    return next(error);
  }
});

router.post('/devices/:id/lost', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const { performedBy, date, time, reason } = getAutomaticLostModeDetails(req.account);
    if (!mongoose.isValidObjectId(req.body.lostModeSettingId)) {
      throw requestError('Select a valid Lost Mode configuration');
    }
    const contract = await Contract.findOne({
      _id: req.params.id,
      status: { $in: ACTION_CONTRACT_STATUSES },
    }).select('data contractNumber contractSys disbursement paymentSchedule');
    if (!contract) throw requestError('This contract is no longer eligible for Lost Mode', 409);

    const setting = await LostModeSetting.findOne({ _id: req.body.lostModeSettingId, brandId: req.brandId })
      .populate('brandId', 'brandId code name');
    if (!setting) throw requestError('Selected Lost Mode configuration was not found');
    if (getAlertType(setting.code) !== 'LMS') {
      throw requestError('Select an LMS_ Code Alert/Send configuration for LostMode');
    }
    await ensureConfigurationMatchesBrand(setting, contract.data);
    const snapshot = getLostModeFinancialSnapshot(contract, date, time);

    const historyEntry = {
      alertEventId: new mongoose.Types.ObjectId().toString(),
      performedBy,
      date,
      time,
      reason,
      ...snapshot,
      description: renderAlertDescription(setting.description, {
        name_km: contract.data.nameKh || '',
        name_en: contract.data.nameEn || '',
        customer_id: contract.data.customerId || '',
        contract: contract.contractNumber || contract.data.customerId || '',
        contract_number: contract.contractNumber || '',
        brand: contract.data.brand || '',
        subbrand: contract.data.subBrand || '',
        model: contract.data.deviceModel || '',
        serial: contract.data.serialNumber || '',
        phone: setting.phoneNumber || '',
        phone_number: setting.phoneNumber || '',
        performed_by: performedBy,
        lost_mode_date: `${date} ${time}`,
      }),
      phoneNumber: setting.phoneNumber,
      lostModeCode: setting.code,
      lostModeSettingId: setting._id,
      brand: getBrandName(setting.brandId),
      subBrand: contract.data.subBrand || '',
      customerNameEn: contract.data.nameEn || '',
      customerNameKh: contract.data.nameKh || '',
      customerId: contract.data.customerId || '',
      contractNumber: contract.contractNumber || '',
      contractSys: getContractSystemIdentifier(contract),
      model: contract.data.deviceModel || '',
      serialNumber: contract.data.serialNumber || '',
      udidDevice: contract.data.udidDevice || '',
      createdAt: new Date(),
    };
    const updated = await Contract.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ACTION_CONTRACT_STATUSES },
        'data.lostMode': { $nin: ['LostMode', 'Lost Mode', 'Pending'] },
      },
      {
        $set: {
          'data.lostMode': 'Pending',
          pendingLostMode: historyEntry,
        },
      },
      { new: true },
    ).select('_id data.lostMode pendingLostMode');
    if (!updated) throw requestError('This device is already in LostMode or the contract changed', 409);
    let alertWarnings = [];
    try {
      alertWarnings = await sendLostModeAlert({ setting, historyEntry });
    } catch (error) {
      console.error(`LostMode was set but its Telegram alert could not be queued: ${error.message}`);
      alertWarnings = ['LostMode was set, but the Telegram alert could not be queued. Check backend logs.'];
    }
    return res.json({ contract: updated, alertWarnings });
  } catch (error) {
    return next(error);
  }
});

router.post('/devices/:id/lost/confirm', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const details = validateActionDetails(req.body);
    const contract = await Contract.findOne({
      _id: req.params.id,
      status: { $in: ACTION_CONTRACT_STATUSES },
      'data.lostMode': 'Pending',
      pendingLostMode: { $exists: true },
    }).select('pendingLostMode updatedAt').lean();
    if (!contract?.pendingLostMode) {
      throw requestError('This device has no pending LostMode confirmation', 409);
    }
    const historyEntry = { ...contract.pendingLostMode, ...details };

    const updated = await Contract.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ACTION_CONTRACT_STATUSES },
        'data.lostMode': 'Pending',
        updatedAt: contract.updatedAt,
      },
      {
        $set: { 'data.lostMode': 'LostMode' },
        $push: { lostModeHistory: historyEntry },
        $unset: { pendingLostMode: 1 },
      },
      { new: true },
    ).select('_id data.lostMode lostModeHistory');
    if (!updated) throw requestError('This device changed before LostMode could be confirmed', 409);
    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

router.post('/devices/:id/lost/reject', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const details = validateActionDetails(req.body);
    const contract = await Contract.findOne({
      _id: req.params.id,
      status: { $in: ACTION_CONTRACT_STATUSES },
      'data.lostMode': 'Pending',
      pendingLostMode: { $exists: true },
    }).select('pendingLostMode updatedAt').lean();
    if (!contract?.pendingLostMode) {
      throw requestError('This device has no pending LostMode request to reject', 409);
    }
    const pending = contract.pendingLostMode;
    const historyEntry = {
      ...pending,
      requestedBy: pending.performedBy || '',
      requestedDate: pending.date || '',
      requestedTime: pending.time || '',
      requestReason: pending.reason || '',
      ...details,
      result: 'Rejected',
      createdAt: new Date(),
    };

    const updated = await Contract.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ACTION_CONTRACT_STATUSES },
        'data.lostMode': 'Pending',
        updatedAt: contract.updatedAt,
      },
      {
        $set: { 'data.lostMode': 'UnlostMode' },
        $push: { rejectedLostModeHistory: historyEntry },
        $unset: { pendingLostMode: 1 },
      },
      { new: true },
    ).select('_id data.lostMode rejectedLostModeHistory');
    if (!updated) throw requestError('This device changed before its LostMode request could be rejected', 409);
    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

router.post('/devices/:id/unlost', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const { performedBy, date, time, reason } = validateActionDetails(req.body);
    const historyEntry = {
      performedBy,
      date,
      time,
      reason,
      customerNameEn: '',
      customerNameKh: '',
      customerId: '',
      contractNumber: '',
      model: '',
      serialNumber: '',
      createdAt: new Date(),
    };
    const contract = await Contract.findOne({
      _id: req.params.id,
      status: { $in: ACTION_CONTRACT_STATUSES },
      'data.lostMode': { $in: ['LostMode', 'Lost Mode'] },
    }).select('data contractNumber paymentSchedule');
    if (!contract) throw requestError('This device is not in LostMode or the contract is no longer eligible', 409);

    Object.assign(historyEntry, getLostModeFinancialSnapshot(contract, date, time));
    Object.assign(historyEntry, {
      customerNameEn: contract.data.nameEn || '',
      customerNameKh: contract.data.nameKh || '',
      customerId: contract.data.customerId || '',
      contractNumber: contract.contractNumber || '',
      model: contract.data.deviceModel || '',
      serialNumber: contract.data.serialNumber || '',
    });
    const updated = await Contract.findOneAndUpdate(
      {
        _id: req.params.id,
        status: { $in: ACTION_CONTRACT_STATUSES },
        'data.lostMode': { $in: ['LostMode', 'Lost Mode'] },
      },
      {
        $set: { 'data.lostMode': 'UnlostMode' },
        $push: { unlostModeHistory: historyEntry },
      },
      { new: true },
    ).select('_id data.lostMode unlostModeHistory');
    if (!updated) throw requestError('This device changed before UnlostMode could be confirmed', 409);
    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

router.patch('/devices/:id/history/:kind/:index', async (req, res, next) => {
  try {
    requireSuperAdmin(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const historyField = getHistoryField(req.params.kind);
    const historyIndex = parseHistoryIndex(req.params.index);
    const { performedBy, date, time, reason } = validateActionDetails(req.body);
    const record = {
      performedBy,
      date,
      time,
      reason,
    };
    const lateDays = readSnapshotValue(req.body, 'lateDays', { integer: true });
    const principalAmount = readSnapshotValue(req.body, 'principalAmount');
    const interestAmount = readSnapshotValue(req.body, 'interestAmount');
    if (lateDays !== undefined) record.lateDays = lateDays;
    if (principalAmount !== undefined) record.principalAmount = principalAmount;
    if (interestAmount !== undefined) record.interestAmount = interestAmount;
    const contract = await Contract.findById(req.params.id)
      .select(`${historyField} updatedAt`)
      .lean();
    if (!contract) return res.status(404).json({ message: 'Contract was not found' });
    const records = Array.isArray(contract[historyField]) ? [...contract[historyField]] : [];
    if (!records[historyIndex]) return res.status(404).json({ message: 'Lost Mode history record was not found' });
    records[historyIndex] = { ...records[historyIndex], ...record };
    const updated = await Contract.findOneAndUpdate(
      { _id: req.params.id, updatedAt: contract.updatedAt },
      { $set: { [historyField]: records } },
      { new: true },
    ).select(`_id ${historyField}`);
    if (!updated) return res.status(409).json({ message: 'The contract changed while updating this history record; refresh and retry' });
    return res.json({ contract: updated, record: records[historyIndex] });
  } catch (error) {
    return next(error);
  }
});

router.delete('/devices/:id/history/:kind/:index', async (req, res, next) => {
  try {
    requireSuperAdmin(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid contract ID');
    const historyField = getHistoryField(req.params.kind);
    const historyIndex = parseHistoryIndex(req.params.index);
    const contract = await Contract.findById(req.params.id)
      .select(`${historyField} updatedAt`)
      .lean();
    if (!contract) return res.status(404).json({ message: 'Contract was not found' });
    const records = Array.isArray(contract[historyField]) ? [...contract[historyField]] : [];
    if (!records[historyIndex]) return res.status(404).json({ message: 'Lost Mode history record was not found' });
    records.splice(historyIndex, 1);
    const updated = await Contract.findOneAndUpdate(
      { _id: req.params.id, updatedAt: contract.updatedAt },
      { $set: { [historyField]: records } },
      { new: true },
    ).select(`_id ${historyField}`);
    if (!updated) return res.status(409).json({ message: 'The contract changed while deleting this history record; refresh and retry' });
    return res.json({ contract: updated, success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
