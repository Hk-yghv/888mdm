import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const accountSchema = new mongoose.Schema({
  accountId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  name: { type: String, required: true, trim: true },
  profileImage: { type: String, default: '' },
  username: { type: String, required: true, unique: true, trim: true, lowercase: true },
  usernameDisplay: { type: String, default: '', trim: true },
  passwordHash: { type: String, required: true, select: false },
  twoFactorEnabled: { type: Boolean, default: false },
  telegramBotId: { type: mongoose.Schema.Types.ObjectId, ref: 'TelegramBot', default: null },
  telegramChatId: { type: String, default: '', trim: true },
  telegramChatIds: { type: [String], default: undefined },
  roleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Role', default: null, index: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', default: null, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, ref: 'SubBrand', default: null },
  subBrandIds: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'SubBrand' }], default: undefined },
  isActive: { type: Boolean, default: false, index: true },
  isSuperAdmin: { type: Boolean, default: false, index: true },
  maxDeviceSessions: { type: Number, default: 1, min: 1, max: 20 },
  activeSessions: {
    type: [{
      sessionId: { type: String, required: true },
      authVersion: { type: Number, required: true },
      createdAt: { type: Date, required: true },
      lastSeenAt: { type: Date, default: null },
      expiresAt: { type: Date, required: true },
      deviceLabel: { type: String, default: 'Unknown device', trim: true },
      ipAddress: { type: String, default: '', trim: true },
      pendingCommand: { type: String, enum: ['', 'reload'], default: '' },
      commandIssuedAt: { type: Date, default: null },
    }],
    default: [],
    select: false,
  },
  permissions: { type: mongoose.Schema.Types.Mixed, default: {} },
  defaultPage: { type: String, default: '', trim: true },
  authVersion: { type: Number, default: 0, select: false },
  loginAttempts: { type: Number, default: 0, select: false },
  loginLockoutLevel: { type: Number, default: 0, select: false },
  loginLockedUntil: { type: Date, default: null, select: false },
  twoFactorChallengeHash: { type: String, default: '', select: false },
  twoFactorCodeHash: { type: String, default: '', select: false },
  twoFactorCodeEncrypted: { type: String, default: '', select: false },
  twoFactorExpiresAt: { type: Date, default: null, select: false },
  twoFactorAttempts: { type: Number, default: 0, select: false },
  twoFactorRememberDevice: { type: Boolean, default: false, select: false },
  trustedDevices: {
    type: [{
      tokenHash: { type: String, required: true },
      trustedAt: { type: Date, required: true },
      expiresAt: { type: Date, required: true },
    }],
    default: [],
    select: false,
  },
}, { timestamps: true, minimize: false });

accountSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
accountSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('Account', accountSchema);
