import { randomBytes } from 'node:crypto';
import AlertDelivery from '../models/AlertDelivery.js';
import BotAlertArchiveKey from '../models/BotAlertArchiveKey.js';
import { hashAlertKey } from '../utils/botAlertArchiveKey.js';

const BATCH_SIZE = 500;
const LOCK_ID = 'bot-alert-google-sheets-archive';
const LOCK_LEASE_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 30000;

export const ALERT_ARCHIVE_HEADERS = Object.freeze([
  '_id',
  'key',
  'alertType',
  'codeSettingId',
  'botSettingId',
  'recordId',
  'runDate',
  'text',
  'scheduledAt',
  'status',
  'attempts',
  'lastError',
  'sentAt',
  'createdAt',
  'updatedAt',
]);

function toCellDate(value) {
  const date = value instanceof Date ? value : value ? new Date(value) : null;
  return date && Number.isFinite(date.getTime()) ? date.toISOString() : '';
}

export function toAlertArchiveRow(delivery) {
  return [
    String(delivery._id || ''),
    String(delivery.key || ''),
    String(delivery.alertType || ''),
    String(delivery.codeSettingId || ''),
    String(delivery.botSettingId || ''),
    String(delivery.recordId || ''),
    String(delivery.runDate || ''),
    String(delivery.text || ''),
    toCellDate(delivery.scheduledAt),
    String(delivery.status || ''),
    Number(delivery.attempts) || 0,
    String(delivery.lastError || ''),
    toCellDate(delivery.sentAt),
    toCellDate(delivery.createdAt),
    toCellDate(delivery.updatedAt),
  ];
}

export function validateAppsScriptUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    throw new Error('BOT_ALERT_APPS_SCRIPT_URL must be a deployed HTTPS Apps Script Web App URL');
  }
  if (url.protocol !== 'https:'
    || url.hostname !== 'script.google.com'
    || !/^\/macros\/s\/[^/]+\/exec$/.test(url.pathname)) {
    throw new Error('BOT_ALERT_APPS_SCRIPT_URL must be a deployed HTTPS Apps Script Web App URL');
  }
  return url.toString();
}

async function postArchiveBatch(scriptUrl, secret, sheetTab, rows) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    let response;
    try {
      response = await fetch(scriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          secret,
          headers: ALERT_ARCHIVE_HEADERS,
          sheetTab,
          rows,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      throw new Error(error?.name === 'AbortError'
        ? 'Google Apps Script request timed out'
        : 'Google Apps Script network request failed');
    }

    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.ok !== true || payload.acceptedCount !== rows.length) {
      throw new Error(payload.error || `Google Apps Script did not confirm all rows (${response.status})`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

function getCambodiaDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const values = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${values.year}-${values.month}-${values.day}`;
}

async function acquireArchiveLock() {
  const collection = AlertDelivery.db.collection('botAlertArchiveLocks');
  const owner = randomBytes(16).toString('hex');
  const now = new Date();
  const leaseUntil = new Date(now.getTime() + LOCK_LEASE_MS);
  const updated = await collection.updateOne(
    { _id: LOCK_ID, leaseUntil: { $lte: now } },
    { $set: { owner, leaseUntil, updatedAt: now } },
  );
  if (updated.modifiedCount === 1) return { collection, owner };
  try {
    await collection.insertOne({ _id: LOCK_ID, owner, leaseUntil, updatedAt: now });
    return { collection, owner };
  } catch (error) {
    if (error?.code === 11000) return null;
    throw error;
  }
}

async function renewArchiveLock(collection, owner) {
  const now = new Date();
  const result = await collection.updateOne(
    { _id: LOCK_ID, owner },
    { $set: { leaseUntil: new Date(now.getTime() + LOCK_LEASE_MS), updatedAt: now } },
  );
  if (result.modifiedCount !== 1) throw new Error('Bot Alert archive lock was lost before the next batch');
}

async function releaseArchiveLock(collection, owner) {
  await collection.updateOne(
    { _id: LOCK_ID, owner },
    { $set: { leaseUntil: new Date(0), updatedAt: new Date() } },
  );
}

export async function archiveSentAlertDeliveries() {
  const scriptUrl = validateAppsScriptUrl(process.env.BOT_ALERT_APPS_SCRIPT_URL);
  const secret = String(process.env.BOT_ALERT_APPS_SCRIPT_SECRET || '').trim();
  if (!secret) throw new Error('BOT_ALERT_APPS_SCRIPT_SECRET is not configured');
  const sheetTab = String(process.env.BOT_ALERT_GOOGLE_SHEET_TAB || 'Bot Alerts').trim();
  if (!sheetTab || sheetTab.length > 100) {
    throw new Error('BOT_ALERT_GOOGLE_SHEET_TAB must contain 1 to 100 characters');
  }
  const lock = await acquireArchiveLock();
  if (!lock) {
    console.info('Bot Alert Google Sheets archive skipped because another server is processing it');
    return { archivedCount: 0, skipped: true };
  }

  try {
    const today = getCambodiaDate();
    await BotAlertArchiveKey.deleteMany({
      alertType: { $in: ['INS', 'DFF'] },
      runDate: { $lt: today },
    });
    let archivedCount = 0;

    while (true) {
      await renewArchiveLock(lock.collection, lock.owner);
      const batch = await AlertDelivery.find({ status: 'sent' })
        .sort({ createdAt: 1, _id: 1 })
        .limit(BATCH_SIZE)
        .lean();
      if (!batch.length) break;

      await postArchiveBatch(scriptUrl, secret, sheetTab, batch.map(toAlertArchiveRow));

      const archivedAt = new Date();
      const dailyAlertBatch = batch.filter((delivery) => ['INS', 'DFF'].includes(delivery.alertType));
      if (dailyAlertBatch.length) await BotAlertArchiveKey.bulkWrite(dailyAlertBatch.map((delivery) => {
        const keyHash = hashAlertKey(delivery.key);
        return {
          updateOne: {
            filter: { keyHash },
            update: {
              $setOnInsert: {
                keyHash,
                alertType: delivery.alertType,
                runDate: delivery.runDate,
                archivedAt,
              },
            },
            upsert: true,
          },
        };
      }), { ordered: true });

      const result = await AlertDelivery.deleteMany({
        _id: { $in: batch.map((delivery) => delivery._id) },
        status: 'sent',
      });
      archivedCount += result.deletedCount || 0;
    }

    console.info(`Archived ${archivedCount} sent Bot Alert record(s) to Google Sheets`);
    return { archivedCount, skipped: false };
  } finally {
    await releaseArchiveLock(lock.collection, lock.owner);
  }
}
