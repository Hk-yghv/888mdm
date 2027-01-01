import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const roleSchema = new mongoose.Schema({
  roleId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  code: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  userLimit: {
    type: Number,
    required: true,
    min: 0,
    validate: { validator: Number.isSafeInteger, message: 'User limit must be a whole number' },
  },
  description: { type: String, default: '', trim: true },
  defaultPermissions: { type: mongoose.Schema.Types.Mixed, default: {} },
}, { timestamps: true });

roleSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
roleSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('Role', roleSchema);
