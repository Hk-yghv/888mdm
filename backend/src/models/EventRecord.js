import mongoose from 'mongoose';
import { dailyEntryConnection } from '../db/connections.js';

const eventRecordSchema = new mongoose.Schema({
    brandId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
    date: { type: String, required: true },
    title: { type: String, required: true, trim: true, maxlength: 2000 },
    details: [{
        startTime: { type: String, required: true, trim: true },
        endTime: { type: String, default: '', trim: true },
        title: { type: String, required: true, trim: true, maxlength: 2000 },
        process: { type: String, required: true, trim: true, maxlength: 2000 },
        completion: { type: String, required: true, trim: true, maxlength: 2000 },
    }],
}, {
    timestamps: true,
    minimize: false,
});

eventRecordSchema.index({ brandId: 1, date: -1, createdAt: -1 });

export default dailyEntryConnection.model('EventRecord', eventRecordSchema, 'event_records');
