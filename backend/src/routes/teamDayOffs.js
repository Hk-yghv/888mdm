import { Router } from 'express';
import mongoose from 'mongoose';
import TeamDayOff from '../models/TeamDayOff.js';
import TeamMember from '../models/TeamMember.js';
import { appConnection } from '../db/connections.js';
import { nextSequenceValue } from '../utils/sequence.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
  readListSearch,
} from '../utils/listPagination.js';

const router = Router();

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function getTodayDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const dateParts = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

function isDayOffLocked(fromDate) {
  return fromDate <= getTodayDate();
}

function readText(value, label, maxLength) {
  if (typeof value !== 'string') throw requestError(`${label} must be text`);
  const text = value.trim();
  if (!text) throw requestError(`${label} is required`);
  if (text.length > maxLength) throw requestError(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

function isValidDate(value) {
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

function addDays(dateValue, days) {
  const date = new Date(`${dateValue}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days - 1);
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() > 9999) {
    throw requestError('Day Off date range is invalid');
  }
  return date.toISOString().slice(0, 10);
}

function buildDayOffValues(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Day Off details must be an object');
  }
  if (!mongoose.isValidObjectId(body.teamMemberId)) throw requestError('Select a valid Team Member');
  const days = Number(body.days);
  if (!Number.isSafeInteger(days) || days < 1) throw requestError('Day Off count must be a positive whole number');
  const fromDate = readText(body.fromDate, 'Date', 10);
  if (!isValidDate(fromDate)) throw requestError('Date must be a valid YYYY-MM-DD date');
  return {
    teamMemberId: body.teamMemberId,
    days,
    fromDate,
    toDate: addDays(fromDate, days),
    reason: readText(body.reason, 'Reason', 1000),
  };
}

function formatDayOffId(value) {
  return `DO-${String(value).padStart(8, '0')}`;
}

async function findMember(memberId, brandId) {
  const member = await TeamMember.findOne({ _id: memberId, brandId }).select('name');
  if (!member) throw requestError('Selected Team Member was not found');
  return member;
}

router.get('/', async (req, res, next) => {
  try {
    const members = await TeamMember.find({ brandId: req.brandId }).select('_id').lean();
    const filter = { teamMemberId: { $in: members.map(({ _id }) => _id) } };
    const search = readListSearch(req.query.search);
    const searchFilter = buildListSearch(search, [
      'dayOffId',
      'memberName',
      'fromDate',
      'toDate',
      'reason',
    ], ['createdAt', 'days']);
    if (searchFilter) {
      const searchText = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchingMembers = await TeamMember.find({
        brandId: req.brandId,
        name: new RegExp(searchText, 'i'),
      }).select('_id').lean();
      filter.$or = [
        ...searchFilter.$or,
        { teamMemberId: { $in: matchingMembers.map(({ _id }) => _id) } },
      ];
    }
    const result = await executeListQuery(TeamDayOff.find(filter)
      .populate('teamMemberId', 'memberId name brandId')
      .sort({ createdAt: -1, _id: -1 }), TeamDayOff, filter, parseListPagination(req.query));
    return res.json(formatListResponse('dayOffs', result));
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildDayOffValues(req.body);
    const member = await findMember(values.teamMemberId, req.brandId);
    const dayOffId = formatDayOffId(await nextSequenceValue('teamDayOffId', 0, appConnection));
    const dayOff = await TeamDayOff.create({ ...values, memberName: member.name, dayOffId });
    await dayOff.populate('teamMemberId', 'memberId name brandId');
    return res.status(201).json({ dayOff });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Day Off ID');
    const members = await TeamMember.find({ brandId: req.brandId }).select('_id').lean();
    const memberIds = members.map(({ _id }) => _id);
    const current = await TeamDayOff.findOne({ _id: req.params.id, teamMemberId: { $in: memberIds } }).select('fromDate');
    if (!current) return res.status(404).json({ message: 'Day Off record was not found' });
    if (isDayOffLocked(current.fromDate)) {
      return res.status(409).json({ message: 'This Day Off cannot be changed after it starts' });
    }
    const values = buildDayOffValues(req.body);
    const member = await findMember(values.teamMemberId, req.brandId);
    const dayOff = await TeamDayOff.findOneAndUpdate(
      { _id: req.params.id, teamMemberId: { $in: memberIds } },
      { $set: { ...values, memberName: member.name } },
      { new: true, runValidators: true },
    ).populate('teamMemberId', 'memberId name brandId');
    if (!dayOff) return res.status(404).json({ message: 'Day Off record was not found' });
    return res.json({ dayOff });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Day Off ID');
    const members = await TeamMember.find({ brandId: req.brandId }).select('_id').lean();
    const current = await TeamDayOff.findOne({
      _id: req.params.id,
      teamMemberId: { $in: members.map(({ _id }) => _id) },
    }).select('fromDate');
    if (!current) return res.status(404).json({ message: 'Day Off record was not found' });
    if (isDayOffLocked(current.fromDate)) {
      return res.status(409).json({ message: 'This Day Off cannot be deleted after it starts' });
    }
    const dayOff = await TeamDayOff.findOneAndDelete({
      _id: req.params.id,
      teamMemberId: { $in: members.map(({ _id }) => _id) },
    });
    if (!dayOff) return res.status(404).json({ message: 'Day Off record was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
