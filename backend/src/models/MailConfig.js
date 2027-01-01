import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const mailConfigSchema = new mongoose.Schema({
  configId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  type: { type: String, required: true, enum: ['Mail', 'iCloud', 'Apple ID', 'Apple Business'], index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  account: { type: String, required: true, trim: true, maxlength: 200 },
  oldPasswordEncrypted: { type: String, default: '' },
  newPasswordEncrypted: { type: String, default: '' },
  twoFactorEncrypted: { type: String, default: '' },
  pinEncrypted: { type: String, default: '' },
  phoneNumbers: { type: [String], default: [] },
  phoneNumberLimit: { type: Number, default: 1, min: 0, max: 50 },
  description: { type: String, default: '', trim: true, maxlength: 1000 },
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  createBy: { type: String, required: true, trim: true },
}, { timestamps: true, minimize: false });

mailConfigSchema.index({ brandId: 1, subBrandId: 1, type: 1, createdAt: -1, _id: -1 });
mailConfigSchema.index({ brandId: 1, subBrandId: 1, type: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('MailConfig', mailConfigSchema);
