import mongoose from 'mongoose';
import { settingsConnection } from '../db/connections.js';

const printDocumentPresetSchema = new mongoose.Schema({
  presetId: { type: String, required: true, unique: true, trim: true },
  orderNum: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  normalizedTitle: { type: String, required: true, trim: true },
  documents: [{
    fileName: { type: String, required: true, trim: true },
    copies: { type: Number, required: true, min: 1, max: 50 },
  }],
}, { timestamps: true });

printDocumentPresetSchema.index({ brandId: 1, normalizedTitle: 1 }, { unique: true });
printDocumentPresetSchema.index({ brandId: 1, createdAt: -1, _id: -1 });
printDocumentPresetSchema.index({ brandId: 1, orderNum: 1, createdAt: 1, _id: 1 });

export default settingsConnection.model('PrintDocumentPreset', printDocumentPresetSchema);
