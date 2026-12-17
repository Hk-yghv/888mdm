import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const customerPortalTelegramLinkSchema = new mongoose.Schema({
  telegramUserId: { type: String, required: true, unique: true, index: true },
  customerId: { type: String, required: true, trim: true, maxlength: 100 },
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true },
  subBrandIds: { type: [mongoose.Schema.Types.ObjectId], required: true, default: [] },
  phone: { type: String, required: true, trim: true, maxlength: 40 },
  sessionVersion: { type: Number, required: true, default: 1 },
  active: { type: Boolean, required: true, default: true },
}, { timestamps: true, minimize: false });

export default appConnection.model('CustomerPortalTelegramLink', customerPortalTelegramLinkSchema);
