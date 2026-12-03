import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const calculateScheduleSchema = new mongoose.Schema({
  contractNumber: { type: String, trim: true, default: '' },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, ref: 'SubBrand', required: true, index: true },
  customerName: { type: String, required: true, trim: true },
  assetName: { type: String, required: true, trim: true },
  startDate: { type: String, required: true },
  principal: { type: Number, required: true, min: 0 },
  ratePercent: { type: Number, required: true, min: 0 },
  months: { type: Number, required: true, min: 1 },
  monthlyInterest: { type: Number, required: true, min: 0 },
  totalInterest: { type: Number, required: true, min: 0 },
  totalRepayment: { type: Number, required: true, min: 0 },
  schedule: { type: [mongoose.Schema.Types.Mixed], default: [] },
  notes: { type: String, default: '' },
  createdBy: { type: String, default: 'Staff', trim: true },
}, { timestamps: true, minimize: false });

calculateScheduleSchema.index({ brandId: 1, subBrandId: 1, updatedAt: -1, _id: -1 });

export default appConnection.model('CalculateSchedule', calculateScheduleSchema);
