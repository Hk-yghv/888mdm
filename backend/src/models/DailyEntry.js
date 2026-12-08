import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const dailyEntrySchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  type: {
    type: String,
    enum: ['payment', 'payoff', 'renewal', 'non_compliance'],
    required: true,
  },
  date: { type: String, required: true },
  source: {
    contractId: { type: String, required: true },
    installment: { type: Number },
    paymentId: { type: String },
    orReceipt: { type: String },
  },
  snapshot: { type: mongoose.Schema.Types.Mixed, required: true },
  newContractAmount: { type: Number },
  submittedBy: { type: String, required: true, trim: true },
}, {
  timestamps: true,
  minimize: false,
});

dailyEntrySchema.index({ brandId: 1, subBrandId: 1, type: 1, date: -1, createdAt: -1 });

export default dailyEntryConnection.model('DailyEntry', dailyEntrySchema, 'daily_entries');
