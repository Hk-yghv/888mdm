import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const otherIncomeItemSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  amount: { type: Number, required: true, min: 0.01 },
}, { _id: false });

const accountingBusinessEntrySchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  type: { type: String, enum: ['expense', 'income'], required: true },
  itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'AccountingItem', required: true },
  fromDate: { type: String, required: true },
  toDate: { type: String, required: true },
  currency: { type: String, enum: ['USD', 'KHR'], default: 'USD' },
  amount: { type: Number, required: true, min: 0.01 },
  principal: { type: Number, default: 0, min: 0 },
  interest: { type: Number, default: 0, min: 0 },
  latePenalty: { type: Number, default: 0, min: 0 },
  nonCompliancePenalty: { type: Number, default: 0, min: 0 },
  systemFee: { type: Number, default: 0, min: 0 },
  otherItems: { type: [otherIncomeItemSchema], default: [] },
  createdBy: { type: String, required: true, trim: true, maxlength: 120 },
}, { timestamps: true });

accountingBusinessEntrySchema.index({ brandId: 1, subBrandId: 1, type: 1, toDate: -1, fromDate: -1, createdAt: -1 });
accountingBusinessEntrySchema.index({ brandId: 1, itemId: 1, type: 1 });

export default dailyEntryConnection.model(
  'AccountingBusinessEntry',
  accountingBusinessEntrySchema,
  'accounting_business_entries',
);
