import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const nameSettingSchema = new mongoose.Schema({
  nameId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  brandIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Brand' }],
  name: { type: String, required: true, trim: true },
  secureName: { type: String, default: '', trim: true },
  position: { type: String, default: '', trim: true },
  description: { type: String, default: '', trim: true },
  displayMode: { type: String, enum: ['normal', 'secure'], default: 'normal' },
}, { timestamps: true });

nameSettingSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
nameSettingSchema.index({ brandIds: 1, createdAt: -1, _id: -1 });
nameSettingSchema.index({ createdAt: -1, _id: -1 });
nameSettingSchema.index({ orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('NameSetting', nameSettingSchema);
