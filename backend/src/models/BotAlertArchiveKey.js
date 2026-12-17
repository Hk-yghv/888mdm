import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const botAlertArchiveKeySchema = new mongoose.Schema({
  keyHash: { type: String, required: true, unique: true },
  alertType: { type: String, required: true, enum: ['LMS', 'INS', 'DFF', 'WF'] },
  runDate: { type: String, required: true },
  archivedAt: { type: Date, required: true },
});

botAlertArchiveKeySchema.index({ alertType: 1, runDate: 1 });

export default appConnection.model('BotAlertArchiveKey', botAlertArchiveKeySchema);
