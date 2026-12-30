import AlertDelivery from '../models/AlertDelivery.js';
import BotAlertArchiveKey from '../models/BotAlertArchiveKey.js';
import Contract from '../models/Contract.js';
import LostModeBotSetting from '../models/LostModeBotSetting.js';
import LostModeSetting from '../models/LostModeSetting.js';
import TeamDayOff from '../models/TeamDayOff.js';
import { isWorkflowAlertCode, WORKFLOW_ALERT_LABELS } from '../utils/workflowAlertCodes.js';
import { hashAlertKey } from '../utils/botAlertArchiveKey.js';
import { decryptTelegramBotToken } from '../utils/telegramBotToken.js';

const TIME_ZONE = 'Asia/Phnom_Penh';
const DAY_MS = 86400000;
const CAMBODIA_UTC_OFFSET_HOURS = 7;
const MAX_DELIVERY_ERROR_LENGTH = 1000;
const ALERT_PLACEHOLDERS = new Set([
  'name_km', 'name_en', 'customer_id', 'contract', 'brand', 'model', 'serial',
  'due_date', 'installment_no', 'amount_due', 'days_until_due', 'days_overdue',
  'member_name', 'dayoff_id', 'dayoff_from', 'dayoff_to', 'reason', 'phone',
  'performed_by', 'lost_mode_date', 'contract_number', 'subbrand', 'phone_number',
  'principal', 'interest', 'days_until_dayoff', 'workflow_event',
]);

function getCambodiaDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

function getCambodiaTime(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.hour}:${values.minute}`;
}

function getBotSendTime(destination) {
  if (destination.sendTime === 'Now') return 'Now';
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(destination.sendTime || '')
    ? destination.sendTime
    : '08:00';
}

function getDateNumber(value) {
  const match = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (!match) return null;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.floor(date.getTime() / DAY_MS);
}

function addDays(value, days) {
  const day = getDateNumber(value);
  const offset = Number(days);

  if (day === null || !Number.isSafeInteger(offset)) {
    console.error('Invalid addDays input:', { value, days });
    return '';
  }

  const date = new Date((day + offset) * DAY_MS);

  if (Number.isNaN(date.getTime())) {
    console.error('Invalid addDays result:', { value, days, day });
    return '';
  }

  return date.toISOString().slice(0, 10);
}

export function getNextBotSendAt(sendTime, now = new Date()) {
  if (sendTime === 'Now') return now;
  const localDate = getCambodiaDate(now);
  const runDate = sendTime < getCambodiaTime(now) ? addDays(localDate, 1) : localDate;
  const [year, month, day] = runDate.split('-').map(Number);
  const [hour, minute] = sendTime.split(':').map(Number);
  return new Date(Date.UTC(year, month - 1, day, hour - CAMBODIA_UTC_OFFSET_HOURS, minute));
}

export function getAlertType(code = '') {
  const normalized = String(code).trim().toUpperCase();
  if (normalized.startsWith('WF_')) return 'WF';
  if (normalized.startsWith('INS_')) return 'INS';
  if (normalized.startsWith('DFF_')) return 'DFF';
  return 'LMS';
}

function getInstallmentAlertPhase(code = '') {
  const normalized = String(code).trim().toUpperCase();
  if (normalized.startsWith('INS_AFTER_')) return { type: 'after', days: [] };
  if (normalized === 'INS_DUE') return { type: 'due', days: [0] };
  const singleDayBefore = normalized.match(/^INS_BEFORE_DUE_(\d+)$/);
  if (singleDayBefore) {
    const days = Number(singleDayBefore[1]);
    return Number.isSafeInteger(days) && days <= 365
      ? { type: 'before', days: [days] }
      : { type: 'invalid', days: [] };
  }
  if (normalized.startsWith('INS_BEFORE_')) return { type: 'before', days: [3, 1, 0] };
  return { type: 'range', days: [] };
}

export function isInstallmentAlertDue(row, today, setting) {
  const dueNumber = getDateNumber(row.dueDate);
  const todayNumber = getDateNumber(today);
  if (dueNumber === null || todayNumber === null) return false;
  const daysUntilDue = dueNumber - todayNumber;
  const daysBefore = Number.isInteger(setting.daysBeforeDue) ? setting.daysBeforeDue : 3;
  const daysAfter = Number.isInteger(setting.daysAfterDue) ? setting.daysAfterDue : 7;
  const phase = getInstallmentAlertPhase(setting.code);
  if (phase.type === 'before') {
    if (!phase.days.includes(daysUntilDue)) return false;
  } else if (phase.type === 'due') {
    if (daysUntilDue !== 0) return false;
  } else if (phase.type === 'after') {
    if (daysUntilDue >= 0) return false;
  } else if (phase.type === 'range') {
    if (daysUntilDue > daysBefore || daysUntilDue < -daysAfter) return false;
  } else {
    return false;
  }

  const principal = Number(row.principal) || 0;
  const interest = Number(row.interest) || 0;
  const customerPaid = Number(row.customerPaid) || 0;
  return customerPaid + 0.005 < principal + interest;
}

export function isDayOffAlertDue(fromDate, today, setting) {
  const fromNumber = getDateNumber(fromDate);
  const todayNumber = getDateNumber(today);
  if (fromNumber === null || todayNumber === null) return false;
  const daysUntilStart = fromNumber - todayNumber;
  const daysBefore = Number.isInteger(setting.daysBeforeDayOff) ? setting.daysBeforeDayOff : 1;
  const isLeadDay = daysBefore > 0 && daysUntilStart === daysBefore;
  const isStartDay = setting.sendOnDayOffStart !== false && daysUntilStart === 0;
  return isLeadDay || isStartDay;
}

export function renderAlertDescription(description, values = {}) {
  return String(description || '').replace(/\{([a-z0-9_]+)\}/gi, (token, key) => {
    const normalizedKey = key.toLowerCase();
    if (Object.hasOwn(values, normalizedKey)) return String(values[normalizedKey] ?? '');
    return ALERT_PLACEHOLDERS.has(normalizedKey) ? '' : token;
  });
}

function safeErrorMessage(error) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const message = String(error?.message || 'Unknown Telegram error');
  return (token ? message.replaceAll(token, '[hidden]') : message).slice(0, MAX_DELIVERY_ERROR_LENGTH);
}

function sameBrand(setting, brandId, brandName) {
  const configuredBrandId = String(setting.brandId?._id || setting.brandId || '');
  const targetBrandId = String(brandId || '');
  if (configuredBrandId && targetBrandId) return configuredBrandId === targetBrandId;
  const configuredName = String(setting.brandId?.name || '').trim().toLocaleLowerCase();
  return Boolean(configuredName && brandName && configuredName === String(brandName).trim().toLocaleLowerCase());
}

function getDestinationsByCode(botSettings) {
  const destinations = new Map();
  botSettings.forEach((botSetting) => {
    const settingId = String(botSetting.lostModeSettingId);
    if (!destinations.has(settingId)) destinations.set(settingId, []);
    destinations.get(settingId).push(botSetting);
  });
  return destinations;
}

async function sendToTelegram(destination, text, replyMarkup) {
  const token = destination.botId
    ? decryptTelegramBotToken(destination.botId.tokenEncrypted)
    : process.env.TELEGRAM_BOT_TOKEN;
  if (!token) {
    throw new Error(destination.botId
      ? 'Telegram Bot token is not configured for this Bot Send'
      : 'TELEGRAM_BOT_TOKEN is not configured');
  }

  const body = { chat_id: destination.telegramId, text };
  if (replyMarkup) body.reply_markup = replyMarkup;
  if (destination.topicId) {
    const topicId = Number(destination.topicId);
    if (!Number.isSafeInteger(topicId) || topicId <= 0) throw new Error('Telegram Topic ID is invalid');
    body.message_thread_id = topicId;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    let response;
    try {
      response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (error) {
      throw new Error(error?.name === 'AbortError' ? 'Telegram request timed out' : 'Telegram network request failed');
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true) {
      throw new Error(payload.description || `Telegram request failed (${response.status})`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function deliverAlert({
  key,
  alertType,
  setting,
  destination,
  recordId,
  runDate,
  text,
  replyMarkup,
}) {
  const deliveryDetails = {
    key,
    alertType,
    codeSettingId: setting._id,
    botSettingId: destination._id,
    recordId: String(recordId),
    runDate,
    status: 'pending',
  };
  try {
    const keyHash = hashAlertKey(key);
    const previouslyArchived = await BotAlertArchiveKey.exists({ keyHash });
    if (previouslyArchived) {
      await AlertDelivery.deleteOne({ key, status: { $in: ['pending', 'failed'] } });
      return { sent: false, archived: true };
    }

    try {
      await AlertDelivery.updateOne({ key }, { $setOnInsert: deliveryDetails }, { upsert: true });
    } catch (error) {
      if (error?.code !== 11000) throw error;
    }

    const archivedKey = await BotAlertArchiveKey.exists({ keyHash });
    if (archivedKey) {
      await AlertDelivery.deleteOne({ key, status: { $in: ['pending', 'failed'] } });
      return { sent: false, archived: true };
    }

    const staleSendingDate = new Date(Date.now() - 10 * 60 * 1000);
    const delivery = await AlertDelivery.findOneAndUpdate(
      {
        key,
        $or: [
          { status: { $in: ['pending', 'failed'] } },
          { status: 'sending', updatedAt: { $lt: staleSendingDate } },
        ],
      },
      { $set: { status: 'sending', lastError: '' }, $inc: { attempts: 1 } },
      { new: true },
    );
    if (!delivery) return { sent: false };

    await sendToTelegram(destination, text, replyMarkup);
    await AlertDelivery.updateOne(
      { _id: delivery._id },
      { $set: { status: 'sent', sentAt: new Date(), lastError: '' } },
    );
    return { sent: true };
  } catch (error) {
    const message = safeErrorMessage(error);
    await AlertDelivery.updateOne({ key }, { $set: { status: 'failed', lastError: message } });
    return { sent: false, error: message };
  }
}

function templateValuesForContract(contract, row, rowIndex, dueOffset) {
  const data = contract.data || {};
  const principal = Number(row.principal) || 0;
  const interest = Number(row.interest) || 0;
  const paid = Number(row.customerPaid) || 0;
  return {
    name_km: data.nameKh || '',
    name_en: data.nameEn || '',
    customer_id: data.customerId || '',
    contract: contract.contractNumber || data.customerId || '',
    contract_number: contract.contractNumber || '',
    brand: typeof data.brand === 'object' ? data.brand?.name || '' : data.brand || '',
    model: data.deviceModel || data.model || '',
    serial: data.serialNumber || data.serial || '',
    subbrand: data.subBrand || '',
    phone: data.phoneNumber || data.phone || '',
    phone_number: data.phoneNumber || data.phone || '',
    due_date: row.dueDate || '',
    installment_no: row.month || rowIndex + 1,
    principal: principal.toFixed(2),
    interest: interest.toFixed(2),
    amount_due: Math.max(0, principal + interest - paid).toFixed(2),
    days_until_due: dueOffset,
    days_overdue: Math.max(0, -dueOffset),
    performed_by: '',
    lost_mode_date: '',
  };
}

function templateValuesForWorkflow(contract, code, performedBy) {
  const data = contract.data || {};
  const brand = data.brand;
  const phone = data.phoneNumber || data.phone || '';
  return {
    name_km: data.nameKh || '',
    name_en: data.nameEn || '',
    customer_id: data.customerId || '',
    contract: contract.contractNumber || data.customerId || '',
    contract_number: contract.contractNumber || '',
    brand: typeof brand === 'object' ? brand?.name || '' : brand || '',
    model: data.deviceModel || data.model || '',
    serial: data.serialNumber || data.serial || '',
    subbrand: data.subBrand || '',
    phone,
    phone_number: phone,
    performed_by: performedBy || '',
    workflow_event: WORKFLOW_ALERT_LABELS[code] || code,
  };
}

function templateValuesForDayOff(dayOff, daysUntilStart, brandName) {
  const member = dayOff.teamMemberId || {};
  const memberName = dayOff.memberName || member.name || '';
  return {
    member_name: memberName,
    name_en: memberName,
    name_km: memberName,
    brand: brandName || '',
    phone: member.phoneNumber || '',
    dayoff_id: dayOff.dayOffId || '',
    dayoff_from: dayOff.fromDate || '',
    dayoff_to: dayOff.toDate || '',
    reason: dayOff.reason || '',
    days_until_dayoff: daysUntilStart,
  };
}

function reportDeliveryFailure(failure, alertType, code, recordId) {
  if (failure.error) {
    console.error(`${alertType} alert ${code} for ${recordId} failed: ${failure.error}`);
  }
}

async function sendImmediateAlert({
  key,
  alertType,
  setting,
  destination,
  recordId,
  text,
  replyMarkup,
  eventAt,
}) {
  const scheduledAt = eventAt || new Date();
  const runDate = getCambodiaDate(scheduledAt);
  const deliveryDetails = {
    key,
    alertType,
    codeSettingId: setting._id,
    botSettingId: destination._id,
    recordId: String(recordId),
    runDate,
    text,
    replyMarkup,
    scheduledAt,
    status: 'pending',
  };
  try {
    await AlertDelivery.updateOne({ key }, { $setOnInsert: deliveryDetails }, { upsert: true });
  } catch (error) {
    if (error?.code !== 11000) {
      return [`Telegram ${destination.telegramId}: ${safeErrorMessage(error)}`];
    }
  }

  const deliveryDestination = destination.botId
    ? await LostModeBotSetting.findOne({ _id: destination._id, isActive: { $ne: false } })
      .populate({ path: 'botId', select: '+tokenEncrypted telegramBotId' })
      .lean()
    : destination;
  if (!deliveryDestination || (destination.botId && !deliveryDestination.botId)) {
    return [`Telegram ${destination.telegramId}: the configured Bot is unavailable`];
  }
  const result = await deliverAlert({
    key,
    alertType,
    setting,
    destination: deliveryDestination,
    recordId,
    runDate,
    text,
    replyMarkup,
  });
  return result.error ? [`Telegram ${destination.telegramId}: ${result.error}`] : [];
}

export function buildLostModeAlertMessage(
  description,
  phoneNumber,
  contractSys = '',
  udidDevice = '',
  serialNumber = '',
  customerName = '',
) {
  const descriptionText = String(description ?? '');
  const phoneText = String(phoneNumber ?? '');
  const contractSysText = String(contractSys ?? '');
  const udidDeviceText = typeof udidDevice === 'string' ? udidDevice.trim() : '';
  const serialNumberText = String(serialNumber ?? '');
  const customerNameText = String(customerName ?? '');
  const inlineKeyboard = [[
    { text: 'Copy Description', copy_text: { text: descriptionText } },
    { text: 'Copy Phone Number', copy_text: { text: phoneText } },
  ], [
    { text: 'Copy Serial Number', copy_text: { text: serialNumberText } },
    { text: 'Copy Customer Name', copy_text: { text: customerNameText } },
  ]];
  if (udidDeviceText) {
    const deviceUrl = `https://mybusiness.mosyle.com/#device_${encodeURIComponent(udidDeviceText)}`;
    inlineKeyboard.push([
      { text: 'Go to Device', url: deviceUrl },
      { text: 'Copy Url Device', copy_text: { text: deviceUrl } },
    ]);
  }
  return {
    text: `Description: ${descriptionText}${contractSysText ? `\n\nContract Sys: ${contractSysText}` : ''}\n\nPhone Number: ${phoneText}`,
    replyMarkup: {
      inline_keyboard: inlineKeyboard,
    },
  };
}

export async function sendLostModeAlert({ setting, historyEntry }) {
  const destinations = await LostModeBotSetting.find({
    lostModeSettingId: setting._id,
    isActive: { $ne: false },
  }).lean();
  if (!destinations.length) return ['No active Telegram destinations are configured for this code.'];

  const recordId = historyEntry.alertEventId;
  const { text, replyMarkup } = buildLostModeAlertMessage(
    historyEntry.description,
    historyEntry.phoneNumber || setting.phoneNumber,
    historyEntry.contractSys,
    historyEntry.udidDevice,
    historyEntry.serialNumber,
    historyEntry.customerNameEn,
  );
  const keyPrefix = `LMS:${setting._id}:${recordId}`;
  const warnings = [];
  for (const destination of destinations) {
    const sendTime = getBotSendTime(destination);
    const scheduledAt = getNextBotSendAt(sendTime);
    const key = `${keyPrefix}:${destination._id}`;
    if (sendTime === 'Now') {
      warnings.push(...await sendImmediateAlert({
        key,
        alertType: 'LMS',
        setting,
        destination,
        recordId,
        text,
        replyMarkup,
        eventAt: scheduledAt,
      }));
      continue;
    }
    const deliveryDetails = {
      key,
      alertType: 'LMS',
      codeSettingId: setting._id,
      botSettingId: destination._id,
      recordId: String(recordId),
      runDate: getCambodiaDate(scheduledAt),
      text,
      replyMarkup,
      scheduledAt,
      status: 'pending',
    };
    try {
      await AlertDelivery.updateOne(
        { key: deliveryDetails.key },
        { $setOnInsert: deliveryDetails },
        { upsert: true },
      );
    } catch (error) {
      if (error?.code !== 11000) {
        warnings.push(`Telegram ${destination.telegramId}: ${safeErrorMessage(error)}`);
        continue;
      }
    }
  }
  return warnings;
}

export async function sendWorkflowAlert({ code, contract, performedBy = '', eventAt }) {
  const normalizedCode = String(code || '').trim().toUpperCase();
  if (!isWorkflowAlertCode(normalizedCode)) {
    throw new TypeError(`Unsupported workflow alert code: ${normalizedCode || '(empty)'}`);
  }
  const brandId = String(contract?.data?.brandId?._id || contract?.data?.brandId || '');
  if (!brandId || !contract?._id) return [];

  const setting = await LostModeSetting.findOne({ code: normalizedCode, brandId }).lean();
  if (!setting) return [];
  const destinations = await LostModeBotSetting.find({
    lostModeSettingId: setting._id,
    isActive: { $ne: false },
  }).lean();
  if (!destinations.length) return [];

  const recordId = String(contract._id);
  const happenedAt = eventAt || contract.updatedAt || new Date();
  const eventTime = happenedAt instanceof Date ? happenedAt : new Date(happenedAt);
  if (!Number.isFinite(eventTime.getTime())) {
    throw new TypeError('Workflow alert requires a valid event date');
  }
  const text = renderAlertDescription(
    setting.description,
    templateValuesForWorkflow(contract, normalizedCode, performedBy),
  );
  const warnings = [];
  for (const destination of destinations) {
    warnings.push(...await sendImmediateAlert({
      key: `WF:${setting._id}:${recordId}:${eventTime.getTime()}:${destination._id}`,
      alertType: 'WF',
      setting,
      destination,
      recordId,
      text,
      eventAt: eventTime,
    }));
  }
  return warnings;
}

export async function runScheduledTelegramAlerts(now = new Date()) {
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) {
    throw new TypeError('Telegram alert scheduler requires a valid Date');
  }
  const today = getCambodiaDate(now);
  const currentTime = getCambodiaTime(now);
  const todayNumber = getDateNumber(today);
  const botSettings = await LostModeBotSetting.find({ isActive: { $ne: false } }).lean();
  if (!botSettings.length) return;

  const activeBotIds = botSettings.map((destination) => destination._id);
  const destinationsAtScheduledTime = botSettings.filter((destination) => getBotSendTime(destination) === currentTime);
  const pendingImmediateDeliveries = await AlertDelivery.find({
    alertType: { $in: ['LMS', 'WF'] },
    botSettingId: { $in: activeBotIds },
    scheduledAt: { $lte: now },
    $or: [
      { status: { $in: ['pending', 'failed'] } },
      { status: 'sending', updatedAt: { $lt: new Date(now.getTime() - 10 * 60 * 1000) } },
    ],
  }).lean();
  if (!pendingImmediateDeliveries.length && !destinationsAtScheduledTime.length) return;

  const destinationIdsToLoad = [...new Set([
    ...pendingImmediateDeliveries.map((delivery) => String(delivery.botSettingId)),
    ...destinationsAtScheduledTime.map((destination) => String(destination._id)),
  ])];
  const destinationsWithTokens = await LostModeBotSetting.find({
    _id: { $in: destinationIdsToLoad },
    isActive: { $ne: false },
  })
    .populate({ path: 'botId', select: '+tokenEncrypted telegramBotId' })
    .lean();
  const botSettingsById = new Map(destinationsWithTokens.map((destination) => [String(destination._id), destination]));
  const scheduledDestinationIds = new Set(destinationsAtScheduledTime.map((destination) => String(destination._id)));
  const destinationsWithScheduledTime = destinationsWithTokens.filter(
    (destination) => scheduledDestinationIds.has(String(destination._id)),
  );
  const settings = destinationsWithScheduledTime.length
    ? await LostModeSetting.find({
      _id: { $in: destinationsWithScheduledTime.map((destination) => destination.lostModeSettingId) },
    })
      .populate('brandId', 'brandId code name')
      .lean()
    : [];
  const destinationsByCode = getDestinationsByCode(destinationsWithScheduledTime);
  const scheduledSettings = settings.filter((setting) => (
    ['INS', 'DFF'].includes(getAlertType(setting.code))
    && destinationsByCode.has(String(setting._id))
  ));
  if (!pendingImmediateDeliveries.length && !scheduledSettings.length) return;

  for (const delivery of pendingImmediateDeliveries) {
    const destination = botSettingsById.get(String(delivery.botSettingId));
    if (!destination) continue;
    const result = await deliverAlert({
      key: delivery.key,
      alertType: delivery.alertType,
      setting: { _id: delivery.codeSettingId },
      destination,
      recordId: delivery.recordId,
      runDate: delivery.runDate,
      text: delivery.text,
      replyMarkup: delivery.replyMarkup,
    });
    reportDeliveryFailure(
      result,
      delivery.alertType,
      delivery.alertType === 'WF' ? 'Workflow' : 'LostMode',
      delivery.recordId,
    );
  }
  if (!scheduledSettings.length) return;

  const installmentSettings = scheduledSettings.filter((setting) => getAlertType(setting.code) === 'INS');
  const dayOffSettings = scheduledSettings.filter((setting) => getAlertType(setting.code) === 'DFF');
  const maxDaysBeforeDue = installmentSettings.reduce(
    (max, setting) => {
      const phase = getInstallmentAlertPhase(setting.code);
      const days = phase.type === 'before'
        ? Math.max(...phase.days)
        : phase.type === 'range'
          ? Number.isInteger(setting.daysBeforeDue) ? setting.daysBeforeDue : 3
          : 0;
      return Math.max(max, days);
    },
    0,
  );
  const maxDaysAfterDue = installmentSettings.reduce(
    (max, setting) => {
      const phase = getInstallmentAlertPhase(setting.code);
      const days = phase.type === 'range'
        ? Number.isInteger(setting.daysAfterDue) ? setting.daysAfterDue : 7
        : 0;
      return Math.max(max, days);
    },
    0,
  );
  const maxDaysBeforeDayOff = dayOffSettings.reduce(
    (max, setting) => Math.max(max, Number.isInteger(setting.daysBeforeDayOff) ? setting.daysBeforeDayOff : 1),
    0,
  );
  const dueDateQuery = { $lte: addDays(today, maxDaysBeforeDue) };
  if (!installmentSettings.some((setting) => getInstallmentAlertPhase(setting.code).type === 'after')) {
    dueDateQuery.$gte = addDays(today, -maxDaysAfterDue);
  }
  const [contracts, dayOffs] = await Promise.all([
    installmentSettings.length
      ? Contract.find({
        status: { $nin: ['cancelled', 'terminated', 'rejected'] },
        'paymentSchedule.finalizedAt': { $exists: true },
        'paymentSchedule.rows.dueDate': dueDateQuery,
      })
        .select('contractNumber data paymentSchedule')
        .lean()
      : Promise.resolve([]),
    dayOffSettings.length
      ? TeamDayOff.find({
        fromDate: { $gte: today, $lte: addDays(today, maxDaysBeforeDayOff) },
      })
        .populate('teamMemberId', 'memberId name brandId phoneNumber')
        .lean()
      : Promise.resolve([]),
  ]);

  for (const setting of scheduledSettings) {
    const alertType = getAlertType(setting.code);
    const destinations = destinationsByCode.get(String(setting._id)) || [];

    if (alertType === 'INS') {
      for (const contract of contracts) {
        const data = contract.data || {};
        if (!sameBrand(setting, data.brandId, data.brand)) continue;
        const rows = Array.isArray(contract.paymentSchedule?.rows) ? contract.paymentSchedule.rows : [];
        for (let index = 0; index < rows.length; index += 1) {
          const row = rows[index];
          if (!isInstallmentAlertDue(row, today, setting)) continue;
          const daysUntilDue = getDateNumber(row.dueDate) - todayNumber;

          const rowNumber = row.month || index + 1;
          const recordId = `${contract._id}:${rowNumber}`;
          const text = renderAlertDescription(
            setting.description,
            templateValuesForContract(contract, row, index, daysUntilDue),
          );
          for (const destination of destinations) {
            const result = await deliverAlert({
              key: `INS:${setting._id}:${recordId}:${destination._id}:${today}`,
              alertType,
              setting,
              destination,
              recordId,
              runDate: today,
              text,
            });
            reportDeliveryFailure(result, alertType, setting.code, recordId);
          }
        }
      }
      continue;
    }

    for (const dayOff of dayOffs) {
      if (!isDayOffAlertDue(dayOff.fromDate, today, setting)) continue;
      const daysUntilStart = getDateNumber(dayOff.fromDate) - todayNumber;
      const member = dayOff.teamMemberId || {};
      if (!sameBrand(setting, member.brandId, '')) continue;

      const recordId = String(dayOff._id);
      const text = renderAlertDescription(
        setting.description,
        templateValuesForDayOff(dayOff, daysUntilStart, setting.brandId?.name),
      );
      for (const destination of destinations) {
        const result = await deliverAlert({
          key: `DFF:${setting._id}:${recordId}:${destination._id}:${today}`,
          alertType,
          setting,
          destination,
          recordId,
          runDate: today,
          text,
        });
        reportDeliveryFailure(result, alertType, setting.code, recordId);
      }
    }
  }
}

