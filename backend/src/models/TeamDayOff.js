import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const teamDayOffSchema = new mongoose.Schema({
  dayOffId: { type: String, required: true, unique: true, trim: true },
  teamMemberId: { type: mongoose.Schema.Types.ObjectId, ref: 'TeamMember', required: true, index: true },
  memberName: { type: String, required: true, trim: true },
  days: { type: Number, required: true, min: 1 },
  fromDate: { type: String, required: true },
  toDate: { type: String, required: true },
  reason: { type: String, required: true, trim: true },
}, { timestamps: true });

teamDayOffSchema.index({ teamMemberId: 1, createdAt: -1, _id: -1 });

export default appConnection.model('TeamDayOff', teamDayOffSchema);
