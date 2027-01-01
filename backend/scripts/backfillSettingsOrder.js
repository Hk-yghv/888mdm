import 'dotenv/config';
import { settingsConnection } from '../src/db/connections.js';
import { getMongoConnectionOptions } from '../src/db/mongoOptions.js';
import { configureMongoDns } from '../src/db/mongoDns.js';
import Account from '../src/models/Account.js';
import Brand from '../src/models/Brand.js';
import LostModeBotSetting from '../src/models/LostModeBotSetting.js';
import LostModeSetting from '../src/models/LostModeSetting.js';
import MailConfig from '../src/models/MailConfig.js';
import NameSetting from '../src/models/NameSetting.js';
import PrintDocumentPreset from '../src/models/PrintDocumentPreset.js';
import ProductSetting from '../src/models/ProductSetting.js';
import Role from '../src/models/Role.js';
import SubBrand from '../src/models/SubBrand.js';
import TelegramBot from '../src/models/TelegramBot.js';
import { getMongoIdentity } from '../src/db/mongoUri.js';

function groupId(value) {
  return value?.toHexString?.() || String(value ?? '');
}

const definitions = [
  { model: Brand, getGroup: () => 'brand' },
  { model: NameSetting, getGroup: () => 'name' },
  { model: ProductSetting, getGroup: (item) => `product:${item.settingType}` },
  { model: SubBrand, getGroup: (item) => `subBrand:${groupId(item.brandId)}` },
  { model: Role, getGroup: (item) => `role:${groupId(item.brandId)}` },
  { model: Account, getGroup: (item) => `account:${groupId(item.brandId)}` },
  { model: LostModeSetting, getGroup: (item) => `lostMode:${groupId(item.brandId)}` },
  { model: TelegramBot, getGroup: (item) => `telegramBot:${groupId(item.brandId)}` },
  { model: LostModeBotSetting, getGroup: (item) => `lostModeBot:${groupId(item.brandId)}` },
  {
    model: MailConfig,
    getGroup: (item) => `mailConfig:${groupId(item.brandId)}:${groupId(item.subBrandId)}:${item.type}`,
  },
  { model: PrintDocumentPreset, getGroup: (item) => `printPreset:${groupId(item.brandId)}` },
];

function validOrderNum(value) {
  return Number.isSafeInteger(value) && value > 0;
}

async function backfillModel(model, getGroup) {
  const documents = await model.find({})
    .select('_id orderNum createdAt settingType brandId subBrandId type')
    .sort({ createdAt: 1, _id: 1 })
    .lean();
  const groups = new Map();
  for (const document of documents) {
    const key = getGroup(document);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(document);
  }

  let updatedCount = 0;
  const sequences = settingsConnection.collection('sequences');
  for (const [key, group] of groups) {
    let highest = group.reduce((value, document) => (
      validOrderNum(document.orderNum) ? Math.max(value, document.orderNum) : value
    ), 0);
    const updates = [];
    for (const document of group) {
      if (validOrderNum(document.orderNum)) continue;
      highest += 1;
      updates.push({
        updateOne: {
          filter: { _id: document._id },
          update: { $set: { orderNum: highest } },
        },
      });
    }
    if (updates.length) {
      await model.bulkWrite(updates, { ordered: true });
      updatedCount += updates.length;
    }
    await sequences.updateOne(
      { _id: `settingsOrder:${key}` },
      { $max: { value: highest } },
      { upsert: true },
    );
  }
  console.log(`${model.collection.collectionName}: ${updatedCount} records assigned an Order num`);
}

async function main() {
  configureMongoDns();
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri || !getMongoIdentity(mongoUri)) {
    throw new Error('MONGODB_URI must identify the Settings database before backfilling Order num values');
  }

  try {
    await settingsConnection.openUri(mongoUri, {
      ...getMongoConnectionOptions(),
      autoIndex: false,
    });
    for (const { model, getGroup } of definitions) {
      await backfillModel(model, getGroup);
    }
  } finally {
    await settingsConnection.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
