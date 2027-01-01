import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const subBrandSchema = new mongoose.Schema({
  subBrandId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  code: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  phoneNumber: { type: String, default: '', trim: true },
  telegramNumber: { type: String, default: '', trim: true },
  telegramUsername: { type: String, default: '', trim: true },
  email: { type: String, default: '', trim: true, lowercase: true },
  address: { type: String, default: '', trim: true },
  description: { type: String, default: '', trim: true },
  contractPrefix: { type: String, required: true, trim: true },
  contractDigits: { type: Number, required: true, min: 1, max: 15 },
  orReceiptPrefix: { type: String, required: true, trim: true },
  orReceiptDigits: { type: Number, required: true, min: 1, max: 15 },
  dvReceiptPrefix: { type: String, required: true, trim: true },
  dvReceiptDigits: { type: Number, required: true, min: 1, max: 15 },
}, { timestamps: true });

subBrandSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
subBrandSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('SubBrand', subBrandSchema);
