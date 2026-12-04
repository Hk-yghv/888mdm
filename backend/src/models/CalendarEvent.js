import mongoose from 'mongoose';
import { appConnection } from '../db/connections.js';

const calendarEventSchema = new mongoose.Schema({
  brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand', required: true, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Account', required: true, index: true },
  date: { type: String, required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  note: { type: String, default: '', trim: true, maxlength: 2000 },
  type: { type: String, enum: ['note', 'event', 'holiday'], required: true, default: 'note' },
  visibility: { type: String, enum: ['public', 'private'], required: true, default: 'public' },
  brand: { type: String, default: '', trim: true, maxlength: 80 },
}, { timestamps: true });

calendarEventSchema.index({ brandId: 1, date: 1, visibility: 1, createdAt: 1 });

export default appConnection.model('CalendarEvent', calendarEventSchema);
