import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import TeamMember from '../models/TeamMember.js';
import TeamDayOff from '../models/TeamDayOff.js';
import TeamOrganization from '../models/TeamOrganization.js';
import { appConnection, dailyEntryConnection } from '../db/connections.js';
import { nextSequenceValue } from '../utils/sequence.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
} from '../utils/listPagination.js';

const router = Router();

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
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

function buildTeamMemberValues(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Team Member details must be an object');
  }
  if (!mongoose.isValidObjectId(body.brandId)) throw requestError('Select a valid Brand');
  return {
    brandId: body.brandId,
    name: readText(body.name, 'Name', 120, true),
    position: readText(body.position, 'Position', 120, true),
    phoneNumber: readText(body.phoneNumber, 'Phone Number', 50, true),
    username: readText(body.username, 'Username', 100, true),
    description: readText(body.description, 'Description', 1000),
  };
}

function formatMemberId(value) {
  return `TM-${String(value).padStart(8, '0')}`;
}

router.get('/', async (req, res, next) => {
  try {
    const filter = { brandId: req.brandId };
    const searchFilter = buildListSearch(req.query.search, [
      'memberId',
      'name',
      'position',
      'phoneNumber',
      'username',
      'description',
    ]);
    if (searchFilter) {
      const searchText = typeof req.query.search === 'string'
        ? req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        : '';
      const matchingBrand = searchText
        ? await Brand.exists({ _id: req.brandId, name: new RegExp(searchText, 'i') })
        : null;
      filter.$and = [{
        $or: [
          ...searchFilter.$or,
          ...(matchingBrand ? [{ brandId: req.brandId }] : []),
        ],
      }];
    }
    const result = await executeListQuery(TeamMember.find(filter)
      .populate({ path: 'brandId', model: Brand, select: 'brandId code name' })
      .sort({ createdAt: -1, _id: -1 }), TeamMember, filter, parseListPagination(req.query));
    return res.json(formatListResponse('members', result));
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildTeamMemberValues(req.body);
    if (String(values.brandId) !== req.brandId) throw requestError('Team Members can only be created in your Brand');
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const memberId = formatMemberId(await nextSequenceValue('teamMemberId', 0, appConnection));
    const member = await TeamMember.create({ ...values, memberId });
    await member.populate({ path: 'brandId', model: Brand, select: 'brandId code name' });
    return res.status(201).json({ member });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Team Member ID');
    const values = buildTeamMemberValues(req.body);
    if (String(values.brandId) !== req.brandId) throw requestError('Team Members can only be assigned to your Brand');
    if (!await Brand.exists({ _id: values.brandId })) throw requestError('Selected Brand was not found');
    const member = await TeamMember.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    ).populate({ path: 'brandId', model: Brand, select: 'brandId code name' });
    if (!member) return res.status(404).json({ message: 'Team Member was not found' });
    return res.json({ member });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Team Member ID');
    if (!await TeamMember.exists({ _id: req.params.id, brandId: req.brandId })) {
      return res.status(404).json({ message: 'Team Member was not found' });
    }
    if (await TeamDayOff.exists({ teamMemberId: req.params.id })) {
      return res.status(409).json({ message: "Delete this Team Member's Day Off records before deleting the member" });
    }
    if (dailyEntryConnection.readyState !== 1) {
      const error = new Error('Configure MONGODB_URI_DAILY_ENTRY to use Organizational Chart');
      error.status = 503;
      throw error;
    }
    if (await TeamOrganization.exists({ teamMemberId: req.params.id, brandId: req.brandId })) {
      return res.status(409).json({ message: 'Delete this Team Member from the Organizational Chart before deleting the member' });
    }
    const member = await TeamMember.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!member) return res.status(404).json({ message: 'Team Member was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
