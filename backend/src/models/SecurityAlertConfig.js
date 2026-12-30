import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const securityAlertConfigSchema = new mongoose.Schema({
  _id: { type: String, default: 'security-alert-config' },
  enabled: { type: Boolean, default: false },
  tokenEncrypted: { type: String, default: '', select: false },
  chatIds: { type: [String], default: [] },
  lastAlertAt: { type: Date, default: null },
  lastAlertStatus: { type: String, enum: ['sent', 'failed', 'not_configured', ''], default: '' },
  lastAlertError: { type: String, default: '', maxlength: 500 },
  lastTestAt: { type: Date, default: null },
  lastTestStatus: { type: String, enum: ['sent', 'failed', ''], default: '' },
  lastTestError: { type: String, default: '', maxlength: 500 },
  updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
}, { timestamps: true, minimize: false });

export default settingsConnection.model('SecurityAlertConfig', securityAlertConfigSchema);
