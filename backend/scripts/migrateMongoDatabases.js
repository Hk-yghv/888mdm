import 'dotenv/config';
import mongoose from 'mongoose';
import AlertDelivery from '../src/models/AlertDelivery.js';
import Brand from '../src/models/Brand.js';
import CalculateSchedule from '../src/models/CalculateSchedule.js';
import Contract from '../src/models/Contract.js';
import LostModeBotSetting from '../src/models/LostModeBotSetting.js';
import LostModeSetting from '../src/models/LostModeSetting.js';
import NameSetting from '../src/models/NameSetting.js';
import ProductSetting from '../src/models/ProductSetting.js';
import PrintDocumentPreset from '../src/models/PrintDocumentPreset.js';
import Role from '../src/models/Role.js';
import SubBrand from '../src/models/SubBrand.js';
import TeamDayOff from '../src/models/TeamDayOff.js';
import TeamMember from '../src/models/TeamMember.js';
import TelegramBot from '../src/models/TelegramBot.js';
import { getMongoIdentity } from '../src/db/mongoUri.js';

const BATCH_SIZE = 50;
const settingsModels = [
  Brand,
  SubBrand,
  Role,
  NameSetting,
  ProductSetting,
  PrintDocumentPreset,
  LostModeSetting,
  TelegramBot,
  LostModeBotSetting,
];
const appModels = [Contract, CalculateSchedule, TeamMember, TeamDayOff, AlertDelivery];

async function copyCollection(sourceDb, targetDb, collectionName) {
  const exists = await sourceDb.listCollections({ name: collectionName }, { nameOnly: true }).hasNext();
  if (!exists) return 0;

  const sourceCollection = sourceDb.collection(collectionName);
  const targetCollection = targetDb.collection(collectionName);
  let batch = [];
  let copiedCount = 0;

  const flushBatch = async () => {
    if (!batch.length) return;
    const operations = batch.map((document) => {
      const { _id, ...fields } = document;
      return {
        updateOne: {
          filter: { _id },
          update: { $setOnInsert: fields },
          upsert: true,
        },
      };
    });
    const result = await targetCollection.bulkWrite(operations, { ordered: false });
    copiedCount += result.upsertedCount || 0;
    batch = [];
  };

  for await (const document of sourceCollection.find({}).batchSize(BATCH_SIZE)) {
    batch.push(document);
    if (batch.length >= BATCH_SIZE) await flushBatch();
  }
  await flushBatch();
  return copiedCount;
}

async function copyModelCollections(sourceDb, targetDb, models, targetLabel) {
  for (const model of models) {
    const copiedCount = await copyCollection(sourceDb, targetDb, model.collection.name);
    console.log(`${targetLabel}: ${model.collection.name} (${copiedCount} new records)`);
  }
  const sequenceCount = await copyCollection(sourceDb, targetDb, 'sequences');
  console.log(`${targetLabel}: sequences (${sequenceCount} new records)`);
}

async function connect(uri, name, connections) {
  const connection = mongoose.createConnection(uri);
  connections.push(connection);
  await connection.asPromise();
  console.log(`Connected to ${name} database`);
  return connection;
}

async function migrate() {
  const sourceUri = process.env.MONGODB_URI;
  const settingsUri = process.env.MONGODB_URI;
  const appUri = process.env.MONGODB_APP_URI;
  const addressUri = process.env.MONGODB_ADDRESS_URI;
  if (!sourceUri) throw new Error('MONGODB_URI must point to the Settings database and existing records');
  if (!appUri) throw new Error('MONGODB_APP_URI must be configured');
  if (!addressUri) throw new Error('MONGODB_ADDRESS_URI must be configured');

  const settingsIdentity = getMongoIdentity(settingsUri);
  const appIdentity = getMongoIdentity(appUri);
  const addressIdentity = getMongoIdentity(addressUri);
  const sourceIdentity = getMongoIdentity(sourceUri);
  if (!settingsIdentity || !appIdentity || !addressIdentity || !sourceIdentity) {
    throw new Error('Migration MongoDB URIs must be valid and include database names');
  }
  if (new Set([settingsIdentity, appIdentity, addressIdentity]).size !== 3) {
    throw new Error('Settings, application, and location URIs must point to three distinct databases');
  }
  if (new Set([settingsIdentity, appIdentity, addressIdentity]).size !== 3) {
    throw new Error('Settings, application, and location URIs must point to three distinct databases');
  }

  const connections = [];
  try {
    const source = await connect(sourceUri, 'source', connections);
    const settings = await connect(settingsUri, 'Settings', connections);
    const app = await connect(appUri, 'application', connections);
    await copyModelCollections(source.db, settings.db, settingsModels, 'Settings');
    await copyModelCollections(source.db, app.db, appModels, 'Application');
  } finally {
    await Promise.all(connections.map((connection) => connection.close()));
  }
}

migrate().catch((error) => {
  console.error('MongoDB migration failed:', error);
  process.exitCode = 1;
});
