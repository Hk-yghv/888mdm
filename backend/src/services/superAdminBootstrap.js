import Account from '../models/Account.js';
import TelegramBot from '../models/TelegramBot.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';

function requiredConfig(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} must be configured for the protected Administrator Account`);
  return value;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function readBootstrapConfig() {
  const username = requiredConfig('SUPER_ADMIN_USERNAME').toLowerCase();
  const passwordHash = requiredConfig('SUPER_ADMIN_PASSWORD_HASH');
  const name = requiredConfig('SUPER_ADMIN_NAME');
  const telegramBotName = requiredConfig('SUPER_ADMIN_TELEGRAM_BOT');
  const telegramChatId = requiredConfig('SUPER_ADMIN_TELEGRAM_ID');
  const configuredOrderNum = process.env.SUPER_ADMIN_ORDER_NUM?.trim();
  const orderNum = configuredOrderNum ? readSettingsOrderNumber(configuredOrderNum) : null;
  if (!/^@[a-z0-9._-]{2,63}$/.test(username)) {
    throw new Error('SUPER_ADMIN_USERNAME must use the configured @username format');
  }
  if (!/^scrypt\$[a-f0-9]{32}\$[a-f0-9]{128}$/i.test(passwordHash)) {
    throw new Error('SUPER_ADMIN_PASSWORD_HASH must be a scrypt hash in the Account password format');
  }
  if (!/^-?\d{1,20}$/.test(telegramChatId)) {
    throw new Error('SUPER_ADMIN_TELEGRAM_ID must contain only digits and may start with a minus sign');
  }
  return { username, passwordHash, name, telegramBotName, telegramChatId, orderNum };
}

export async function ensureProtectedAdministrator() {
  const config = readBootstrapConfig();
  const botNamePattern = new RegExp(`^${escapeRegex(config.telegramBotName)}$`, 'i');
  const bots = await TelegramBot.find({
    $or: [{ name: botNamePattern }, { username: botNamePattern }],
  }).select('_id').lean();
  if (bots.length !== 1) {
    throw new Error(`Expected exactly one Telegram Bot matching SUPER_ADMIN_TELEGRAM_BOT; found ${bots.length}`);
  }

  let account = await Account.findOne({ isSuperAdmin: true })
    .select('+passwordHash +authVersion');
  if (account && account.username !== config.username
    && await Account.exists({ username: config.username, _id: { $ne: account._id } })) {
    throw new Error('The configured Administrator username belongs to a different Account');
  }
  if (!account) {
    account = await Account.findOne({ username: config.username })
      .select('+passwordHash +authVersion');
  }

  if (!account) {
    const accountId = `AC-${String(await nextSequenceValue('accountId')).padStart(8, '0')}`;
    const orderNum = config.orderNum
      ?? await nextSettingsOrderNumber(Account, 'account:', { brandId: null });
    account = await Account.create({
      accountId,
      orderNum,
      name: config.name,
      username: config.username,
      usernameDisplay: config.username,
      passwordHash: config.passwordHash,
      twoFactorEnabled: true,
      telegramBotId: bots[0]._id,
      telegramChatId: config.telegramChatId,
      roleId: null,
      brandId: null,
      subBrandId: null,
      subBrandIds: [],
      isActive: true,
      isSuperAdmin: true,
    });
    console.log('Protected Administrator Account was provisioned');
    return account;
  }

  const securityFieldsChanged = account.passwordHash !== config.passwordHash
    || account.username !== config.username
    || !account.twoFactorEnabled
    || String(account.telegramBotId || '') !== String(bots[0]._id)
    || account.telegramChatId !== config.telegramChatId
    || !account.isSuperAdmin;
  const orderNum = Number.isSafeInteger(account.orderNum) && account.orderNum > 0
    ? account.orderNum
    : config.orderNum ?? await nextSettingsOrderNumber(Account, 'account:', { brandId: null });
  const values = {
    orderNum,
    name: config.name,
    username: config.username,
    usernameDisplay: config.username,
    passwordHash: config.passwordHash,
    twoFactorEnabled: true,
    telegramBotId: bots[0]._id,
    telegramChatId: config.telegramChatId,
    roleId: null,
    brandId: null,
    subBrandId: null,
    subBrandIds: [],
    isActive: true,
    isSuperAdmin: true,
  };
  const changed = Object.entries(values).some(([field, value]) => {
    if (field === 'subBrandIds') {
      const current = (account.subBrandIds || []).map(String).sort();
      return current.length !== 0;
    }
    return String(account[field] ?? '') !== String(value ?? '');
  });
  if (!changed) return account;

  account.set(values);
  if (securityFieldsChanged) {
    account.authVersion = (Number(account.authVersion) || 0) + 1;
    account.twoFactorChallengeHash = '';
    account.twoFactorCodeHash = '';
    account.twoFactorExpiresAt = null;
    account.twoFactorAttempts = 0;
  }
  await account.save();
  console.log('Protected Administrator Account settings were restored');
  return account;
}

export function getAdministratorReconcileInterval() {
  const interval = Number(process.env.SUPER_ADMIN_RECONCILE_INTERVAL_MS || 30000);
  if (!Number.isSafeInteger(interval) || interval < 10000) {
    throw new Error('SUPER_ADMIN_RECONCILE_INTERVAL_MS must be at least 10000 milliseconds');
  }
  return interval;
}
