import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const accountingItemSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  nameEn: { type: String, required: true, trim: true, maxlength: 120 },
  nameKh: { type: String, required: true, trim: true, maxlength: 120 },
  createdBy: { type: String, required: true, trim: true, maxlength: 120 },
}, { timestamps: true });

accountingItemSchema.index({ brandId: 1, nameEn: 1, _id: 1 });

export default dailyEntryConnection.model('AccountingItem', accountingItemSchema, 'accounting_items');
