import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const accountingTransactionSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  date: { type: String, required: true },
  time: { type: String, required: true },
  receiptNumber: { type: String, required: true, trim: true },
  type: { type: String, enum: ['income', 'expense'], required: true },
  currency: { type: String, enum: ['USD', 'KHR'], default: 'USD' },
  fromAccount: { type: String, default: '', trim: true, maxlength: 160 },
  toAccount: { type: String, default: '', trim: true, maxlength: 160 },
  customer: { type: String, default: '', trim: true, maxlength: 160 },
  amount: { type: Number, required: true, min: 0.01 },
  account: { type: String, default: '', trim: true, maxlength: 160 },
  description: { type: String, default: '', trim: true, maxlength: 500 },
  reference: { type: String, default: '', trim: true, maxlength: 160 },
  submittedBy: { type: String, required: true, trim: true, maxlength: 120 },
}, {
  timestamps: true,
  minimize: false,
});

accountingTransactionSchema.index({ brandId: 1, subBrandId: 1, date: -1, time: -1, createdAt: -1 });
accountingTransactionSchema.index(
  { brandId: 1, subBrandId: 1, receiptNumber: 1 },
  { unique: true },
);

export default dailyEntryConnection.model(
  'AccountingTransaction',
  accountingTransactionSchema,
  'accounting_transactions',
);
