import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const customerContractContactSchema = new mongoose.Schema({
  name: { type: String, default: '', trim: true, maxlength: 160 },
  phoneNumber: { type: String, default: '', trim: true, maxlength: 40 },
  relationship: { type: String, default: '', trim: true, maxlength: 100 },
}, { _id: false });

const customerContractDocumentSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  subBrandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  contractType: { type: String, enum: ['purchase', 'rental', 'dual'], default: 'dual', required: true },
  customerNameKh: { type: String, required: true, trim: true, maxlength: 160 },
  dateOfBirth: { type: String, required: true },
  idNumber: { type: String, required: true, trim: true, maxlength: 80 },
  idIssueDate: { type: String, required: true },
  currentHouse: { type: String, default: '', trim: true, maxlength: 120 },
  currentStreet: { type: String, default: '', trim: true, maxlength: 120 },
  currentVillage: { type: String, required: true, trim: true, maxlength: 120 },
  currentCommune: { type: String, required: true, trim: true, maxlength: 120 },
  currentDistrict: { type: String, required: true, trim: true, maxlength: 120 },
  currentProvince: { type: String, required: true, trim: true, maxlength: 120 },
  contacts: { type: [customerContractContactSchema], default: [] },
  phoneBrand: { type: String, required: true, trim: true, maxlength: 100 },
  deviceModel: { type: String, required: true, trim: true, maxlength: 120 },
  color: { type: String, required: true, trim: true, maxlength: 80 },
  imeiSerial: { type: String, required: true, trim: true, maxlength: 120 },
  amount: { type: Number, required: true, min: 0.01, max: 999999999 },
  amountInWords: { type: String, default: '', trim: true, maxlength: 240 },
  signedDate: { type: String, required: true },
  rentalTerm: { type: String, default: '', trim: true, maxlength: 80 },
  dailyLatePenalty: { type: Number, default: 0, min: 0, max: 999999999 },
  defaultPeriod: { type: String, default: '', trim: true, maxlength: 80 },
  createdBy: { type: String, required: true, trim: true, maxlength: 120 },
}, { timestamps: true, minimize: false });

customerContractDocumentSchema.index({ brandId: 1, subBrandId: 1, createdAt: -1, _id: -1 });

export default appConnection.model('CustomerContractDocument', customerContractDocumentSchema);
