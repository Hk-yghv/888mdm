import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const teamOrganizationSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  teamMemberId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamMember', required: true },
  parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamOrganization', default: null },
  position: { type: String, required: true, trim: true },
  imageData: { type: String, default: '' },
}, { timestamps: true });

teamOrganizationSchema.index({ brandId: 1, createdAt: -1, _id: -1 });

export default dailyEntryConnection.model('TeamOrganization', teamOrganizationSchema, 'team_organizations');
