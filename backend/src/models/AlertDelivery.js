import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const alertDeliverySchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  alertType: { type: String, required: true, enum: ['LMS', 'INS', 'DFF', 'WF'] },
  codeSettingId: { type: mongoose.Schema.Types.ObjectId, ref: 'LostModeSetting', required: true },
  botSettingId: { type: mongoose.Schema.Types.ObjectId, ref: 'LostModeBotSetting', required: true },
  recordId: { type: String, required: true },
  runDate: { type: String, required: true },
  text: { type: String, default: '' },
  replyMarkup: { type: mongoose.Schema.Types.Mixed },
  scheduledAt: { type: Date, index: true },
  status: { type: String, enum: ['pending', 'sending', 'sent', 'failed'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  lastError: { type: String, default: '' },
  sentAt: { type: Date },
}, { timestamps: true });

alertDeliverySchema.index({ alertType: 1, botSettingId: 1, status: 1, scheduledAt: 1, updatedAt: 1 });

export default appConnection.model('AlertDelivery', alertDeliverySchema);
