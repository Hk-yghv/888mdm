import assert from 'node:assert/strict';
import test from 'node:test';
import { appConnection, dailyEntryConnection, settingsConnection } from './connections.js';
import AlertDelivery from '../models/AlertDelivery.js';
import BotAlertArchiveKey from '../models/BotAlertArchiveKey.js';
import Account from '../models/Account.js';
import AccountingTransaction from '../models/AccountingTransaction.js';
import AccountingItem from '../models/AccountingItem.js';
import AccountingBusinessEntry from '../models/AccountingBusinessEntry.js';
import Brand from '../models/Brand.js';
import CalendarEvent from '../models/CalendarEvent.js';
import CalculateSchedule from '../models/CalculateSchedule.js';
import Contract from '../models/Contract.js';
import CustomerPortalTelegramChallenge from '../models/CustomerPortalTelegramChallenge.js';
import CustomerPortalTelegramLink from '../models/CustomerPortalTelegramLink.js';
import DailyEntry from '../models/DailyEntry.js';
import LostModeBotSetting from '../models/LostModeBotSetting.js';
import LostModeSetting from '../models/LostModeSetting.js';
import MailConfig from '../models/MailConfig.js';
import MailConfigEditHistory from '../models/MailConfigEditHistory.js';
import NameSetting from '../models/NameSetting.js';
import ProductSetting from '../models/ProductSetting.js';
import PrintDocumentPreset from '../models/PrintDocumentPreset.js';
import Role from '../models/Role.js';
import SubBrand from '../models/SubBrand.js';
import TeamDayOff from '../models/TeamDayOff.js';
import TeamMember from '../models/TeamMember.js';
import TeamOrganization from '../models/TeamOrganization.js';
import TelegramBot from '../models/TelegramBot.js';

test('registers settings collections on the Settings connection', () => {
  const settingsModels = [
    Brand, SubBrand, Role, NameSetting, ProductSetting, PrintDocumentPreset, LostModeSetting, MailConfig, MailConfigEditHistory, TelegramBot, LostModeBotSetting,
  ];

  assert.ok(settingsModels.every((model) => model.db === settingsConnection));
  assert.equal(Role.schema.path('defaultPermissions').instance, 'Mixed');
});

test('registers workflow collections on the application connection', () => {
  const appModels = [
    Contract,
    CalculateSchedule,
    TeamMember,
    TeamDayOff,
    AlertDelivery,
    BotAlertArchiveKey,
    CalendarEvent,
    CustomerPortalTelegramChallenge,
    CustomerPortalTelegramLink,
  ];

  assert.ok(appModels.every((model) => model.db === appConnection));
  assert.equal(Contract.schema.path('contractSys').instance, 'String');
  assert.equal(Contract.schema.path('contractSys').options.maxlength, 100);
});

test('registers Daily Entry records on the dedicated database connection', () => {
  assert.equal(DailyEntry.db, dailyEntryConnection);
  assert.notEqual(DailyEntry.db, appConnection);
  assert.notEqual(DailyEntry.db, settingsConnection);
  assert.equal(AccountingTransaction.db, dailyEntryConnection);
  assert.equal(AccountingItem.db, dailyEntryConnection);
  assert.equal(AccountingBusinessEntry.db, dailyEntryConnection);
  assert.equal(TeamOrganization.db, dailyEntryConnection);
  assert.equal(AccountingTransaction.schema.path('fromAccount').instance, 'String');
  assert.equal(AccountingTransaction.schema.path('toAccount').instance, 'String');
  assert.equal(AccountingBusinessEntry.schema.path('fromDate').instance, 'String');
  assert.equal(AccountingBusinessEntry.schema.path('toDate').instance, 'String');
  assert.deepEqual(AccountingBusinessEntry.schema.path('type').enumValues, ['expense', 'income']);
});

test('declares compound indexes for high-volume tenant lists and alert delivery', () => {
  const hasIndex = (model, expected) => model.schema.indexes()
    .some(([keys]) => JSON.stringify(keys) === JSON.stringify(expected));

  assert.equal(hasIndex(Account, { brandId: 1, createdAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(NameSetting, { brandIds: 1, createdAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(PrintDocumentPreset, { brandId: 1, createdAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(CalculateSchedule, { brandId: 1, subBrandId: 1, updatedAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(Contract, { 'data.brandId': 1, 'data.subBrandId': 1, status: 1, createdAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(Contract, { 'data.customerId': 1, status: 1, updatedAt: -1, _id: -1 }), true);
  assert.equal(hasIndex(DailyEntry, { brandId: 1, subBrandId: 1, type: 1, date: -1, createdAt: -1 }), true);
  assert.equal(hasIndex(AccountingTransaction, { brandId: 1, subBrandId: 1, date: -1, time: -1, createdAt: -1 }), true);
  assert.equal(AccountingTransaction.schema.indexes().some(([keys, options]) => (
    JSON.stringify(keys) === JSON.stringify({ brandId: 1, subBrandId: 1, receiptNumber: 1 })
    && options?.unique === true
  )), true);
  assert.equal(hasIndex(Contract, { 'data.brandId': 1, 'data.subBrandId': 1, updatedAt: 1, _id: 1 }), true);
  assert.equal(hasIndex(AlertDelivery, { alertType: 1, botSettingId: 1, status: 1, scheduledAt: 1, updatedAt: 1 }), true);
  assert.equal(BotAlertArchiveKey.schema.indexes().some(([keys, options]) => (
    JSON.stringify(keys) === JSON.stringify({ keyHash: 1 })
    && options?.unique === true
  )), true);
  assert.equal(hasIndex(BotAlertArchiveKey, { alertType: 1, runDate: 1 }), true);
  assert.equal(hasIndex(CalendarEvent, { brandId: 1, date: 1, visibility: 1, createdAt: 1 }), true);
  assert.equal(hasIndex(CustomerPortalTelegramLink, { telegramUserId: 1 }), true);
  assert.equal(CustomerPortalTelegramChallenge.schema.indexes().some(([keys, options]) => (
    JSON.stringify(keys) === JSON.stringify({ expiresAt: 1 })
    && options?.expireAfterSeconds === 0
  )), true);
});
