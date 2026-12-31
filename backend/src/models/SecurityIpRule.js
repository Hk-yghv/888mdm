import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const securityIpRuleSchema = new mongoose.Schema({
  ip: { type: String, required: true, unique: true, trim: true },
  mode: { type: String, required: true, enum: ['block', 'count'], index: true },
  isActive: { type: Boolean, default: true, index: true },
  countThreshold: { type: Number, default: 5, min: 1, max: 50 },
  windowSeconds: { type: Number, default: 60, min: 1, max: 3600 },
  failureCount: { type: Number, default: 0, min: 0 },
  windowStartedAt: { type: Date, default: null },
  alertedWindowStartedAt: { type: Date, default: null },
  lockoutLevel: { type: Number, default: 0, min: 0 },
  blockedUntil: { type: Date, default: null },
  reason: { type: String, default: '', trim: true, maxlength: 500 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', default: null },
  expiresAt: { type: Date, default: null },
}, { timestamps: true, minimize: false });

securityIpRuleSchema.index({ mode: 1, isActive: 1, updatedAt: -1 });
securityIpRuleSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default settingsConnection.model('SecurityIpRule', securityIpRuleSchema);
