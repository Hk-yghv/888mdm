import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const customerPortalTelegramChallengeSchema = new mongoose.Schema({
  telegramUserId: { type: String, required: true, index: true },
  customerId: { type: String, required: true, trim: true, maxlength: 100 },
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true },
  subBrandIds: { type: [mongoose.Schema.Types.ObjectId], required: true, default: [] },
  credentialId: { type: mongoose.Schema.Types.ObjectId, default: null },
  phoneNumbers: { type: [String], required: true, default: [] },
  status: { type: String, enum: ['awaiting_confirmation', 'pending_contact', 'completed'], required: true },
  expiresAt: { type: Date, required: true },
}, { timestamps: true, minimize: false });

customerPortalTelegramChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default appConnection.model('CustomerPortalTelegramChallenge', customerPortalTelegramChallengeSchema);
