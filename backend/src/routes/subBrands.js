import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import Contract from '../models/Contract.js';
import CalculateSchedule from '../models/CalculateSchedule.js';
import SubBrand from '../models/SubBrand.js';
import Account from '../models/Account.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
  readListSearch,
} from '../utils/listPagination.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function parsePrefix(value, field, allowDots = false) {
  const prefix = typeof value === 'string' ? value.trim().replace(/-+$/, '') : '';
  const pattern = allowDots
    ? /^[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*$/
    : /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/;
  if (!pattern.test(prefix)) {
    throw invalidRequest(`${field} must be a valid prefix such as ${allowDots ? 'B06.SUC.OR' : 'LC-B07'}`);
  }
  return prefix;
}

function parseDigits(value, field) {
  const digits = Number(value);
  if (!Number.isInteger(digits) || digits < 1 || digits > 15) {
    throw invalidRequest(`${field} must be a whole number between 1 and 15`);
  }
  return digits;
}

function parseOptionalText(value, field, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') throw invalidRequest(`${field} must be text`);
  const text = value.trim();
  if (text.length > maxLength) throw invalidRequest(`${field} must be ${maxLength} characters or fewer`);
  return text;
}

function buildSubBrand(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidRequest('Subbrand details must be an object');
  }
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!/^[A-Z0-9_-]{1,50}$/.test(code)) throw invalidRequest('Code must contain 1-50 letters, numbers, hyphens, or underscores');
  if (!name || name.length > 120) throw invalidRequest('Subbrand name is required and must be 120 characters or fewer');
  if (!mongoose.isValidObjectId(body.brandId)) throw invalidRequest('Select a valid Brand');
  return {
    code,
    name,
    brandId: body.brandId,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
    phoneNumber: parseOptionalText(body.phoneNumber, 'Phone number', 30),
    telegramNumber: parseOptionalText(body.telegramNumber, 'Telegram number', 30),
    telegramUsername: parseOptionalText(body.telegramUsername, 'Telegram username', 100),
    email: parseOptionalText(body.email, 'Email', 254).toLowerCase(),
    address: parseOptionalText(body.address, 'Address', 500),
    description: parseOptionalText(body.description, 'Description', 1000),
    contractPrefix: parsePrefix(body.contractPrefix, 'Contract prefix'),
    contractDigits: parseDigits(body.contractDigits, 'Contract digit count'),
    orReceiptPrefix: parsePrefix(body.orReceiptPrefix, 'OR.Receipt prefix', true),
    orReceiptDigits: parseDigits(body.orReceiptDigits, 'OR.Receipt digit count'),
    dvReceiptPrefix: parsePrefix(body.dvReceiptPrefix, 'DV.Receipt prefix', true),
    dvReceiptDigits: parseDigits(body.dvReceiptDigits, 'DV.Receipt digit count'),
  };
}

function handleDuplicateCode(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'A Subbrand with this code or ID already exists' });
  return true;
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/brand_subbrand/list', 'subbrands');
    if (req.query.brandId) {
      if (!mongoose.isValidObjectId(req.query.brandId)) return res.status(400).json({ message: 'Invalid Brand ID' });
      if (String(req.query.brandId) !== req.brandId) return res.status(403).json({ message: 'This Account cannot access another Brand' });
    }
    const filter = showAllBrands ? {} : { brandId: req.brandId };
    if (!showAllBrands && !req.isSuperAdmin && req.query.includeUnassigned !== 'true') {
      filter._id = req.subBrandId || { $in: [] };
    }
    const search = readListSearch(req.query.search);
    const searchFilter = buildListSearch(search, [
      'subBrandId',
      'code',
      'name',
      'contractPrefix',
      'orReceiptPrefix',
      'dvReceiptPrefix',
      'phoneNumber',
      'telegramNumber',
      'telegramUsername',
      'email',
      'address',
      'description',
    ], ['orderNum', 'contractDigits', 'orReceiptDigits', 'dvReceiptDigits']);
    if (search) {
      const expression = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const matchingBrands = await Brand.find({ name: expression }).select('_id').lean();
      const relatedBrandFilter = { 'brandId': { $in: matchingBrands.map(({ _id }) => _id) } };
      filter.$and = [...(filter.$and || []), { $or: [searchFilter, relatedBrandFilter] }];
    } else if (searchFilter) {
      filter.$and = [searchFilter];
    }
    const result = await executeListQuery(SubBrand.find(filter)
      .populate('brandId', 'brandId code name dailyPenaltyAmount')
      .sort(getSettingsOrderSort(req.query.order)), SubBrand, filter, parseListPagination(req.query));
    const subBrands = result.items;
    if (req.query.includeAccountCounts !== 'true' || !subBrands.length) {
      return res.json(formatListResponse('subBrands', result));
    }

    const accountCounts = await Account.aggregate([
      {
        $project: {
          assignedSubBrandIds: {
            $setUnion: [
              { $ifNull: ['$subBrandIds', []] },
              { $cond: [{ $ifNull: ['$subBrandId', false] }, ['$subBrandId'], []] },
            ],
          },
        },
      },
      { $unwind: '$assignedSubBrandIds' },
      { $match: { assignedSubBrandIds: { $in: subBrands.map(({ _id }) => _id) } } },
      { $group: { _id: '$assignedSubBrandIds', count: { $sum: 1 } } },
    ]);
    const countsBySubBrand = new Map(accountCounts.map(({ _id, count }) => [String(_id), count]));
    return res.json(formatListResponse('subBrands', {
      ...result,
      items: subBrands.map((subBrand) => ({
        ...subBrand,
        accountCount: countsBySubBrand.get(String(subBrand._id)) || 0,
      })),
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Subbrand ID' });
    const subBrand = await SubBrand.findOne({ _id: req.params.id, brandId: req.brandId })
      .populate('brandId', 'brandId code name dailyPenaltyAmount')
      .lean();
    if (!subBrand) return res.status(404).json({ message: 'Subbrand was not found' });
    return res.json({ subBrand });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildSubBrand(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Subbrands can only be created in your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) return res.status(400).json({ message: 'Selected Brand was not found' });
    const subBrandId = `SB-${String(await nextSequenceValue('subBrandId')).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(SubBrand, `subBrand:${values.brandId}`, { brandId: values.brandId });
    const subBrand = await SubBrand.create({ ...values, subBrandId, orderNum });
    return res.status(201).json({ subBrand });
  } catch (error) {
    if (handleDuplicateCode(error, res)) return undefined;
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Subbrand ID' });
    const values = buildSubBrand(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Subbrands can only be assigned to your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) return res.status(400).json({ message: 'Selected Brand was not found' });
    const subBrand = await SubBrand.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    ).populate('brandId', 'brandId code name dailyPenaltyAmount');
    if (!subBrand) return res.status(404).json({ message: 'Subbrand was not found' });
    return res.json({ subBrand });
  } catch (error) {
    if (handleDuplicateCode(error, res)) return undefined;
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Subbrand ID' });
    const subBrand = await SubBrand.findOne({ _id: req.params.id, brandId: req.brandId }).lean();
    if (!subBrand) return res.status(404).json({ message: 'Subbrand was not found' });
    if (await Account.exists({
      $or: [
        { subBrandId: req.params.id },
        { subBrandIds: req.params.id },
      ],
    })) {
      return res.status(409).json({ message: 'Reassign or delete Accounts using this Subbrand before deleting it' });
    }
    const namePattern = new RegExp(`^${subBrand.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const subBrandIdValues = [req.params.id, new mongoose.Types.ObjectId(req.params.id)];
    const brandIdValues = [String(subBrand.brandId), subBrand.brandId];
    const isUsed = await Contract.collection.findOne({
      $or: [
        { 'data.subBrandId': { $in: subBrandIdValues } },
        { 'data.subBrand': namePattern, 'data.brandId': { $in: brandIdValues } },
      ],
    });
    if (isUsed) return res.status(409).json({ message: 'This Subbrand is already used by a contract and cannot be deleted' });
    const hasCalculateSchedules = await CalculateSchedule.exists({ subBrandId: req.params.id });
    if (hasCalculateSchedules) return res.status(409).json({ message: 'This Subbrand is used by saved calculate schedules and cannot be deleted' });
    await SubBrand.deleteOne({ _id: req.params.id });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
