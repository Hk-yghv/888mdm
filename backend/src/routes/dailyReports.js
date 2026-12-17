import { Router } from 'express';
import mongoose from 'mongoose';
import DailyReport from '../models/DailyReport.js';
import { dailyEntryConnection } from '../db/connections.js';
import {
  DAILY_REPORT_FIELDS,
  isValidDailyReportDate,
  parseDailyReportPayload,
} from '../utils/dailyReport.js';

const router = Router();

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireDailyReportDatabase() {
  if (dailyEntryConnection.readyState !== 1) {
    throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Daily Reports');
  }
}

function parseDateFilter(value, label) {
  if (value !== undefined && (typeof value !== 'string' || (value && !isValidDailyReportDate(value)))) {
    throw routeError(400, `A valid ${label} is required`);
  }
  return value || '';
}

function parseReportId(value) {
  if (!mongoose.isValidObjectId(value)) throw routeError(400, 'A valid Daily Report ID is required');
  return value;
}

router.get('/', async (req, res, next) => {
  try {
    requireDailyReportDatabase();
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    if (!DAILY_REPORT_FIELDS[type]) throw routeError(400, 'A valid Daily Report type is required');

    const fromDate = parseDateFilter(req.query.fromDate, 'from date');
    const toDate = parseDateFilter(req.query.toDate, 'to date');
    if (fromDate && toDate && fromDate > toDate) {
      throw routeError(400, 'The from date must be on or before the to date');
    }

    const dateFilter = {};
    if (fromDate) dateFilter.$gte = fromDate;
    if (toDate) dateFilter.$lte = toDate;
    const entries = await DailyReport.find({
      brandId: req.brandId,
      type,
      ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
    }).sort({ date: -1, createdAt: -1 }).limit(1000).lean().exec();
    return res.json({ entries });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requireDailyReportDatabase();
    const values = parseDailyReportPayload(req.body);
    const entry = await DailyReport.create({
      brandId: req.brandId,
      ...values,
    });
    return res.status(201).json({ entry });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requireDailyReportDatabase();
    const id = parseReportId(req.params.id);
    const values = parseDailyReportPayload(req.body);
    const filter = { _id: id, brandId: req.brandId };
    if (req.partnerStaffPage === '/data_management/report_daily') {
      filter.type = values.type;
    }
    const entry = await DailyReport.findOneAndUpdate(
      filter,
      { $set: values },
      { new: true, runValidators: true },
    ).lean().exec();
    if (!entry) throw routeError(404, 'Daily Report was not found for this Brand');
    return res.json({ entry });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requireDailyReportDatabase();
    const id = parseReportId(req.params.id);
    const filter = {
      _id: id,
      brandId: req.brandId,
    };
    if (req.partnerStaffPage === '/data_management/report_daily') {
      filter.type = req.query.type;
    }
    const entry = await DailyReport.findOneAndDelete(filter).lean().exec();
    if (!entry) throw routeError(404, 'Daily Report was not found for this Brand');
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
