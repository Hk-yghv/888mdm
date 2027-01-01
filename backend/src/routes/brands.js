import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import ProductSetting from '../models/ProductSetting.js';
import LostModeSetting from '../models/LostModeSetting.js';
import TeamMember from '../models/TeamMember.js';
import SubBrand from '../models/SubBrand.js';
import TelegramBot from '../models/TelegramBot.js';
import Account from '../models/Account.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import { canManageBrand } from '../utils/brandAccess.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
} from '../utils/listPagination.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function buildBrand(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidRequest('Brand details must be an object');
  }
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const dailyPenaltyAmount = body.dailyPenaltyAmount === undefined
    ? 1
    : typeof body.dailyPenaltyAmount === 'number'
      ? body.dailyPenaltyAmount
      : typeof body.dailyPenaltyAmount === 'string' && body.dailyPenaltyAmount.trim()
        ? Number(body.dailyPenaltyAmount)
        : NaN;
  if (!/^[A-Z0-9_-]{1,50}$/.test(code)) throw invalidRequest('Code must contain 1-50 letters, numbers, hyphens, or underscores');
  if (!name || name.length > 120) throw invalidRequest('Brand name is required and must be 120 characters or fewer');
  if (description.length > 1000) throw invalidRequest('Description must be 1000 characters or fewer');
  if (!Number.isFinite(dailyPenaltyAmount) || dailyPenaltyAmount < 0) {
    throw invalidRequest('Daily penalty amount must be a non-negative number');
  }
  return {
    code,
    name,
    description,
    dailyPenaltyAmount: Math.round((dailyPenaltyAmount + Number.EPSILON) * 100) / 100,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
}

function handleDuplicateCode(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'A Brand with this code or ID already exists' });
  return true;
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/brand_subbrand/list', 'brands');
    const filter = showAllBrands || req.isSuperAdmin ? {} : { _id: req.brandId };
    const searchFilter = buildListSearch(
      req.query.search,
      ['brandId', 'code', 'name', 'description'],
      ['dailyPenaltyAmount', 'orderNum'],
    );
    if (searchFilter) filter.$and = [searchFilter];
    const result = await executeListQuery(
      Brand.find(filter).sort(getSettingsOrderSort(req.query.order)),
      Brand,
      filter,
      parseListPagination(req.query),
    );
    const brands = result.items;
    if (!brands.length) return res.json(formatListResponse('brands', result));

    const [accountCounts, subBrandCounts] = await Promise.all([
      req.query.includeAccountCounts === 'true'
        ? Account.aggregate([
          { $match: { brandId: { $in: brands.map(({ _id }) => _id) } } },
          { $group: { _id: '$brandId', count: { $sum: 1 } } },
        ])
        : [],
      req.query.includeSubBrandCounts === 'true'
        ? SubBrand.aggregate([
          { $match: { brandId: { $in: brands.map(({ _id }) => _id) } } },
          { $group: { _id: '$brandId', count: { $sum: 1 } } },
        ])
        : [],
    ]);
    const countsByBrand = new Map(accountCounts.map(({ _id, count }) => [String(_id), count]));
    const subBrandCountsByBrand = new Map(subBrandCounts.map(({ _id, count }) => [String(_id), count]));
    const response = {
      ...result,
      items: brands.map((brand) => ({
        ...brand,
        ...(req.query.includeAccountCounts === 'true' && { accountCount: countsByBrand.get(String(brand._id)) || 0 }),
        ...(req.query.includeSubBrandCounts === 'true' && { subBrandCount: subBrandCountsByBrand.get(String(brand._id)) || 0 }),
      })),
    };
    return res.json(formatListResponse('brands', response));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Brand ID' });
    if (!canManageBrand(req, req.params.id)) return res.status(404).json({ message: 'Brand was not found' });
    const brand = await Brand.findById(req.params.id).lean();
    if (!brand) return res.status(404).json({ message: 'Brand was not found' });
    return res.json({ brand });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (!req.isSuperAdmin) return res.status(403).json({ message: 'Only the protected Administrator can create Brands' });
    const brandId = `BR-${String(await nextSequenceValue('brandId')).padStart(8, '0')}`;
    const values = buildBrand(req.body);
    const orderNum = await nextSettingsOrderNumber(Brand, 'brand');
    const brand = await Brand.create({ ...values, brandId, orderNum });
    return res.status(201).json({ brand });
  } catch (error) {
    if (handleDuplicateCode(error, res)) return undefined;
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Brand ID' });
    if (!canManageBrand(req, req.params.id)) return res.status(404).json({ message: 'Brand was not found' });
    const brand = await Brand.findByIdAndUpdate(
      req.params.id,
      { $set: buildBrand(req.body) },
      { new: true, runValidators: true },
    );
    if (!brand) return res.status(404).json({ message: 'Brand was not found' });
    return res.json({ brand });
  } catch (error) {
    if (handleDuplicateCode(error, res)) return undefined;
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Brand ID' });
    if (!canManageBrand(req, req.params.id)) return res.status(404).json({ message: 'Brand was not found' });
    const hasSubBrands = await SubBrand.exists({ brandId: req.params.id });
    if (hasSubBrands) return res.status(409).json({ message: "Delete this Brand's Subbrands before deleting the Brand" });
    const hasProductSettings = await ProductSetting.exists({
      settingType: { $in: ['Term', 'Interest & Principal'] },
      brandId: req.params.id,
    });
    if (hasProductSettings) return res.status(409).json({ message: "Delete this Brand's Product/Device settings before deleting the Brand" });
    const hasLostModeSettings = await LostModeSetting.exists({ brandId: req.params.id });
    if (hasLostModeSettings) return res.status(409).json({ message: "Delete this Brand's Lost Mode settings before deleting the Brand" });
    const hasTeamMembers = await TeamMember.exists({ brandId: req.params.id });
    if (hasTeamMembers) return res.status(409).json({ message: "Delete this Brand's Team Members before deleting the Brand" });
    const hasTelegramBots = await TelegramBot.exists({ brandId: req.params.id });
    if (hasTelegramBots) return res.status(409).json({ message: "Delete this Brand's Telegram Bots before deleting the Brand" });
    if (await Account.exists({ brandId: req.params.id })) {
      return res.status(409).json({ message: 'Reassign or delete Accounts using this Brand before deleting it' });
    }
    const brand = await Brand.findByIdAndDelete(req.params.id);
    if (!brand) return res.status(404).json({ message: 'Brand was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
