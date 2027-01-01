import { promisify } from 'node:util';
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import Account from '../models/Account.js';
import AccountHistory from '../models/AccountHistory.js';
import Brand from '../models/Brand.js';
import Role from '../models/Role.js';
import SubBrand from '../models/SubBrand.js';
import TelegramBot from '../models/TelegramBot.js';
import { appConnection } from '../db/connections.js';
import { registerAccountSession, setSessionCookie } from '../middleware/accountAuth.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import { canManageBrand } from '../utils/brandAccess.js';
import { validatePermissions } from '../utils/permissions.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
  readListSearch,
} from '../utils/listPagination.js';
import {
  ACCOUNT_ONLINE_WINDOW_MS,
  getAccountOnlineStatus,
  getAccountTelegramChatIds,
  getActiveTwoFactorOtp,
  normalizeTelegramChatIds,
  readProfileImageData,
} from '../utils/accountSecurity.js';

export { validatePermissions };

const router = Router();
const scrypt = promisify(scryptCallback);
const ACCOUNT_LIST_ROUTE = '/settings/account/list';
const ACCOUNT_LIST_TAB_PERMISSION = `${ACCOUNT_LIST_ROUTE}::tab:accounts`;

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function normalizeSubBrandIds(value) {
  const ids = value == null || value === '' ? [] : Array.isArray(value) ? value : [value];
  if (ids.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw requestError('Select valid Subbrands');
  }
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

export function getAccountUpdateFilter(req, accountId) {
  return req.isSuperAdmin
    ? { _id: accountId }
    : { _id: accountId, brandId: req.brandId };
}

export function normalizeAccountUsername(value) {
  const username = value.toLowerCase();
  if (!/^@[a-z0-9._-]{2,63}$/.test(username)) {
    throw requestError('Username must start with @ and contain 2-63 letters, numbers, dots, underscores, or hyphens');
  }
  return username;
}

export function normalizeAccountUsernameDisplay(value) {
  const username = value.trim();
  normalizeAccountUsername(username);
  return username;
}

export function normalizeMaxDeviceSessions(value) {
  const maxDeviceSessions = Number(value);
  if (!Number.isInteger(maxDeviceSessions) || maxDeviceSessions < 1 || maxDeviceSessions > 20) {
    throw requestError('Maximum devices must be a whole number from 1 to 20');
  }
  return maxDeviceSessions;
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

export function normalizeDefaultPage(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw requestError('Default page must be a route path');
  const path = value.trim();
  if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')
    || path.length > 200 || path.includes('?') || path.includes('#')) {
    throw requestError('Default page must be a valid route path');
  }
  return path;
}

function publicAccount(account) {
  const value = typeof account.toObject === 'function' ? account.toObject() : { ...account };
  value.telegramChatIds = getAccountTelegramChatIds(value);
  for (const field of [
    'passwordHash', 'authVersion', 'loginAttempts', 'loginLockoutLevel', 'loginLockedUntil',
    'twoFactorChallengeHash', 'twoFactorCodeHash', 'twoFactorCodeEncrypted',
    'twoFactorExpiresAt', 'twoFactorAttempts', 'twoFactorRememberDevice',
    'trustedDevices', 'activeSessions',
  ]) delete value[field];
  return value;
}

function presentAccountRow(account, now = Date.now()) {
  const onlineStatus = getAccountOnlineStatus(account, now);
  const activeOtp = getActiveTwoFactorOtp(account, now);
  return {
    ...publicAccount(account),
    isOnline: onlineStatus.isOnline,
    onlineDeviceCount: onlineStatus.onlineDeviceCount,
    activeOtp,
  };
}

async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

async function passwordMatches(password, storedHash) {
  const [algorithm, saltHex, hashHex, extra] = String(storedHash || '').split('$');
  if (algorithm !== 'scrypt' || !/^[a-f0-9]{32}$/i.test(saltHex || '')
    || !/^[a-f0-9]{128}$/i.test(hashHex || '') || extra) {
    return false;
  }
  const expected = Buffer.from(hashHex, 'hex');
  const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(expected, actual);
}

async function buildValues(body, { creating = false } = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Account details must be an object');
  }
  const name = readText(body.name, 'Name', 120, true);
  const usernameDisplay = normalizeAccountUsernameDisplay(readText(body.username, 'Username', 64, true));
  const username = normalizeAccountUsername(usernameDisplay);
  if (!mongoose.isValidObjectId(body.brandId)) throw requestError('Select a valid Brand');
  if (!mongoose.isValidObjectId(body.roleId)) throw requestError('Select a valid Role');
  const subBrandIds = normalizeSubBrandIds(body.subBrandIds ?? body.subBrandId);
  if (body.telegramBotId && !mongoose.isValidObjectId(body.telegramBotId)) throw requestError('Select a valid Telegram Bot');
  if (body.twoFactorEnabled !== undefined && typeof body.twoFactorEnabled !== 'boolean') {
    throw requestError('2FA must be true or false');
  }
  const twoFactorEnabled = body.twoFactorEnabled ?? false;
  const maxDeviceSessions = body.maxDeviceSessions === undefined
    ? undefined
    : normalizeMaxDeviceSessions(body.maxDeviceSessions);
  const { telegramChatIds, telegramChatId } = body.telegramBotId
    ? normalizeTelegramChatIds(body.telegramChatIds, body.telegramChatId, twoFactorEnabled)
    : { telegramChatIds: [], telegramChatId: '' };
  const password = body.password === undefined ? '' : body.password;
  if (typeof password !== 'string') throw requestError('Password must be text');
  if (creating && password.length < 8) throw requestError('Password must be at least 8 characters');
  if (password && password.length < 8) throw requestError('Password must be at least 8 characters');
  if (password.length > 128) throw requestError('Password must be 128 characters or fewer');

  const [brand, role, subBrands, telegramBot] = await Promise.all([
    Brand.findById(body.brandId).select('_id').lean(),
    Role.findById(body.roleId).select('brandId defaultPermissions').lean(),
    subBrandIds.length ? SubBrand.find({ _id: { $in: subBrandIds } }).select('brandId').lean() : [],
    body.telegramBotId ? TelegramBot.findById(body.telegramBotId).select('brandId').lean() : null,
  ]);
  if (!brand) throw requestError('Selected Brand was not found');
  if (!role) throw requestError('Selected Role was not found');
  if (String(role.brandId) !== String(body.brandId)) throw requestError('Selected Role must belong to the selected Brand');
  if (subBrands.length !== subBrandIds.length) throw requestError('Selected Subbrand was not found');
  if (subBrands.some((subBrand) => String(subBrand.brandId) !== String(body.brandId))) {
    throw requestError('Selected Subbrands must belong to the selected Brand');
  }
  if (body.telegramBotId && !telegramBot) throw requestError('Selected Telegram Bot was not found');
  if (telegramBot && String(telegramBot.brandId) !== String(body.brandId)) {
    throw requestError('Selected Telegram Bot must belong to the selected Brand');
  }
  if (twoFactorEnabled && !telegramBot) {
    throw requestError('Select a Telegram Bot before enabling 2FA');
  }

  const values = {
    name,
    username,
    usernameDisplay,
    brandId: body.brandId,
    roleId: body.roleId,
    permissions: role.defaultPermissions || {},
    subBrandId: subBrandIds[0] || null,
    subBrandIds,
    telegramBotId: body.telegramBotId || null,
    telegramChatId,
    telegramChatIds,
    twoFactorEnabled,
    ...(maxDeviceSessions === undefined ? {} : { maxDeviceSessions }),
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
  if (password) values.passwordHash = await hashPassword(password);
  return values;
}

async function addHistory(account, action, details = '') {
  await AccountHistory.create({
    accountObjectId: account._id,
    accountId: account.accountId,
    accountName: account.name,
    action,
    details,
  });
}

async function rejectProtectedAdministrator(accountId, res) {
  const protectedUsername = process.env.SUPER_ADMIN_USERNAME?.trim().toLowerCase();
  const protectedAccountFilter = [{ _id: accountId, isSuperAdmin: true }];
  if (protectedUsername) protectedAccountFilter.push({ _id: accountId, username: protectedUsername });
  if (!await Account.exists({ $or: protectedAccountFilter })) return false;
  res.status(409).json({ message: 'The protected Administrator Account cannot be changed, blocked, or deleted' });
  return true;
}

function handleDuplicate(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'An Account with this username or ID already exists' });
  return true;
}

const populateFields = [
  { path: 'roleId', select: 'roleId name code' },
  { path: 'brandId', select: 'brandId code name' },
  { path: 'subBrandId', select: 'subBrandId code name' },
  { path: 'subBrandIds', select: 'subBrandId code name' },
  { path: 'telegramBotId', select: 'telegramBotId username name' },
];

function isProtectedAdministrator(account) {
  const protectedUsername = process.env.SUPER_ADMIN_USERNAME?.trim().toLowerCase();
  return Boolean(account?.isSuperAdmin
    || (protectedUsername && account?.username === protectedUsername));
}

function canManageAccountDevices(req) {
  if (req.isSuperAdmin) return true;
  const permissions = req.account?.permissions || {};
  if (!Object.keys(permissions).length) return true;
  return permissions[ACCOUNT_LIST_ROUTE]?.read === true
    && permissions[ACCOUNT_LIST_TAB_PERMISSION]?.read === true
    && permissions[ACCOUNT_LIST_TAB_PERMISSION]?.edit === true;
}

async function getAccountForDeviceManagement(req, accountId) {
  if (!mongoose.isValidObjectId(accountId)) throw requestError('Invalid Account ID');
  if (!canManageAccountDevices(req)) {
    throw requestError('Account Edit permission is required to manage devices', 403);
  }
  const account = await Account.findOne(getAccountUpdateFilter(req, accountId))
    .select('accountId name brandId isActive isSuperAdmin authVersion maxDeviceSessions +activeSessions')
    .lean();
  if (!account) throw requestError('Account was not found', 404);
  if (isProtectedAdministrator(account)) {
    throw requestError('The protected Administrator Account devices cannot be changed', 409);
  }
  if (!canManageBrand(req, account.brandId)) {
    throw requestError('Accounts can only be managed in your Brand', 403);
  }
  return account;
}

function getActiveDeviceSessions(account, now) {
  if (!account.isActive) return [];
  const maxDeviceSessions = Math.min(
    20,
    Math.max(1, Math.floor(Number(account.maxDeviceSessions) || 1)),
  );
  return (account.activeSessions || [])
    .filter((session) => (
      Number(session.authVersion || 0) === (Number(account.authVersion) || 0)
      && new Date(session.expiresAt || 0).getTime() > now
    ))
    .slice(-maxDeviceSessions)
    .map((session) => {
      const lastSeenAt = session.lastSeenAt || session.createdAt;
      return {
        sessionId: session.sessionId,
        deviceLabel: session.deviceLabel || 'Unknown device',
        ipAddress: session.ipAddress || '',
        createdAt: session.createdAt,
        lastSeenAt,
        expiresAt: session.expiresAt,
        isOnline: new Date(lastSeenAt || 0).getTime() >= now - ACCOUNT_ONLINE_WINDOW_MS,
      };
    });
}

async function ensureRoleCapacity(roleId, brandId) {
  const role = await Role.findOne({ _id: roleId, brandId }).select('name userLimit').lean();
  if (!role) throw requestError('Selected Role was not found');
  const accountCount = await Account.countDocuments({ roleId, brandId });
  if (accountCount >= role.userLimit) {
    throw requestError(`Role "${role.name}" has reached its user limit`, 409);
  }
}

async function ensureStaffNameAvailable(name, roleId, brandId, excludeAccountId = null) {
  const staffRoles = await Role.find({
    brandId,
    $or: [{ code: /^STAFF$/i }, { name: /^STAFF$/i }],
  }).select('_id').lean();
  const staffRoleIds = staffRoles.map((role) => role._id);
  if (!staffRoleIds.some((id) => String(id) === String(roleId))) return;

  const escapedName = name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const accountFilter = {
    brandId,
    roleId: { $in: staffRoleIds },
    name: { $regex: `^${escapedName}$`, $options: 'i' },
  };
  if (excludeAccountId) accountFilter._id = { $ne: excludeAccountId };
  if (await Account.exists(accountFilter)) {
    throw requestError(`A STAFF Account already uses the Name "${name}"`, 409);
  }
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/account/list', 'accounts');
    const accountFilter = showAllBrands ? { brandId: { $ne: null } } : { brandId: req.brandId };
    const pagination = parseListPagination(req.query);
    const search = readListSearch(req.query.search);
    if (search) {
      const [directSearch, roles, brands, subBrands, bots] = await Promise.all([
        Promise.resolve(buildListSearch(search, [
          'accountId',
          'name',
          'username',
          'usernameDisplay',
          'telegramChatId',
          'telegramChatIds',
        ])),
        Role.find(buildListSearch(search, ['name', 'roleId'])).select('_id').lean(),
        Brand.find(buildListSearch(search, ['name', 'brandId', 'code'])).select('_id').lean(),
        SubBrand.find(buildListSearch(search, ['name', 'subBrandId', 'code'])).select('_id').lean(),
        TelegramBot.find(buildListSearch(search, ['name', 'username'])).select('_id').lean(),
      ]);
      const searchConditions = [
        ...directSearch.$or,
        { roleId: { $in: roles.map(({ _id }) => _id) } },
        { brandId: { $in: brands.map(({ _id }) => _id) } },
        { $or: [
          { subBrandId: { $in: subBrands.map(({ _id }) => _id) } },
          { subBrandIds: { $in: subBrands.map(({ _id }) => _id) } },
        ] },
        { telegramBotId: { $in: bots.map(({ _id }) => _id) } },
      ];
      const onlineQuery = search.toLocaleLowerCase();
      if ('online'.includes(onlineQuery)) {
        searchConditions.push({
          activeSessions: {
            $elemMatch: {
              authVersion: { $exists: true },
              lastSeenAt: { $gte: new Date(Date.now() - ACCOUNT_ONLINE_WINDOW_MS) },
              expiresAt: { $gt: new Date() },
            },
          },
        });
      } else if ('offline'.includes(onlineQuery)) {
        searchConditions.push({
          $nor: [{
            activeSessions: {
              $elemMatch: {
                lastSeenAt: { $gte: new Date(Date.now() - ACCOUNT_ONLINE_WINDOW_MS) },
                expiresAt: { $gt: new Date() },
              },
            },
          }],
        });
      }
      if ('active'.includes(onlineQuery)) searchConditions.push({ isActive: true });
      if ('disabled'.includes(onlineQuery)) searchConditions.push({ isActive: false });
      accountFilter.$and = [...(accountFilter.$and || []), { $or: searchConditions }];
    }
    const result = await executeListQuery(Account.find(accountFilter)
      .select('-profileImage +activeSessions +authVersion +twoFactorCodeEncrypted +twoFactorExpiresAt +twoFactorAttempts')
      .populate(populateFields)
      .sort(getSettingsOrderSort(req.query.order)), Account, accountFilter, pagination);
    const accounts = result.items;
    const now = Date.now();

    // Aggregate contract stats per createBy using raw collection to bypass tenant middleware hooks.
    // Count contracts that have ever reached an active stage — exclude applicant, terminated, rejected, cancelled, failed.
    const COUNTED_STATUSES = [
      'ceo_pending', 'ceo_approved', 'device_enroled', 'pending_schedule',
      'activated', 'pending_redeem', 'pending_unenrole', 'redeemed',
    ];
    const rawStats = await appConnection.collection('contracts').aggregate([
      { $match: { status: { $in: COUNTED_STATUSES } } },
      {
        $group: {
          _id: { $trim: { input: { $ifNull: ['$createBy', ''] } } },
          customerCount: { $sum: 1 },
          totalAmount: {
            $sum: {
              $convert: { input: '$disbursement.amount', to: 'double', onError: 0, onNull: 0 },
            },
          },
        },
      },
      { $sort: { customerCount: -1 } },
    ]).toArray();

    // Totals across all createBy entries
    const totalCustomerCount = rawStats.reduce((sum, r) => sum + (r.customerCount || 0), 0);
    const totalAmount = rawStats.reduce((sum, r) => sum + (r.totalAmount || 0), 0);

    // Build a case-insensitive name lookup from accounts
    const accountNameSet = new Set(accounts.map((a) => (a.name || '').trim().toLowerCase()));

    // Try to match createBy → account name (case-insensitive)
    const statsMap = {};
    for (const row of rawStats) {
      const key = (row._id || '').toLowerCase();
      if (key) statsMap[key] = { customerCount: row.customerCount, totalAmount: row.totalAmount };
    }

    return res.json({
      ...formatListResponse('accounts', {
        ...result,
        items: accounts.map((account) => {
          const key = (account.name || '').trim().toLowerCase();
          return {
            ...presentAccountRow(account, now),
            contractStats: statsMap[key] || { customerCount: 0, totalAmount: 0 },
          };
        }),
      }),
      // All createBy entries (for display in a summary breakdown)
      contractStatsByCreator: rawStats.map((r) => ({
        createBy: r._id || '(unknown)',
        customerCount: r.customerCount,
        totalAmount: r.totalAmount,
        isAccount: accountNameSet.has((r._id || '').toLowerCase()),
      })),
      totalContractStats: { customerCount: totalCustomerCount, totalAmount },
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/sessions', async (req, res, next) => {
  try {
    const account = await getAccountForDeviceManagement(req, req.params.id);
    const devices = getActiveDeviceSessions(account, Date.now());
    res.set('Cache-Control', 'no-store');
    return res.json({ devices });
  } catch (error) {
    return next(error);
  }
});

router.post('/:id/sessions/:sessionId/command', async (req, res, next) => {
  try {
    const account = await getAccountForDeviceManagement(req, req.params.id);
    const { sessionId } = req.params;
    const action = req.body?.action;
    if (!/^[A-Za-z0-9_-]{20,80}$/.test(sessionId)) {
      throw requestError('Invalid device session ID');
    }
    if (!['logout', 'reload'].includes(action)) {
      throw requestError('Action must be logout or reload');
    }

    const now = new Date();
    const device = getActiveDeviceSessions(account, now.getTime())
      .find((session) => session.sessionId === sessionId);
    if (!device) return res.status(404).json({ message: 'Active device session was not found' });

    const sessionFilter = {
      _id: account._id,
      activeSessions: {
        $elemMatch: {
          sessionId,
          authVersion: Number(account.authVersion) || 0,
          expiresAt: { $gt: now },
        },
      },
    };
    const update = action === 'logout'
      ? { $pull: { activeSessions: { sessionId } } }
      : {
        $set: {
          'activeSessions.$.pendingCommand': 'reload',
          'activeSessions.$.commandIssuedAt': now,
        },
      };
    const result = await Account.updateOne(sessionFilter, update);
    if (result.modifiedCount !== 1) {
      return res.status(409).json({ message: 'The device session changed before the action was applied' });
    }

    await addHistory(
      account,
      action === 'logout' ? 'force_logout' : 'force_reload',
      `${device.deviceLabel} · ${device.ipAddress || 'IP unavailable'}`,
    );
    return res.json({ success: true, action });
  } catch (error) {
    return next(error);
  }
});

router.get('/profile', async (req, res, next) => {
  try {
    if (isProtectedAdministrator(req.account)) {
      return res.status(403).json({ message: 'The protected Administrator cannot use Account Profile settings' });
    }
    const account = await Account.findOne({ _id: req.account._id, isSuperAdmin: { $ne: true } })
      .populate(populateFields)
      .lean();
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    return res.json({ account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/profile/photo', async (req, res, next) => {
  try {
    if (isProtectedAdministrator(req.account)) {
      return res.status(403).json({ message: 'The protected Administrator cannot use Account Profile settings' });
    }
    const profileImage = readProfileImageData(req.body?.profileImage);
    const account = await Account.findOneAndUpdate(
      { _id: req.account._id, isSuperAdmin: { $ne: true } },
      { $set: { profileImage } },
      { new: true },
    ).populate(populateFields);
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    return res.json({ account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

router.put('/profile', async (req, res, next) => {
  try {
    if (isProtectedAdministrator(req.account)) {
      return res.status(403).json({ message: 'The protected Administrator cannot use Account Profile settings' });
    }
    const body = req.body || {};
    const { currentPassword, password, twoFactorEnabled } = body;
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 128) {
      throw requestError('Enter your current password to update Account settings');
    }
    if (typeof twoFactorEnabled !== 'boolean') {
      throw requestError('2FA must be true or false');
    }
    if (password !== undefined && typeof password !== 'string') {
      throw requestError('New password must be text');
    }
    if (password && (password.length < 8 || password.length > 128)) {
      throw requestError('New password must be 8-128 characters');
    }
    const telegramBotId = body.telegramBotId ?? '';
    if (telegramBotId !== '' && (typeof telegramBotId !== 'string' || !mongoose.isValidObjectId(telegramBotId))) {
      throw requestError('Select a valid Telegram Bot');
    }
    const { telegramChatIds, telegramChatId } = telegramBotId
      ? normalizeTelegramChatIds(body.telegramChatIds, body.telegramChatId, twoFactorEnabled)
      : { telegramChatIds: [], telegramChatId: '' };
    if (twoFactorEnabled && (!telegramBotId || !telegramChatIds.length)) {
      throw requestError('Select a Telegram Bot and enter a Telegram ID to enable 2FA');
    }

    const account = await Account.findById(req.account._id)
      .select('+passwordHash +authVersion +loginAttempts +loginLockoutLevel +loginLockedUntil +activeSessions +trustedDevices +twoFactorChallengeHash +twoFactorCodeHash +twoFactorCodeEncrypted +twoFactorExpiresAt +twoFactorAttempts');
    if (!account || account.isSuperAdmin || isProtectedAdministrator(account)) {
      return res.status(403).json({ message: 'The protected Administrator cannot use Account Profile settings' });
    }
    if (!await passwordMatches(currentPassword, account.passwordHash)) {
      return res.status(403).json({ message: 'Current password is incorrect' });
    }
    if (telegramBotId && !await TelegramBot.exists({ _id: telegramBotId, brandId: account.brandId })) {
      throw requestError('Selected Telegram Bot must belong to your Brand');
    }

    const currentMaxDevices = Number(account.maxDeviceSessions) || 1;
    let nextMaxDevices = currentMaxDevices;
    if (body.maxDeviceSessions !== undefined) {
      const parsedMax = Number(body.maxDeviceSessions);
      if (!Number.isInteger(parsedMax) || parsedMax < 1 || (parsedMax !== currentMaxDevices && parsedMax > 3)) {
        throw requestError('Maximum devices in Profile must be a whole number from 1 to 3');
      }
      nextMaxDevices = parsedMax;
    }

    if (body.profileImage !== undefined) {
      account.profileImage = readProfileImageData(body.profileImage);
    }
    const resetDeviceTrust = Boolean(password) || twoFactorEnabled !== account.twoFactorEnabled;
    account.telegramBotId = telegramBotId || null;
    account.telegramChatId = telegramChatId;
    account.telegramChatIds = telegramChatIds;
    account.twoFactorEnabled = twoFactorEnabled;
    account.maxDeviceSessions = nextMaxDevices;
    if (nextMaxDevices < (account.activeSessions?.length || 0)) {
      account.activeSessions = account.activeSessions.slice(-nextMaxDevices);
    }
    if (password) {
      account.passwordHash = await hashPassword(password);
      account.loginAttempts = 0;
      account.loginLockoutLevel = 0;
      account.loginLockedUntil = null;
    }
    if (resetDeviceTrust) account.trustedDevices = [];
    account.authVersion = (Number(account.authVersion) || 0) + 1;
    account.twoFactorChallengeHash = '';
    account.twoFactorCodeHash = '';
    account.twoFactorCodeEncrypted = '';
    account.twoFactorExpiresAt = null;
    account.twoFactorAttempts = 0;
    account.twoFactorRememberDevice = false;
    await account.save();
    const session = await registerAccountSession(account._id, req);
    setSessionCookie(res, session.account, session.sessionId);
    await account.populate(populateFields);
    return res.json({ account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

router.patch('/profile/photo', async (req, res, next) => {
  try {
    if (isProtectedAdministrator(req.account)) {
      return res.status(403).json({ message: 'The protected Administrator cannot use Account Profile settings' });
    }
    const profileImage = readProfileImageData(req.body?.profileImage);
    const account = await Account.findOneAndUpdate(
      { _id: req.account._id, isSuperAdmin: { $ne: true } },
      { $set: { profileImage } },
      { new: true },
    ).populate(populateFields);
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    return res.json({ account: publicAccount(account) });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = await buildValues(req.body, { creating: true });
    if (!canManageBrand(req, values.brandId)) return res.status(403).json({ message: 'Accounts can only be created in your Brand' });
    await ensureRoleCapacity(values.roleId, values.brandId);
    await ensureStaffNameAvailable(values.name, values.roleId, values.brandId);
    const accountId = `AC-${String(await nextSequenceValue('accountId')).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(
      Account,
      `account:${values.brandId}`,
      { brandId: values.brandId },
    );
    const account = await Account.create({ ...values, accountId, orderNum, isActive: false });
    await addHistory(account, 'created', 'Account created as Disabled');
    await account.populate(populateFields);
    return res.status(201).json({ account: presentAccountRow(account) });
  } catch (error) {
    if (handleDuplicate(error, res)) return undefined;
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    const values = await buildValues(req.body);
    if (!canManageBrand(req, values.brandId)) return res.status(403).json({ message: 'Accounts can only be assigned to your Brand' });
    const accountFilter = getAccountUpdateFilter(req, req.params.id);
    const current = await Account.findOne(accountFilter)
      .select('brandId twoFactorEnabled telegramBotId telegramChatId telegramChatIds roleId subBrandId subBrandIds maxDeviceSessions defaultPage');
    if (!current) return res.status(404).json({ message: 'Account was not found' });
    if (values.maxDeviceSessions === undefined) {
      values.maxDeviceSessions = Number(current.maxDeviceSessions) || 1;
    }
    const roleChanged = String(values.roleId) !== String(current.roleId);
    if (!roleChanged) delete values.permissions;
    if (String(values.brandId) !== String(current.brandId) || roleChanged) {
      await ensureRoleCapacity(values.roleId, values.brandId);
    }
    await ensureStaffNameAvailable(values.name, values.roleId, values.brandId, req.params.id);
    const currentSubBrandIds = (current.subBrandIds?.length
      ? current.subBrandIds
      : current.subBrandId ? [current.subBrandId] : []).map(String).sort();
    const nextSubBrandIds = values.subBrandIds.map(String).sort();
    const currentChatIds = getAccountTelegramChatIds(current);
    const securityChanged = Boolean(values.passwordHash)
      || values.twoFactorEnabled !== current.twoFactorEnabled
      || String(values.telegramBotId || '') !== String(current.telegramBotId || '')
      || currentChatIds.join(',') !== values.telegramChatIds.join(',')
      || String(values.brandId) !== String(current.brandId)
      || String(values.roleId) !== String(current.roleId)
      || currentSubBrandIds.join(',') !== nextSubBrandIds.join(',');
    const deviceLimitChanged = Number(values.maxDeviceSessions) !== (Number(current.maxDeviceSessions) || 1);
    const update = { $set: values };
    if (roleChanged) {
      update.$set.defaultPage = values.permissions?.[current.defaultPage]?.read === true
        ? current.defaultPage
        : '';
    }
    if (securityChanged) {
      update.$inc = { authVersion: 1 };
      update.$set.twoFactorChallengeHash = '';
      update.$set.twoFactorCodeHash = '';
      update.$set.twoFactorCodeEncrypted = '';
      update.$set.twoFactorExpiresAt = null;
    }
    if (values.passwordHash) {
      update.$set.loginAttempts = 0;
      update.$set.loginLockoutLevel = 0;
      update.$set.loginLockedUntil = null;
    }
    if (deviceLimitChanged) {
      update.$push = {
        activeSessions: {
          $each: [],
          $slice: -values.maxDeviceSessions,
        },
      };
    }
    const account = await Account.findOneAndUpdate(
      accountFilter,
      update,
      { new: true, runValidators: true },
    )
      .select('+activeSessions +authVersion +twoFactorCodeEncrypted +twoFactorExpiresAt +twoFactorAttempts')
      .populate(populateFields);
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    await addHistory(account, 'updated', 'Account details updated');
    return res.json({ account: presentAccountRow(account) });
  } catch (error) {
    if (handleDuplicate(error, res)) return undefined;
    return next(error);
  }
});

router.patch('/:id/status', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    if (typeof req.body?.isActive !== 'boolean') throw requestError('isActive must be true or false');
    const account = await Account.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: { isActive: req.body.isActive }, $inc: { authVersion: 1 } },
      { new: true },
    )
      .select('+activeSessions +authVersion +twoFactorCodeEncrypted +twoFactorExpiresAt +twoFactorAttempts')
      .populate(populateFields);
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    await addHistory(account, req.body.isActive ? 'activated' : 'blocked');
    return res.json({ account: presentAccountRow(account) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/permissions', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    const account = await Account.findOne({ _id: req.params.id, brandId: req.brandId })
      .select('permissions defaultPage accountId name')
      .lean();
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    return res.json({ permissions: account.permissions || {}, defaultPage: account.defaultPage || '' });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id/permissions', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    const permissions = validatePermissions(req.body?.permissions);
    const defaultPage = normalizeDefaultPage(req.body?.defaultPage);
    if (defaultPage && Object.keys(permissions).length && permissions[defaultPage]?.read !== true) {
      throw requestError('Default page requires Read permission');
    }
    const account = await Account.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: { permissions, defaultPage }, $inc: { authVersion: 1 } },
      { new: true },
    );
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    await addHistory(account, 'permissions_updated', 'Page permissions and default page updated');
    return res.json({ permissions: account.permissions || {}, defaultPage: account.defaultPage || '' });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id/history', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    if (!await Account.exists({ _id: req.params.id, brandId: req.brandId })) {
      return res.status(404).json({ message: 'Account was not found' });
    }
    const history = await AccountHistory.find({ accountObjectId: req.params.id })
      .sort({ createdAt: -1 })
      .limit(200)
      .lean();
    return res.json({ history });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Account ID');
    if (await rejectProtectedAdministrator(req.params.id, res)) return undefined;
    const account = await Account.findOne({ _id: req.params.id, brandId: req.brandId });
    if (!account) return res.status(404).json({ message: 'Account was not found' });
    await addHistory(account, 'deleted', 'Account deleted');
    await account.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
