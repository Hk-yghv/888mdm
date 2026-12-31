import { isIP } from 'node:net';
import { Router } from 'express';
import mongoose from 'mongoose';
import SecurityAlertConfig from '../models/SecurityAlertConfig.js';
import SecurityEvent from '../models/SecurityEvent.js';
import SecurityIpRule from '../models/SecurityIpRule.js';
import { loginIpRateLimiter } from '../middleware/loginIpRateLimit.js';
import {
  SECURITY_ALERT_CONFIG_ID,
  testSecurityTelegramConfig,
} from '../services/securityMonitor.js';
import { encryptTelegramBotToken } from '../utils/telegramBotToken.js';

const router = Router();
const HISTORY_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const EVENT_TYPES = {
  login: ['login_success', 'login_failure', 'login_blocked'],
  api: ['api_scan'],
};

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireSuperAdmin(req, res, next) {
  if (!req.isSuperAdmin && !req.account?.isSuperAdmin) {
    return res.status(403).json({ message: 'Only the SuperAdmin can access Security History' });
  }
  return next();
}

function readDate(value, label) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw requestError(`${label} must use YYYY-MM-DD format`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw requestError(`${label} is invalid`);
  }
  return date;
}

function buildDateRange(query, field) {
  const from = readDate(query.from, 'From date');
  const to = readDate(query.to, 'To date');
  if (from && to && from > to) throw requestError('From date must be on or before To date');
  const range = {};
  if (from) range.$gte = from;
  if (to) {
    const end = new Date(to);
    end.setUTCDate(end.getUTCDate() + 1);
    range.$lt = end;
  }
  return Object.keys(range).length ? { [field]: range } : {};
}

function buildIpSearch(value) {
  const search = typeof value === 'string' ? value.trim() : '';
  if (!search) return {};
  if (search.length > 64 || !/^[0-9a-fA-F:.]+$/.test(search)) {
    throw requestError('IP search contains invalid characters');
  }
  const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return { ip: new RegExp(`^${escaped}`, 'i') };
}

function getPageNumber(value) {
  if (value === undefined) return 1;
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page < 1) throw requestError('Page must be a positive whole number');
  return page;
}

function normalizeIp(value) {
  const ip = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!isIP(ip)) throw requestError('Enter a valid IPv4 or IPv6 address');
  return ip;
}

function normalizeChatIds(value) {
  if (typeof value !== 'string' && !Array.isArray(value)) {
    throw requestError('Telegram Chat IDs must be text or a list of IDs');
  }
  const values = (Array.isArray(value) ? value : value.split(/[,\r\n]+/))
    .map((item) => String(item).trim())
    .filter(Boolean);
  const chatIds = [...new Set(values)];
  if (chatIds.length > 20 || chatIds.some((id) => !/^-?\d{1,20}$/.test(id))) {
    throw requestError('Enter up to 20 valid Telegram Chat IDs');
  }
  return chatIds;
}

function presentAlertConfig(config) {
  return {
    enabled: Boolean(config?.enabled),
    hasToken: Boolean(config?.tokenEncrypted),
    chatIds: config?.chatIds || [],
    lastAlertAt: config?.lastAlertAt || null,
    lastAlertStatus: config?.lastAlertStatus || '',
    lastAlertError: config?.lastAlertError || '',
    lastTestAt: config?.lastTestAt || null,
    lastTestStatus: config?.lastTestStatus || '',
    lastTestError: config?.lastTestError || '',
  };
}

router.use(requireSuperAdmin);

router.get('/events', async (req, res, next) => {
  try {
    const page = getPageNumber(req.query.page);
    const limit = 100;
    const filter = {
      ...buildIpSearch(req.query.ip),
      ...buildDateRange(req.query, 'createdAt'),
    };
    if (req.query.category && req.query.category !== 'all') {
      const types = EVENT_TYPES[req.query.category];
      if (!types) throw requestError('Select a valid Security History category');
      filter.type = { $in: types };
    }
    const [events, total] = await Promise.all([
      SecurityEvent.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SecurityEvent.countDocuments(filter),
    ]);
    return res.json({ events, total, page, pages: Math.ceil(total / limit) });
  } catch (error) {
    return next(error);
  }
});

router.get('/rules', async (req, res, next) => {
  try {
    const mode = req.query.mode;
    if (!['block', 'count'].includes(mode)) throw requestError('Select Block or Count rules');
    const filter = {
      mode,
      ...buildIpSearch(req.query.ip),
      ...buildDateRange(req.query, 'updatedAt'),
    };
    const rules = await SecurityIpRule.find(filter)
      .sort({ updatedAt: -1, _id: -1 })
      .limit(500)
      .lean();
    const now = Date.now();
    return res.json({
      rules: rules.map((rule) => ({
        ...rule,
        liveFailureCount: rule.mode === 'count'
          && rule.windowStartedAt
          && now - new Date(rule.windowStartedAt).getTime() < rule.windowSeconds * 1000
          ? rule.failureCount
          : 0,
      })),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/locks', async (req, res, next) => {
  try {
    const now = new Date();
    const ipSearch = buildIpSearch(req.query.ip);
    const activeLocks = new Map();
    loginIpRateLimiter.getActiveLocks(now.getTime())
      .filter(({ ip }) => !ipSearch.ip || ipSearch.ip.test(ip))
      .forEach((lock) => activeLocks.set(lock.ip, lock));

    const [countRules, permanentlyBlockedIps] = await Promise.all([
      SecurityIpRule.find({
        mode: 'count',
        isActive: true,
        blockedUntil: { $gt: now },
        ...ipSearch,
      }).select('ip blockedUntil').lean(),
      SecurityIpRule.distinct('ip', {
        mode: 'block',
        isActive: true,
        ...ipSearch,
      }),
    ]);
    permanentlyBlockedIps.forEach((ip) => activeLocks.delete(ip));
    countRules.forEach((rule) => {
      const current = activeLocks.get(rule.ip);
      if (!current
        || new Date(rule.blockedUntil).getTime() >= new Date(current.blockedUntil).getTime()) {
        activeLocks.set(rule.ip, {
          ip: rule.ip,
          source: 'count_rule',
          blockedUntil: rule.blockedUntil,
        });
      }
    });

    return res.json({
      locks: [...activeLocks.values()]
        .map((lock) => ({
          ...lock,
          remainingSeconds: Math.max(
            0,
            Math.ceil((new Date(lock.blockedUntil).getTime() - now.getTime()) / 1000),
          ),
        }))
        .sort((left, right) => (
          new Date(left.blockedUntil).getTime() - new Date(right.blockedUntil).getTime()
        )),
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/rules', async (req, res, next) => {
  try {
    const ip = normalizeIp(req.body?.ip);
    const mode = req.body?.mode;
    if (!['block', 'count'].includes(mode)) throw requestError('Select Block or Count mode');
    const countThreshold = req.body?.countThreshold === undefined
      ? 5
      : Number(req.body.countThreshold);
    if (!Number.isInteger(countThreshold) || countThreshold < 1 || countThreshold > 50) {
      throw requestError('Count threshold must be a whole number from 1 to 50');
    }
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 500) : '';
    const rule = await SecurityIpRule.findOneAndUpdate(
      { ip },
      {
        $set: {
          mode,
          isActive: true,
          countThreshold: mode === 'count' ? countThreshold : 5,
          windowSeconds: 60,
          failureCount: 0,
          windowStartedAt: null,
          alertedWindowStartedAt: null,
          lockoutLevel: 0,
          blockedUntil: null,
          reason,
          createdBy: req.account?._id || null,
          expiresAt: null,
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    ).lean();
    const action = mode === 'block'
      ? 'Blocked'
      : `Added to automatic Count after ${countThreshold} failed sign-ins per 60 seconds`;
    await SecurityEvent.create({
      type: 'ip_rule_added',
      ip,
      ruleMode: mode,
      createdBy: req.account?._id || null,
      description: `${action} by SuperAdmin.${reason ? ` Reason: ${reason}` : ''}`,
    });
    return res.json({ rule });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'An IP rule for this address already exists' });
    return next(error);
  }
});

router.delete('/rules/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid IP rule ID');
    const rule = await SecurityIpRule.findOneAndUpdate(
      { _id: req.params.id, isActive: true },
      {
        $set: {
          isActive: false,
          failureCount: 0,
          blockedUntil: null,
          expiresAt: new Date(Date.now() + HISTORY_RETENTION_MS),
        },
      },
      { new: false },
    ).lean();
    if (!rule) return res.status(404).json({ message: 'Active IP rule was not found' });
    if (rule.mode === 'count') loginIpRateLimiter.releaseIp(rule.ip);
    await SecurityEvent.create({
      type: 'ip_rule_released',
      ip: rule.ip,
      ruleMode: rule.mode,
      createdBy: req.account?._id || null,
      description: `${rule.mode === 'block' ? 'IP block released' : 'IP count monitoring removed'} by SuperAdmin.`,
    });
    return res.json({ rule: { ...rule, isActive: false } });
  } catch (error) {
    return next(error);
  }
});

router.post('/locks/release', async (req, res, next) => {
  try {
    const ip = normalizeIp(req.body?.ip);
    const ruleResult = await SecurityIpRule.updateMany(
      { ip, mode: 'count', isActive: true },
      {
        $set: {
          isActive: false,
          failureCount: 0,
          blockedUntil: null,
          expiresAt: new Date(Date.now() + HISTORY_RETENTION_MS),
        },
      },
    );
    const hadRuntimeLock = loginIpRateLimiter.getActiveLocks().some((lock) => lock.ip === ip);
    if (!ruleResult.modifiedCount && !hadRuntimeLock) {
      return res.status(404).json({ message: 'An active Count lock was not found for this IP' });
    }
    loginIpRateLimiter.releaseIp(ip);
    await SecurityEvent.create({
      type: 'ip_rule_released',
      ip,
      ruleMode: 'count',
      createdBy: req.account?._id || null,
      description: 'Active Count lock released and Count rules disabled by SuperAdmin.',
    });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.get('/config', async (_req, res, next) => {
  try {
    const config = await SecurityAlertConfig.findById(SECURITY_ALERT_CONFIG_ID)
      .select('+tokenEncrypted')
      .lean();
    return res.json({ config: presentAlertConfig(config) });
  } catch (error) {
    return next(error);
  }
});

router.put('/config', async (req, res, next) => {
  try {
    const body = req.body || {};
    if (body.enabled !== undefined && typeof body.enabled !== 'boolean') {
      throw requestError('Enabled must be true or false');
    }
    let config = await SecurityAlertConfig.findById(SECURITY_ALERT_CONFIG_ID).select('+tokenEncrypted');
    if (!config) config = new SecurityAlertConfig({ _id: SECURITY_ALERT_CONFIG_ID });

    if (body.botToken !== undefined) {
      if (typeof body.botToken !== 'string' || body.botToken.length > 200) {
        throw requestError('Telegram Bot Token must be text no longer than 200 characters');
      }
      if (body.botToken.trim()) config.tokenEncrypted = encryptTelegramBotToken(body.botToken.trim());
    }
    if (body.chatIds !== undefined) config.chatIds = normalizeChatIds(body.chatIds);
    if (body.enabled !== undefined) config.enabled = body.enabled;
    if (config.enabled && (!config.tokenEncrypted || !config.chatIds.length)) {
      throw requestError('Save a Bot Token and at least one Chat ID before enabling alerts');
    }
    config.updatedBy = req.account?._id || null;
    await config.save();
    return res.json({ config: presentAlertConfig(config) });
  } catch (error) {
    return next(error);
  }
});

router.post('/config/test', async (req, res, next) => {
  try {
    const config = await SecurityAlertConfig.findById(SECURITY_ALERT_CONFIG_ID).select('+tokenEncrypted');
    if (!config?.enabled || !config.tokenEncrypted || !config.chatIds.length) {
      throw requestError('Configure and enable the Security Alert Bot before testing');
    }
    const event = await SecurityEvent.create({
      type: 'telegram_test',
      ip: req.ip || '',
      createdBy: req.account?._id || null,
      alertStatus: 'pending',
      description: 'SuperAdmin tested the Security Alert Bot.',
    });
    let status = 'failed';
    let error = '';
    try {
      const sent = await testSecurityTelegramConfig(config);
      if (!sent) error = 'Telegram did not accept the test message.';
      else status = 'sent';
    } catch (sendError) {
      error = 'Telegram test failed; verify the Bot Token, Chat IDs, and network.';
      console.error('Security Telegram test failed:', sendError.message);
    }
    const testedAt = new Date();
    config.lastTestAt = testedAt;
    config.lastTestStatus = status;
    config.lastTestError = error;
    await config.save();
    event.alertStatus = status;
    event.alertError = error;
    await event.save();
    if (status !== 'sent') return res.status(502).json({ message: error });
    return res.json({ status, testedAt });
  } catch (error) {
    return next(error);
  }
});

export default router;
