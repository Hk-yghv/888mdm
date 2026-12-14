import { Router } from 'express';
import mongoose from 'mongoose';
import EventRecord from '../models/EventRecord.js';
import { dailyEntryConnection } from '../db/connections.js';
import {
    isValidEventRecordDate,
    parseEventDetailPayload,
    parseEventRecordPayload,
} from '../utils/eventRecord.js';

const router = Router();

function routeError(status, message) {
    const error = new Error(message);
    error.status = status;
    return error;
}

function requireEventRecordDatabase() {
    if (dailyEntryConnection.readyState !== 1) {
        throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Event Management');
    }
}

function parseDateFilter(value, label) {
    if (value !== undefined && (typeof value !== 'string' || (value && !isValidEventRecordDate(value)))) {
        throw routeError(400, `A valid ${label} is required`);
    }
    return value || '';
}

function parseRecordId(value) {
    if (!mongoose.isValidObjectId(value)) throw routeError(400, 'A valid Event Record ID is required');
    return value;
}

router.get('/', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const date = parseDateFilter(req.query.date, 'date');
        const fromDate = parseDateFilter(req.query.fromDate, 'from date');
        const toDate = parseDateFilter(req.query.toDate, 'to date');
        if (fromDate && toDate && fromDate > toDate) {
            throw routeError(400, 'The from date must be on or before the to date');
        }

        const dateFilter = {};
        if (date) dateFilter.$eq = date;
        if (fromDate) dateFilter.$gte = fromDate;
        if (toDate) dateFilter.$lte = toDate;
        const records = await EventRecord.find({
            brandId: req.brandId,
            ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
        }).sort({ date: -1, createdAt: -1 }).limit(1000).lean().exec();
        return res.json({ records });
    } catch (error) {
        return next(error);
    }
});

router.get('/:id', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const record = await EventRecord.findOne({
            _id: id,
            brandId: req.brandId,
        }).lean().exec();
        if (!record) throw routeError(404, 'Event Record was not found for this Brand');
        return res.json({ record });
    } catch (error) {
        return next(error);
    }
});

router.post('/', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const values = parseEventRecordPayload(req.body);
        const record = await EventRecord.create({ brandId: req.brandId, ...values });
        return res.status(201).json({ record });
    } catch (error) {
        return next(error);
    }
});

router.post('/:id/details', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const values = parseEventDetailPayload(req.body);
        const record = await EventRecord.findOneAndUpdate(
            { _id: id, brandId: req.brandId },
            { $push: { details: values } },
            { new: true, runValidators: true },
        ).lean().exec();
        if (!record) throw routeError(404, 'Event Record was not found for this Brand');
        return res.status(201).json({ record, detail: record.details.at(-1) });
    } catch (error) {
        return next(error);
    }
});

router.put('/:id/details/:detailId', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const detailId = parseRecordId(req.params.detailId);
        const values = parseEventDetailPayload(req.body);
        const record = await EventRecord.findOneAndUpdate(
            {
                _id: id,
                brandId: req.brandId,
                'details._id': detailId,
            },
            {
                $set: {
                    'details.$': { _id: detailId, ...values },
                },
            },
            { new: true, runValidators: true },
        ).lean().exec();
        if (!record) throw routeError(404, 'Event Detail was not found for this Brand');
        const detail = record.details.find((item) => String(item._id) === String(detailId));
        return res.json({ record, detail });
    } catch (error) {
        return next(error);
    }
});

router.delete('/:id/details/:detailId', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const detailId = parseRecordId(req.params.detailId);
        const record = await EventRecord.findOneAndUpdate(
            { _id: id, brandId: req.brandId },
            { $pull: { details: { _id: detailId } } },
            { new: true },
        ).lean().exec();
        if (!record) throw routeError(404, 'Event Record was not found for this Brand');
        return res.json({ record, deleted: true });
    } catch (error) {
        return next(error);
    }
});

router.put('/:id', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const values = parseEventRecordPayload(req.body);
        const record = await EventRecord.findOneAndUpdate(
            { _id: id, brandId: req.brandId },
            { $set: values },
            { new: true, runValidators: true },
        ).lean().exec();
        if (!record) throw routeError(404, 'Event Record was not found for this Brand');
        return res.json({ record });
    } catch (error) {
        return next(error);
    }
});

router.delete('/:id', async (req, res, next) => {
    try {
        requireEventRecordDatabase();
        const id = parseRecordId(req.params.id);
        const record = await EventRecord.findOneAndDelete({
            _id: id,
            brandId: req.brandId,
        }).lean().exec();
        if (!record) throw routeError(404, 'Event Record was not found for this Brand');
        return res.json({ deleted: true });
    } catch (error) {
        return next(error);
    }
});

export default router;
