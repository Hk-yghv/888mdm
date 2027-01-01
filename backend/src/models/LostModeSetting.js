import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const lostModeSettingSchema = new mongoose.Schema({
  lostModeId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  code: { type: String, required: true, trim: true, uppercase: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  description: { type: String, required: true, trim: true },
  phoneNumber: { type: String, default: '', trim: true },
  daysBeforeDue: { type: Number, default: 3, min: 0, max: 365 },
  daysAfterDue: { type: Number, default: 7, min: 0, max: 365 },
  daysBeforeDayOff: { type: Number, default: 1, min: 0, max: 365 },
  sendOnDayOffStart: { type: Boolean, default: true },
}, { timestamps: true });

lostModeSettingSchema.index({ code: 1, brandId: 1 }, { unique: true });
lostModeSettingSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('LostModeSetting', lostModeSettingSchema);
