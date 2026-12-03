import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const accountHistorySchema = new mongoose.Schema({
  accountObjectId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  accountId: { type: String, required: true, trim: true },
  accountName: { type: String, required: true, trim: true },
  action: { type: String, required: true, trim: true },
  details: { type: String, default: '', trim: true },
}, { timestamps: true });

accountHistorySchema.index({ accountObjectId: 1, createdAt: -1, _id: -1 });

export default settingsConnection.model('AccountHistory', accountHistorySchema);
