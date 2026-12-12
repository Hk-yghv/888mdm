import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const customerPortalCredentialSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true },
  customerId: { type: String, required: true, trim: true, maxlength: 100 },
  subBrandIds: { type: [mongoose.Schema.Types.ObjectId], required: true, default: [] },
  tokenHash: { type: String, required: true, unique: true, select: false },
  tokenEncrypted: { type: String, required: true, select: false },
  sessionVersion: { type: Number, required: true, default: 1 },
  createdBy: { type: String, required: true, trim: true, maxlength: 120 },
  revokedAt: { type: Date, default: null },
}, { timestamps: true, minimize: false });

customerPortalCredentialSchema.index({ brandId: 1, customerId: 1 }, { unique: true });

export default appConnection.model('CustomerPortalCredential', customerPortalCredentialSchema);
