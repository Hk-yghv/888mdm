import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const telegramBotSchema = new mongoose.Schema({
  telegramBotId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, trim: true },
  tokenEncrypted: { type: String, required: true, select: false },
  description: { type: String, default: '', trim: true },
}, { timestamps: true });

telegramBotSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('TelegramBot', telegramBotSchema);
