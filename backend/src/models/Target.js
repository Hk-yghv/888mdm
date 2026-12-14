import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const targetSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  metric: { type: String, enum: ['money', 'device', 'customer'], required: true },
  goal: { type: Number, required: true, min: 0.01 },
  period: { type: String, enum: ['day', 'month', 'year'], required: true },
  startDate: { type: String, required: true },
  expiredDate: { type: String, default: '' },
  createdBy: { type: String, required: true, trim: true, maxlength: 120 },
  endedBy: { type: String, default: '', trim: true, maxlength: 120 },
}, { timestamps: true, minimize: false });

targetSchema.index({ brandId: 1, startDate: -1, createdAt: -1 });

export default appConnection.model('Target', targetSchema);
