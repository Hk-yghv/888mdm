import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const securityEventSchema = new mongoose.Schema({
  type: {
    type: String,
    required: true,
    enum: [
      'login_success',
      'login_failure',
      'login_blocked',
      'ip_rule_added',
      'ip_rule_released',
      'login_count_alert',
      'api_scan',
      'telegram_test',
    ],
  },
  ip: { type: String, default: '', trim: true, index: true },
  username: { type: String, default: '', trim: true, maxlength: 64 },
  accountId: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
  ruleMode: { type: String, enum: ['block', 'count', ''], default: '' },
  method: { type: String, default: '', maxlength: 10 },
  apiPaths: { type: [String], default: [] },
  count: { type: Number, default: null },
  threshold: { type: Number, default: null },
  description: { type: String, default: '', maxlength: 1000 },
  alertStatus: { type: String, enum: ['pending', 'sent', 'failed', 'not_configured', ''], default: '' },
  alertError: { type: String, default: '', maxlength: 500 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
}, { timestamps: true, minimize: false });

securityEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });
securityEventSchema.index({ ip: 1, createdAt: -1 });
securityEventSchema.index({ type: 1, createdAt: -1 });

export default settingsConnection.model('SecurityEvent', securityEventSchema);
