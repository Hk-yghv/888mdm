import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import Role from '../models/Role.js';
import Account from '../models/Account.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  parseListPagination,
} from '../utils/listPagination.js';
import { validatePermissions } from '../utils/permissions.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function buildRole(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidRequest('Role details must be an object');
  }
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';
  const userLimit = typeof body.userLimit === 'number'
    ? body.userLimit
    : typeof body.userLimit === 'string' && body.userLimit.trim()
      ? Number(body.userLimit)
      : NaN;

  if (!mongoose.isValidObjectId(body.brandId)) throw invalidRequest('Select a valid Brand');
  if (!/^[A-Z0-9_-]{1,50}$/.test(code)) throw invalidRequest('Code must contain 1-50 letters, numbers, hyphens, or underscores');
  if (!name || name.length > 120) throw invalidRequest('Role name is required and must be 120 characters or fewer');
  if (!Number.isSafeInteger(userLimit) || userLimit < 0) throw invalidRequest('User limit must be a non-negative whole number');
  if (description.length > 1000) throw invalidRequest('Description must be 1000 characters or fewer');

  return {
    brandId: body.brandId,
    code,
    name,
    userLimit,
    description,
    ...(body.orderNum === undefined ? {} : { orderNum: readSettingsOrderNumber(body.orderNum) }),
  };
}

function handleDuplicateRole(error, res) {
  if (error?.code !== 11000) return false;
  res.status(409).json({ message: 'A Role with this code or ID already exists' });
  return true;
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/role/list');
    const roleFilter = showAllBrands ? {} : { brandId: req.brandId };
    const searchFilter = buildListSearch(req.query.search, [
      'roleId',
      'code',
      'name',
      'description',
    ], ['userLimit', 'orderNum']);
    if (searchFilter) {
      const searchText = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const matchingBrands = await Brand.find(buildListSearch(searchText, ['name', 'brandId', 'code']))
        .select('_id').lean();
      roleFilter.$and = [{ $or: [
        ...searchFilter.$or,
        { brandId: { $in: matchingBrands.map(({ _id }) => _id) } },
      ] }];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(Role.find(roleFilter)
      .populate('brandId', 'brandId code name')
      .sort(getSettingsOrderSort(req.query.order)), Role, roleFilter, pagination);
    const roles = result.items;
    if (req.query.includeAccountCounts !== 'true') return res.json(formatListResponse('roles', result));

    const accountCounts = showAllBrands
      ? await Account.aggregate([
        { $match: {
          roleId: pagination ? { $in: roles.map(({ _id }) => _id) } : { $ne: null },
        } },
        { $group: { _id: '$roleId', count: { $sum: 1 } } },
      ])
      : mongoose.isValidObjectId(req.brandId)
      ? await Account.aggregate([
        { $match: {
          brandId: new mongoose.Types.ObjectId(req.brandId),
          roleId: pagination
            ? { $in: roles.map(({ _id }) => _id) }
            : { $ne: null },
        } },
        { $group: { _id: '$roleId', count: { $sum: 1 } } },
      ])
      : [];
    const countsByRole = new Map(accountCounts.map(({ _id, count }) => [String(_id), count]));
    return res.json(formatListResponse('roles', {
      ...result,
      items: roles.map((role) => ({
        ...role,
        accountCount: countsByRole.get(String(role._id)) || 0,
      })),
    }));
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Role ID' });
    const role = await Role.findOne({ _id: req.params.id, brandId: req.brandId })
      .populate('brandId', 'brandId code name')
      .lean();
    if (!role) return res.status(404).json({ message: 'Role was not found' });
    return res.json({ role });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildRole(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Roles can only be created in your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) {
      return res.status(400).json({ message: 'Selected Brand was not found' });
    }
    const roleId = `RL-${String(await nextSequenceValue('roleId')).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(Role, `role:${values.brandId}`, { brandId: values.brandId });
    const role = await Role.create({ ...values, roleId, orderNum });
    await role.populate('brandId', 'brandId code name');
    return res.status(201).json({ role });
  } catch (error) {
    if (handleDuplicateRole(error, res)) return undefined;
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Role ID' });
    const values = buildRole(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Roles can only be assigned to your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) {
      return res.status(400).json({ message: 'Selected Brand was not found' });
    }
    const role = await Role.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    ).populate('brandId', 'brandId code name');
    if (!role) return res.status(404).json({ message: 'Role was not found' });
    return res.json({ role });
  } catch (error) {
    if (handleDuplicateRole(error, res)) return undefined;
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Role ID' });
    if (!await Role.exists({ _id: req.params.id, brandId: req.brandId })) {
      return res.status(404).json({ message: 'Role was not found' });
    }
    if (await Account.exists({ roleId: req.params.id, brandId: req.brandId })) {
      return res.status(409).json({ message: 'Reassign Accounts using this Role before deleting it' });
    }
    const role = await Role.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!role) return res.status(404).json({ message: 'Role was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id/permissions', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Role ID' });
    const defaultPermissions = validatePermissions(req.body?.defaultPermissions);
    const role = await Role.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: { defaultPermissions } },
      { new: true, runValidators: true },
    ).populate('brandId', 'brandId code name');
    if (!role) return res.status(404).json({ message: 'Role was not found' });
    return res.json({ role });
  } catch (error) {
    return next(error);
  }
});

export default router;
