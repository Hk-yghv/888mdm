import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const lostModeBotSettingSchema = new mongoose.Schema({
  botSettingId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  lostModeSettingId: { type: mongoose.Schema.Types.ObjectId, ref: 'LostModeSetting', required: true, index: true },
  botId: { type: mongoose.Schema.Types.ObjectId, ref: 'TelegramBot', index: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  telegramId: { type: String, required: true, trim: true },
  topicId: { type: String, default: '', trim: true },
  sendTime: { type: String, required: true, default: '08:00', match: /^(?:Now|(?:[01]\d|2[0-3]):[0-5]\d)$/ },
  description: { type: String, default: '', trim: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });

lostModeBotSettingSchema.index({ lostModeSettingId: 1, telegramId: 1 }, { unique: true });
lostModeBotSettingSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
lostModeBotSettingSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });
lostModeBotSettingSchema.index({ isActive: 1, sendTime: 1 });

export default settingsConnection.model('LostModeBotSetting', lostModeBotSettingSchema);
