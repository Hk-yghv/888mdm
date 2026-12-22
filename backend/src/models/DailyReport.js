import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const dailyReportSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  type: { type: String, enum: ['stock', 'redeem', 'lostUnlost'], required: true },
  date: { type: String, required: true },
  renewalCustomerCount: { type: Number, min: 0, default: 0 },
  renewalAmount: { type: Number, min: 0, default: 0 },
  newCustomerCount: { type: Number, min: 0, default: 0 },
  newAmount: { type: Number, min: 0, default: 0 },
  payoffCustomerCount: { type: Number, min: 0, default: 0 },
  payoffPrincipalAmount: { type: Number, min: 0, default: 0 },
  principalPaymentCustomerCount: { type: Number, min: 0, default: 0 },
  principalPaymentAmount: { type: Number, min: 0, default: 0 },
  lostCustomerCount: { type: Number, min: 0, default: 0 },
  lostAmount: { type: Number, min: 0, default: 0 },
  unlostCustomerCount: { type: Number, min: 0, default: 0 },
  unlostAmount: { type: Number, min: 0, default: 0 },
}, {
  timestamps: true,
  minimize: false,
});

dailyReportSchema.index({ brandId: 1, type: 1, date: -1 });

export default dailyEntryConnection.model('DailyReport', dailyReportSchema, 'daily_reports');
