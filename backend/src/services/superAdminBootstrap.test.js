import test from 'node:test';
import assert from 'node:assert/strict';
import Account from '../models/Account.js';
import TelegramBot from '../models/TelegramBot.js';
import { ensureProtectedAdministrator } from './superAdminBootstrap.js';

const CONFIG_KEYS = [
  'SUPER_ADMIN_NAME',
  'SUPER_ADMIN_USERNAME',
  'SUPER_ADMIN_PASSWORD_HASH',
  'SUPER_ADMIN_TELEGRAM_BOT',
  'SUPER_ADMIN_TELEGRAM_ID',
  'SUPER_ADMIN_ORDER_NUM',
];

async function withBootstrapConfig(run) {
  const previousValues = Object.fromEntries(CONFIG_KEYS.map((key) => [key, process.env[key]]));
  const originalAccountFindOne = Account.findOne;
  const originalTelegramBotFind = TelegramBot.find;
  Object.assign(process.env, {
    SUPER_ADMIN_NAME: 'Bootstrap Admin',
    SUPER_ADMIN_USERNAME: '@bootstrap-admin',
    SUPER_ADMIN_PASSWORD_HASH: `scrypt$${'a'.repeat(32)}$${'b'.repeat(128)}`,
    SUPER_ADMIN_TELEGRAM_BOT: 'Bootstrap Bot',
    SUPER_ADMIN_TELEGRAM_ID: '123456789',
    SUPER_ADMIN_ORDER_NUM: '31',
  });

  try {
    await run();
  } finally {
    for (const key of CONFIG_KEYS) {
      if (previousValues[key] === undefined) delete process.env[key];
      else process.env[key] = previousValues[key];
    }
    Account.findOne = originalAccountFindOne;
    TelegramBot.find = originalTelegramBotFind;
  }
}

function createAdministrator(orderNum) {
  let saveCount = 0;
  const account = {
    name: 'Bootstrap Admin',
    username: '@bootstrap-admin',
    usernameDisplay: '@bootstrap-admin',
    passwordHash: `scrypt$${'a'.repeat(32)}$${'b'.repeat(128)}`,
    twoFactorEnabled: true,
    telegramBotId: 'bot-id',
    telegramChatId: '123456789',
    roleId: null,
    brandId: null,
    subBrandId: null,
    subBrandIds: [],
    isActive: true,
    isSuperAdmin: true,
    set(values) {
      Object.assign(this, values);
    },
    async save() {
      saveCount += 1;
    },
    get saveCount() {
      return saveCount;
    },
  };
  if (orderNum !== undefined) account.orderNum = orderNum;
  return account;
}

async function stubAdministratorQueries(account) {
  Account.findOne = () => ({
    select: async () => account,
  });
  TelegramBot.find = () => ({
    select: () => ({
      lean: async () => [{ _id: 'bot-id' }],
    }),
  });
}

test('backfills a missing protected Administrator Ordernum from the environment', async () => {
  await withBootstrapConfig(async () => {
    const account = createAdministrator();
    await stubAdministratorQueries(account);

    const result = await ensureProtectedAdministrator();

    assert.equal(result.orderNum, 31);
    assert.equal(account.saveCount, 1);
  });
});

test('preserves the protected Administrator Ordernum when it is already set', async () => {
  await withBootstrapConfig(async () => {
    const account = createAdministrator(7);
    await stubAdministratorQueries(account);

    const result = await ensureProtectedAdministrator();

    assert.equal(result.orderNum, 7);
    assert.equal(account.saveCount, 0);
  });
});
