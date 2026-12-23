import { Router } from 'express';
import mongoose from 'mongoose';
import AccountingBusinessEntry from '../models/AccountingBusinessEntry.js';
import AccountingItem from '../models/AccountingItem.js';
import Brand from '../models/Brand.js';
import { dailyEntryConnection } from '../db/connections.js';
import { attachAccountingItemTotals, normalizeAccountingItem } from '../utils/accountingItem.js';

const router = Router();
const ITEMS_ROUTE = '/accounting/items';

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requirePermission(req, action) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  const permission = permissions[ITEMS_ROUTE];
  if (permission?.read !== true || (action && permission[action] !== true)) {
    throw routeError(403, `${action || 'Read'} permission is required for Accounting Items`);
  }
}

function requireAccountingDatabase() {
  if (dailyEntryConnection.readyState !== 1) {
    throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Accounting Items');
  }
}

function requireBrand(req) {
  if (!mongoose.isValidObjectId(req.brandId)) throw routeError(409, 'Select a Brand before managing Items');
}

function populateBrand(query) {
  return query.populate({ path: 'brandId', model: Brand, select: 'brandId code name' });
}

router.get('/', async (req, res, next) => {
  try {
    requirePermission(req, 'read');
    requireAccountingDatabase();
    requireBrand(req);
    const items = await populateBrand(AccountingItem.find({ brandId: req.brandId }))
      .sort({ nameEn: 1, _id: 1 })
      .limit(1000)
      .lean()
      .exec();
    const subBrandIds = (req.allSubBrands ? (req.availableSubBrandIds || []) : [req.subBrandId])
      .filter((id) => mongoose.isValidObjectId(id))
      .map((id) => new mongoose.Types.ObjectId(String(id)));
    const itemIds = items.map((item) => item._id);
    const groupedTotals = itemIds.length && subBrandIds.length
      ? await AccountingBusinessEntry.aggregate([
        {
          $match: {
            brandId: new mongoose.Types.ObjectId(String(req.brandId)),
            subBrandId: { $in: subBrandIds },
            itemId: { $in: itemIds },
          },
        },
        {
          $group: {
            _id: {
              itemId: '$itemId',
              type: '$type',
              currency: { $ifNull: ['$currency', 'USD'] },
            },
            total: { $sum: '$amount' },
          },
        },
      ])
      : [];
    return res.json({ items: attachAccountingItemTotals(items, groupedTotals) });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requirePermission(req, 'create');
    requireAccountingDatabase();
    requireBrand(req);
    const values = normalizeAccountingItem(req.body);
    if (!await Brand.exists({ _id: req.brandId })) throw routeError(404, 'Selected Brand was not found');
    const item = await AccountingItem.create({
      ...values,
      brandId: req.brandId,
      createdBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
    });
    await item.populate({ path: 'brandId', model: Brand, select: 'brandId code name' });
    return res.status(201).json({ item });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    requireAccountingDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid Item ID');
    const values = normalizeAccountingItem(req.body);
    const item = await AccountingItem.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    );
    if (!item) throw routeError(404, 'Accounting Item was not found for this Brand');
    await item.populate({ path: 'brandId', model: Brand, select: 'brandId code name' });
    return res.json({ item });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'delete');
    requireAccountingDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid Item ID');
    if (await AccountingBusinessEntry.exists({ brandId: req.brandId, itemId: req.params.id })) {
      throw routeError(409, 'This Item is used by Business Expense or Income records and cannot be deleted');
    }
    const item = await AccountingItem.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!item) throw routeError(404, 'Accounting Item was not found for this Brand');
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
