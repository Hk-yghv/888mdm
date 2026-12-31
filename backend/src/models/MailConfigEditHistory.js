import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const mailConfigEditHistorySchema = new mongoose.Schema({
  mailConfigId: { type: mongoose.Schema.Types.ObjectId, required: true },
  configId: { type: String, required: true, trim: true },
  type: { type: String, required: true, enum: ['Mail', 'iCloud', 'Apple ID', 'Apple Business'] },
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true },
  changedBy: { type: String, required: true, trim: true },
  changes: [{
    field: { type: String, required: true, trim: true },
    before: { type: mongoose.Schema.Types.Mixed },
    after: { type: mongoose.Schema.Types.Mixed },
  }],
}, { timestamps: { createdAt: 'changedAt', updatedAt: false }, minimize: false });

mailConfigEditHistorySchema.index({ mailConfigId: 1, brandId: 1, subBrandId: 1, changedAt: -1, _id: -1 });

export default settingsConnection.model('MailConfigEditHistory', mailConfigEditHistorySchema);
