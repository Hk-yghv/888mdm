import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const teamMemberSchema = new mongoose.Schema({
  memberId: { type: String, required: true, unique: true, trim: true },
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  name: { type: String, required: true, trim: true },
  position: { type: String, required: true, trim: true },
  phoneNumber: { type: String, required: true, trim: true },
  username: { type: String, required: true, trim: true },
  description: { type: String, default: '', trim: true },
}, { timestamps: true });

teamMemberSchema.index({ brandId: 1, createdAt: -1, _id: -1 });

export default appConnection.model('TeamMember', teamMemberSchema);
