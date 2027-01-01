import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const productSettingSchema = new mongoose.Schema({
  settingId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  settingType: {
    type: String,
    required: true,
    enum: [
      'Model',
      'Product Type',
      'Color',
      'Model Number',
      'Capacity',
      'ID Type',
      'Product',
      'Payment Method 1',
      'Payment Method 2',
      'Frequency',
      'Term',
      'Interest & Principal',
      'History Service',
      'History Service Status',
      'Contact',
    ],
    index: true,
  },
  name: { type: String, default: '', trim: true },
  status: { type: String, default: '', trim: true },
  code: { type: String, default: '', trim: true },
  description: { type: String, default: '', trim: true },
  imageData: { type: String, default: '' },
  thumbnailData: { type: String, default: '' },
  hasImage: { type: Boolean, default: false },
  showAccounts: { type: Boolean, default: true },
  modelId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  productTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  colorId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  modelNumberId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand' },
  paymentMethodId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  frequencyId: { type: mongoose.Schema.Types.ObjectId, ref: 'ProductSetting' },
  from: { type: Number, min: 1 },
  to: { type: Number, min: 1 },
  interestRate: { type: Number, min: 0 },
  interestDescription: { type: String, default: '', trim: true },
  principalInstallment: { type: Number, min: 0 },
  principalDescription: { type: String, default: '', trim: true },
}, { timestamps: true });

productSettingSchema.index({ settingType: 1, brandId: 1, createdAt: -1, _id: -1 });
productSettingSchema.index({ settingType: 1, createdAt: -1, _id: -1 });
productSettingSchema.index({ settingType: 1, brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });
productSettingSchema.index({ settingType: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('ProductSetting', productSettingSchema);
