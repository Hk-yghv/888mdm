import 'dotenv/config';
import mongoose from 'mongoose';
import { appConnection, settingsConnection } from '../src/db/connections.js';
import Account from '../src/models/Account.js';
import AccountHistory from '../src/models/AccountHistory.js';
import AlertDelivery from '../src/models/AlertDelivery.js';
import Brand from '../src/models/Brand.js';
import CalculateSchedule from '../src/models/CalculateSchedule.js';
import Contract from '../src/models/Contract.js';
import CustomerContractDocument from '../src/models/CustomerContractDocument.js';
import CustomerPortalCredential from '../src/models/CustomerPortalCredential.js';
import CustomerPortalTelegramChallenge from '../src/models/CustomerPortalTelegramChallenge.js';
import CustomerPortalTelegramLink from '../src/models/CustomerPortalTelegramLink.js';
import LostModeBotSetting from '../src/models/LostModeBotSetting.js';
import LostModeSetting from '../src/models/LostModeSetting.js';
import MailConfig from '../src/models/MailConfig.js';
import MailConfigEditHistory from '../src/models/MailConfigEditHistory.js';
import NameSetting from '../src/models/NameSetting.js';
import ProductSetting from '../src/models/ProductSetting.js';
import PrintDocumentPreset from '../src/models/PrintDocumentPreset.js';
import Role from '../src/models/Role.js';
import SecurityAlertConfig from '../src/models/SecurityAlertConfig.js';
import SecurityEvent from '../src/models/SecurityEvent.js';
import SecurityIpRule from '../src/models/SecurityIpRule.js';
import SubBrand from '../src/models/SubBrand.js';
import TeamDayOff from '../src/models/TeamDayOff.js';
import TeamMember from '../src/models/TeamMember.js';
import TelegramBot from '../src/models/TelegramBot.js';
import { getMongoConnectionOptions } from '../src/db/mongoOptions.js';
import { configureMongoDns } from '../src/db/mongoDns.js';
import { getMongoIdentity } from '../src/db/mongoUri.js';

const settingsModels = [
  Account,
  AccountHistory,
  Brand,
  LostModeBotSetting,
  LostModeSetting,
  MailConfig,
  MailConfigEditHistory,
  NameSetting,
  ProductSetting,
  PrintDocumentPreset,
  Role,
  SecurityAlertConfig,
  SecurityEvent,
  SecurityIpRule,
  SubBrand,
  TelegramBot,
];
const appModels = [
  AlertDelivery,
  CalculateSchedule,
  Contract,
  CustomerContractDocument,
  CustomerPortalCredential,
  CustomerPortalTelegramChallenge,
  CustomerPortalTelegramLink,
  TeamDayOff,
  TeamMember,
];

async function createModelIndexes(models) {
  for (const model of models) {
    await model.createIndexes();
    const indexCount = model.schema.indexes().length;
    console.log(`Verified ${indexCount} declared indexes for ${model.collection.collectionName}`);
  }
}

async function main() {
  configureMongoDns();
  const settingsMongoUri = process.env.MONGODB_URI;
  const appMongoUri = process.env.MONGODB_APP_URI;
  const addressMongoUri = process.env.MONGODB_ADDRESS_URI;
  if (!settingsMongoUri || !appMongoUri || !addressMongoUri) {
    throw new Error('All three MongoDB URIs must be configured before creating indexes');
  }
  const identities = [settingsMongoUri, appMongoUri, addressMongoUri].map(getMongoIdentity);
  if (identities.some((identity) => !identity) || new Set(identities).size !== identities.length) {
    throw new Error('MongoDB URIs must identify three distinct databases');
  }

  const options = getMongoConnectionOptions();
  let addressConnection;
  try {
    await Promise.all([
      settingsConnection.openUri(settingsMongoUri, { ...options, autoIndex: false }),
      appConnection.openUri(appMongoUri, { ...options, autoIndex: false }),
    ]);
    addressConnection = await mongoose.createConnection(addressMongoUri, options).asPromise();

    await createModelIndexes(settingsModels);
    await createModelIndexes(appModels);
    await addressConnection.db.collection('locations').createIndex({ name: 1 });
    console.log('Verified address location name index');
  } finally {
    await Promise.allSettled([
      addressConnection?.close(),
      appConnection.close(),
      settingsConnection.close(),
    ].filter(Boolean));
  }
}

main().catch((error) => {
  console.error('Database index provisioning failed:', error.message);
  process.exitCode = 1;
});
