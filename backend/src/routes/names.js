import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import NameSetting from '../models/NameSetting.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  getMaxListOrderNumber,
  parseListPagination,
} from '../utils/listPagination.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function requiredText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw invalidRequest(`${label} is required`);
  if (text.length > maxLength) throw invalidRequest(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

function optionalText(value, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > maxLength) throw invalidRequest(`Text must be ${maxLength} characters or fewer`);
  return text;
}

export function normalizeNameBrandIds(value) {
  const ids = value == null || value === '' ? [] : Array.isArray(value) ? value : [value];
  if (!ids.length || ids.some((id) => typeof id !== 'string' || !mongoose.isValidObjectId(id))) {
    throw invalidRequest('Select at least one valid Brand');
  }
  return [...new Set(ids.map((id) => id.toLowerCase()))];
}

export function canAssignNameBrands(req, brandIds) {
  return Boolean(req.isSuperAdmin)
    || (brandIds.length === 1 && String(brandIds[0]) === String(req.brandId));
}

export function getNameBrandFilter(brandId) {
  return { $or: [{ brandId }, { brandIds: brandId }] };
}

export function getNameAccessFilter(req, nameId) {
  return req.isSuperAdmin
    ? { _id: nameId }
    : { _id: nameId, ...getNameBrandFilter(req.brandId) };
}

export function getAssignedBrandIds(setting) {
  const values = [setting.brandId, ...(Array.isArray(setting.brandIds) ? setting.brandIds : [])];
  return [...new Set(values.filter(Boolean).map((value) => String(value?._id || value)))];
}

async function ensureBrandsExist(brandIds) {
  const brands = await Brand.find({ _id: { $in: brandIds } }).select('_id').lean();
  if (brands.length !== brandIds.length) throw invalidRequest('One or more selected Brands were not found');
}

function buildNameSetting(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalidRequest('Name details must be an object');
  const brandIds = normalizeNameBrandIds(body.brandIds ?? body.brandId);
  const name = requiredText(body.name, 'Name', 120);
  const secureName = optionalText(body.secureName, 120);
  const position = optionalText(body.position, 120);
  const description = optionalText(body.description, 1000);
  const displayMode = body.displayMode === 'secure' ? 'secure' : 'normal';
  return {
    brandId: brandIds[0],
    brandIds,
    name,
    secureName,
    position,
    description,
    displayMode,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
}

function withDisplayName(setting) {
  const value = setting.toObject ? setting.toObject() : { ...setting };
  const assignedBrands = [value.brandId, ...(Array.isArray(value.brandIds) ? value.brandIds : [])];
  const seenBrandIds = new Set();
  value.brandIds = assignedBrands.filter((brand) => {
    if (!brand) return false;
    const brandId = String(brand?._id || brand);
    if (seenBrandIds.has(brandId)) return false;
    seenBrandIds.add(brandId);
    return true;
  });
  value.displayName = value.displayMode === 'secure' && value.secureName ? value.secureName : value.name;
  return value;
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/name/list');
    const filter = showAllBrands ? {} : getNameBrandFilter(req.brandId);
    const searchFilter = buildListSearch(req.query.search, [
      'nameId',
      'name',
      'secureName',
      'position',
      'description',
    ]);
    if (searchFilter) {
      const searchText = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchingBrands = await Brand.find(buildListSearch(searchText, ['name', 'brandId', 'code']))
        .select('_id').lean();
      filter.$and = [{ $or: [
        ...searchFilter.$or,
        { brandId: { $in: matchingBrands.map(({ _id }) => _id) } },
        { brandIds: { $in: matchingBrands.map(({ _id }) => _id) } },
      ] }];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(NameSetting.find(filter)
      .populate('brandId', 'brandId code name')
      .populate('brandIds', 'brandId code name')
      .sort(getSettingsOrderSort(req.query.order)), NameSetting, filter, pagination);
    const response = { ...result, items: result.items.map(withDisplayName) };
    if (pagination) {
      response.maxOrderNum = await getMaxListOrderNumber(NameSetting);
    }
    return res.json(formatListResponse('names', response));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const setting = await NameSetting.findOne(getNameAccessFilter(req, req.params.id))
      .populate('brandId', 'brandId code name')
      .populate('brandIds', 'brandId code name')
      .lean();
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    return res.json({ name: withDisplayName(setting) });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildNameSetting(req.body);
    if (!canAssignNameBrands(req, values.brandIds)) {
      return res.status(403).json({ message: 'Only the SuperAdmin can assign a Name to multiple Brands' });
    }
    await ensureBrandsExist(values.brandIds);
    const nameId = `NM-${String(await nextSequenceValue('nameId')).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(NameSetting, 'name');
    const setting = await NameSetting.create({ ...values, nameId, orderNum });
    await setting.populate('brandId', 'brandId code name');
    await setting.populate('brandIds', 'brandId code name');
    return res.status(201).json({ name: withDisplayName(setting) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'A Name with this ID already exists' });
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const accessFilter = getNameAccessFilter(req, req.params.id);
    const existing = await NameSetting.findOne(accessFilter).lean();
    if (!existing) return res.status(404).json({ message: 'Name was not found' });
    const values = buildNameSetting(req.body);
    if (!canAssignNameBrands(req, values.brandIds)) {
      return res.status(403).json({ message: 'Only the SuperAdmin can assign a Name to multiple Brands' });
    }
    if (!req.isSuperAdmin) {
      const currentBrandIds = getAssignedBrandIds(existing).sort();
      if (currentBrandIds.join(',') !== [...values.brandIds].sort().join(',')) {
        return res.status(403).json({ message: "Only the SuperAdmin can change a Name's Brand assignments" });
      }
    }
    await ensureBrandsExist(values.brandIds);
    const setting = await NameSetting.findOneAndUpdate(
      accessFilter,
      { $set: values },
      { new: true, runValidators: true },
    )
      .populate('brandId', 'brandId code name')
      .populate('brandIds', 'brandId code name');
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    return res.json({ name: withDisplayName(setting) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const setting = await NameSetting.findOne(getNameAccessFilter(req, req.params.id));
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    if (!req.isSuperAdmin && getAssignedBrandIds(setting).length > 1) {
      return res.status(403).json({ message: 'Only the SuperAdmin can delete a Name assigned to multiple Brands' });
    }
    await setting.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
