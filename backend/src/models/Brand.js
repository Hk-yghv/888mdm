import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const brandSchema = new mongoose.Schema({
  brandId: { type: String, required: true, unique: true, trim: true },
  code: { type: String, required: true, unique: true, trim: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
  dailyPenaltyAmount: { type: Number, min: 0, default: 1 },
}, { timestamps: true });

brandSchema.index({ createdAt: -1, _id: -1 });

export default settingsConnection.model('Brand', brandSchema);
