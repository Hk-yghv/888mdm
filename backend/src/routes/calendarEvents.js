import { Router } from 'express';
import mongoose from 'mongoose';
import CalendarEvent from '../models/CalendarEvent.js';

const router = Router();
const CALENDAR_ROUTE = '/installment/calendar/calendar_list';
const MAX_DATE_RANGE_DAYS = 366;

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function isValidCalendarDate(value) {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, yearText, monthText, dayText] = match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function requirePermission(req, action) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  if (permissions[CALENDAR_ROUTE]?.[action] !== true) {
    throw requestError(`${action[0].toUpperCase()}${action.slice(1)} permission is required for the calendar`, 403);
  }
}

function requireBrand(req) {
  if (!mongoose.isValidObjectId(req.brandId)) throw requestError('A valid Brand is required', 409);
}

function readText(value, label, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) throw requestError(`${label} is required`);
    return '';
  }
  if (typeof value !== 'string') throw requestError(`${label} must be text`);
  const text = value.trim();
  if (required && !text) throw requestError(`${label} is required`);
  if (text.length > maxLength) throw requestError(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

export function normalizeCalendarEvent(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Calendar event details must be an object');
  }
  if (!isValidCalendarDate(body.date)) throw requestError('Date must be a valid YYYY-MM-DD date');
  const type = body.type || 'note';
  const visibility = body.visibility || 'public';
  if (!['note', 'event', 'holiday'].includes(type)) throw requestError('Select a valid calendar entry type');
  if (!['public', 'private'].includes(visibility)) throw requestError('Select a valid visibility');
  return {
    date: body.date,
    title: readText(body.title, 'Title', 120, true),
    note: readText(body.note, 'Additional information', 2000),
    type,
    visibility,
    brand: readText(body.brand, 'Brand', 80),
  };
}

export function readDateRange(query) {
  const { startDate, endDate } = query;
  if (!isValidCalendarDate(startDate) || !isValidCalendarDate(endDate)) {
    throw requestError('startDate and endDate must be valid YYYY-MM-DD dates');
  }
  const start = Date.parse(`${startDate}T00:00:00.000Z`);
  const end = Date.parse(`${endDate}T00:00:00.000Z`);
  if (end < start) throw requestError('endDate must be on or after startDate');
  if ((end - start) / 86400000 > MAX_DATE_RANGE_DAYS) {
    throw requestError(`Date range must not exceed ${MAX_DATE_RANGE_DAYS} days`);
  }
  return { startDate, endDate };
}

function getEventFilter(req, eventId) {
  requireBrand(req);
  if (!mongoose.isValidObjectId(eventId)) throw requestError('Invalid calendar event ID');
  const filter = { _id: eventId, brandId: req.brandId };
  if (!req.isSuperAdmin) filter.createdBy = req.account._id;
  return filter;
}

router.get('/', async (req, res, next) => {
  try {
    requirePermission(req, 'read');
    requireBrand(req);
    const { startDate, endDate } = readDateRange(req.query);
    const visibilityFilter = req.isSuperAdmin
      ? {}
      : { $or: [{ visibility: 'public' }, { visibility: 'private', createdBy: req.account._id }] };
    const data = await CalendarEvent.find({
      brandId: req.brandId,
      date: { $gte: startDate, $lte: endDate },
      ...visibilityFilter,
    }).sort({ date: 1, createdAt: 1, _id: 1 }).lean();
    return res.json({ data });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requirePermission(req, 'create');
    requireBrand(req);
    const data = await CalendarEvent.create({
      ...normalizeCalendarEvent(req.body),
      brandId: req.brandId,
      createdBy: req.account._id,
    });
    return res.status(201).json({ data });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    const data = await CalendarEvent.findOneAndUpdate(
      getEventFilter(req, req.params.id),
      { $set: normalizeCalendarEvent(req.body) },
      { new: true, runValidators: true },
    ).lean();
    if (!data) return res.status(404).json({ message: 'Calendar entry was not found' });
    return res.json({ data });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'delete');
    const data = await CalendarEvent.findOneAndDelete(getEventFilter(req, req.params.id)).lean();
    if (!data) return res.status(404).json({ message: 'Calendar entry was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
