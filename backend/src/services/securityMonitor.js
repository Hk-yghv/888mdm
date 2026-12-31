import SecurityAlertConfig from '../models/SecurityAlertConfig.js';
import SecurityEvent from '../models/SecurityEvent.js';
import SecurityIpRule from '../models/SecurityIpRule.js';
import { createApiScanDetector } from '../utils/apiScanDetector.js';
import { getProgressiveLoginLockDurationMs } from '../utils/progressiveLoginLockout.js';
import { decryptTelegramBotToken } from '../utils/telegramBotToken.js';

export const SECURITY_ALERT_CONFIG_ID = 'security-alert-config';
const apiScanDetector = createApiScanDetector();

function safeText(value, maxLength = 500) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function formatSecurityAlert(event) {
  const details = [
    'SYSTEM MDM Security Alert',
    `Type: ${event.type}`,
    `IP: ${event.ip || 'Unknown'}`,
    `Description: ${event.description || 'Suspicious activity detected.'}`,
  ];
  if (event.username) details.push(`Username: ${event.username}`);
  if (event.count !== null && event.count !== undefined) {
    details.push(`Count: ${event.count}/${event.threshold || ''}`);
  }
  if (event.apiPaths?.length) details.push(`API paths: ${event.apiPaths.join(', ')}`);
  return details.join('\n').slice(0, 3500);
}

async function deliverTelegramMessage(config, text) {
  const token = decryptTelegramBotToken(config.tokenEncrypted);
  const results = await Promise.allSettled(config.chatIds.map(async (chatId) => {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(10000),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result?.ok) {
      throw new Error(`Telegram returned HTTP ${response.status}`);
    }
  }));
  return results.some((result) => result.status === 'fulfilled');
}

export async function sendSecurityAlert(event) {
  const config = await SecurityAlertConfig.findById(SECURITY_ALERT_CONFIG_ID)
    .select('+tokenEncrypted')
    .lean();
  if (!config?.enabled || !config.tokenEncrypted || !config.chatIds?.length) {
    await SecurityAlertConfig.updateOne(
      { _id: SECURITY_ALERT_CONFIG_ID },
      { $set: { lastAlertAt: new Date(), lastAlertStatus: 'not_configured', lastAlertError: '' } },
    );
    await SecurityEvent.updateOne(
      { _id: event._id },
      { $set: { alertStatus: 'not_configured' } },
    );
    return { status: 'not_configured', error: '' };
  }

  try {
    const sent = await deliverTelegramMessage(config, formatSecurityAlert(event));
    const status = sent ? 'sent' : 'failed';
    const error = sent ? '' : 'Telegram did not accept the alert.';
    await SecurityEvent.updateOne(
      { _id: event._id },
      { $set: { alertStatus: status, alertError: error } },
    );
    await SecurityAlertConfig.updateOne(
      { _id: SECURITY_ALERT_CONFIG_ID },
      { $set: { lastAlertAt: new Date(), lastAlertStatus: status, lastAlertError: error } },
    );
    if (!sent) console.error('Security alert could not be delivered to Telegram.');
    return { status, error };
  } catch (error) {
    const message = 'Telegram alert delivery failed; verify the bot configuration and network.';
    await SecurityEvent.updateOne(
      { _id: event._id },
      { $set: { alertStatus: 'failed', alertError: message } },
    );
    await SecurityAlertConfig.updateOne(
      { _id: SECURITY_ALERT_CONFIG_ID },
      { $set: { lastAlertAt: new Date(), lastAlertStatus: 'failed', lastAlertError: message } },
    );
    console.error('Security alert delivery failed:', error.message);
    return { status: 'failed', error: message };
  }
}

async function incrementCountRule(ip, now = new Date()) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const rule = await SecurityIpRule.findOne({ ip, mode: 'count', isActive: true })
      .select('failureCount countThreshold windowSeconds windowStartedAt alertedWindowStartedAt lockoutLevel')
      .lean();
    if (!rule) return null;

    const resetWindow = !rule.windowStartedAt
      || now.getTime() - new Date(rule.windowStartedAt).getTime() >= rule.windowSeconds * 1000;
    const filter = {
      _id: rule._id,
      mode: 'count',
      isActive: true,
      windowStartedAt: rule.windowStartedAt,
    };
    const update = resetWindow
      ? { $set: { failureCount: 1, windowStartedAt: now } }
      : { $inc: { failureCount: 1 } };
    const updated = await SecurityIpRule.findOneAndUpdate(filter, update, { new: true })
      .select('ip failureCount countThreshold windowSeconds windowStartedAt alertedWindowStartedAt lockoutLevel')
      .lean();
    if (updated) return updated;
  }
  return null;
}

async function claimCountAlert(rule, now) {
  const blockedUntil = new Date(
    now.getTime() + getProgressiveLoginLockDurationMs(rule.lockoutLevel),
  );
  const result = await SecurityIpRule.updateOne(
    {
      _id: rule._id,
      mode: 'count',
      isActive: true,
      failureCount: { $gte: rule.countThreshold },
      windowStartedAt: rule.windowStartedAt,
      alertedWindowStartedAt: { $ne: rule.windowStartedAt },
    },
    {
      $set: {
        alertedWindowStartedAt: rule.windowStartedAt,
        blockedUntil,
      },
      $inc: { lockoutLevel: 1 },
    },
  );
  return result.modifiedCount > 0;
}

export async function recordLoginSecurityEvent({
  type,
  ip,
  username = '',
  accountId = null,
  description = '',
  now = new Date(),
}) {
  const event = await SecurityEvent.create({
    type,
    ip: safeText(ip, 64),
    username: safeText(username, 64),
    accountId,
    description: safeText(description, 1000),
    createdAt: now,
  });

  if (type !== 'login_failure' || !ip) return { event, countThreshold: null };
  const rule = await incrementCountRule(ip, now);
  if (!rule) return { event, countThreshold: null };
  if (rule.failureCount < rule.countThreshold || !await claimCountAlert(rule, now)) {
    return { event, countThreshold: rule.countThreshold };
  }

  const alertEvent = await SecurityEvent.create({
    type: 'login_count_alert',
    ip,
    count: rule.failureCount,
    threshold: rule.countThreshold,
    description: `${rule.failureCount} failed login attempts from this IP within ${rule.windowSeconds} seconds. Sign-in is paused temporarily.`,
    createdAt: now,
  });
  await sendSecurityAlert(alertEvent);
  return { event, countThreshold: rule.countThreshold };
}

export async function getSecurityIpLock(ip, now = new Date()) {
  if (!ip) return null;
  const rule = await SecurityIpRule.findOne({
    ip,
    isActive: true,
    $or: [
      { mode: 'block' },
      { mode: 'count', blockedUntil: { $gt: now } },
    ],
  }).select('mode blockedUntil').lean();
  return rule ? { mode: rule.mode, blockedUntil: rule.blockedUntil } : null;
}

export async function recordApiScanIncident({ ip, path, method, now = Date.now() }) {
  const incident = apiScanDetector({ ip, path, method, now });
  if (!incident) return null;

  const event = await SecurityEvent.create({
    type: 'api_scan',
    ip: incident.ip,
    method: incident.method,
    apiPaths: incident.apiPaths,
    count: incident.count,
    threshold: 10,
    description: `Detected ${incident.count} requests to missing API paths from this IP within 60 seconds.`,
    createdAt: new Date(now),
  });
  await sendSecurityAlert(event);
  return event;
}

export async function testSecurityTelegramConfig(config) {
  return deliverTelegramMessage(config, 'SYSTEM MDM Security Alert test message.');
}
