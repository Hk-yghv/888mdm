import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';
import { getContractTenantFilter, getTenantContext } from '../middleware/tenantContext.js';

function isOutsideTenant(value, context) {
  const brandId = value?.brandId?._id || value?.brandId;
  const subBrandId = value?.subBrandId?._id || value?.subBrandId;
  return value !== undefined
    && (String(brandId || '') !== context.brandId || String(subBrandId || '') !== context.subBrandId);
}

const contractSchema = new mongoose.Schema({
  status: {
    type: String,
    enum: ['applicant', 'ceo_pending', 'ceo_approved', 'device_enroled', 'pending_schedule', 'activated', 'pending_redeem', 'pending_unenrole', 'rejected', 'redeemed', 'terminated', 'killed', 'failed_enrole', 'cancelled'],
    required: true,
    index: true,
  },
  data: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  pageEnteredAt: { type: mongoose.Schema.Types.Mixed, default: {} },
  createBy: { type: String, required: true, trim: true },
  executedBy: { type: String, trim: true },
  registrations: { type: String, trim: true },
  registrationDate: { type: mongoose.Schema.Types.Mixed },
  enroleBy: { type: String, trim: true },
  paymentMethod2: { type: String, trim: true },
  ceoStatus: { type: String, default: 'Pending Approve' },
  deviceStatus: { type: String, default: 'Unenrole' },
  accountingStatus: { type: String, default: 'Pending Disburse' },
  approval: { type: mongoose.Schema.Types.Mixed },
  enrollment: { type: mongoose.Schema.Types.Mixed },
  cancellation: { type: mongoose.Schema.Types.Mixed },
  disbursement: { type: mongoose.Schema.Types.Mixed },
  paymentSchedule: { type: mongoose.Schema.Types.Mixed },
  redemption: { type: mongoose.Schema.Types.Mixed },
  termination: { type: mongoose.Schema.Types.Mixed },
  killContract: { type: mongoose.Schema.Types.Mixed },
  lostModeHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  unlostModeHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  rejectedLostModeHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  pendingLostMode: { type: mongoose.Schema.Types.Mixed },
  contractSys: { type: String, trim: true, maxlength: 100 },
  mailConfig: { type: mongoose.Schema.Types.Mixed, default: null },
  mailConfigHistory: { type: [mongoose.Schema.Types.Mixed], default: [] },
  contractNumber: { type: String },
  comments: { type: [mongoose.Schema.Types.Mixed], default: [] },
}, { timestamps: true, minimize: false });

contractSchema.index({ 'data.brandId': 1, 'data.subBrandId': 1, status: 1, createdAt: -1, _id: -1 });
contractSchema.index({ 'data.brandId': 1, 'data.subBrandId': 1, updatedAt: 1, _id: 1 });
contractSchema.index({ 'data.brandId': 1, 'data.subBrandId': 1, status: 1, 'data.deviceModel': 1, createdAt: -1, _id: -1 });
contractSchema.index({ 'data.customerId': 1, status: 1, updatedAt: -1, _id: -1 });
contractSchema.index({ 'data.brandId': 1, 'data.subBrandId': 1, 'comments.createdAt': -1, _id: -1 });
contractSchema.index({ 'mailConfig.id': 1, deviceStatus: 1 });
contractSchema.index({ 'mailConfigHistory.configId': 1 });
[
  'contractNumber',
  'data.customerId',
  'data.nameEn',
  'data.nameKh',
  'data.idNumber',
  'data.serialNumber',
].forEach((field) => {
  contractSchema.index({ 'data.brandId': 1, 'data.subBrandId': 1, status: 1, [field]: 1 });
});

contractSchema.pre(/^find/, function applyTenantFilter(next) {
  const tenantFilter = getContractTenantFilter();
  if (Object.keys(tenantFilter).length) {
    this.setQuery({ $and: [this.getFilter(), tenantFilter] });
  }
  next();
});

contractSchema.pre('aggregate', function applyTenantAggregateFilter(next) {
  const tenantFilter = getContractTenantFilter();
  if (Object.keys(tenantFilter).length) {
    this.pipeline().unshift({ $match: tenantFilter });
  }
  next();
});

contractSchema.pre('validate', function validateTenantOwnership(next) {
  const context = getTenantContext();
  if (context?.brandId && context?.subBrandId && isOutsideTenant(this.data, context)) {
    const error = new Error('Contract data must belong to the selected Brand and Subbrand');
    error.status = 403;
    return next(error);
  }
  return next();
});

for (const operation of ['findOneAndUpdate', 'updateOne', 'updateMany']) {
  contractSchema.pre(operation, function validateTenantUpdate(next) {
    const context = getTenantContext();
    if (!context?.brandId || !context?.subBrandId) return next();
    const update = this.getUpdate() || {};
    const dataUpdate = update.data || update.$set?.data;
    const brandId = update['data.brandId'] ?? update.$set?.['data.brandId'];
    const subBrandId = update['data.subBrandId'] ?? update.$set?.['data.subBrandId'];
    const hasDataObjectUpdate = dataUpdate !== undefined;
    if ((hasDataObjectUpdate && isOutsideTenant(dataUpdate, context))
      || (brandId !== undefined && String(brandId) !== context.brandId)
      || (subBrandId !== undefined && String(subBrandId) !== context.subBrandId)) {
      const error = new Error('Contract data must belong to the selected Brand and Subbrand');
      error.status = 403;
      return next(error);
    }
    return next();
  });
}

export default appConnection.model('Contract', contractSchema);
