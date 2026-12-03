import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const telegramBotSchema = new mongoose.Schema({
  telegramBotId: { type: String, required: true, unique: true, trim: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  name: { type: String, required: true, trim: true },
  username: { type: String, required: true, trim: true },
  tokenEncrypted: { type: String, required: true, select: false },
  description: { type: String, default: '', trim: true },
}, { timestamps: true });

export default settingsConnection.model('TelegramBot', telegramBotSchema);
