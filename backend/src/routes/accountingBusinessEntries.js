import { Router } from 'express';
import mongoose from 'mongoose';
import AccountingBusinessEntry from '../models/AccountingBusinessEntry.js';
import AccountingItem from '../models/AccountingItem.js';
import { dailyEntryConnection } from '../db/connections.js';
import { normalizeAccountingBusinessEntry } from '../utils/accountingBusinessEntry.js';

const ROUTES = {
  expense: '/accounting/business-expense',
  income: '/accounting/business-income',
};

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function createRoute(type) {
  const router = Router();
  const route = ROUTES[type];

  function requirePermission(req, action) {
    const permissions = req.account?.permissions || {};
    if (req.isSuperAdmin || !Object.keys(permissions).length) return;
    const permission = permissions[route];
    if (permission?.read !== true || (action && permission[action] !== true)) {
      throw routeError(403, `${action || 'Read'} permission is required for Business ${type}`);
    }
  }

  function requireAccountingDatabase() {
    if (dailyEntryConnection.readyState !== 1) {
      throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Business Expense and Income');
    }
  }

  function requireBrand(req) {
    if (!mongoose.isValidObjectId(req.brandId)) throw routeError(409, 'Select a Brand before managing business records');
  }

  async function normalizeValues(body, req) {
    const values = normalizeAccountingBusinessEntry(body, { type });
    if (!mongoose.isValidObjectId(values.itemId)) throw routeError(400, 'Select a valid Item');
    const itemExists = await AccountingItem.exists({ _id: values.itemId, brandId: req.brandId });
    if (!itemExists) throw routeError(400, 'The selected Item does not belong to this Brand');
    return values;
  }

  router.get('/', async (req, res, next) => {
    try {
      requirePermission(req, 'read');
      requireAccountingDatabase();
      requireBrand(req);
      const subBrandId = req.allSubBrands
        ? { $in: req.availableSubBrandIds }
        : req.subBrandId;
      const entries = await AccountingBusinessEntry.find({
        brandId: req.brandId,
        subBrandId,
        type,
      })
        .populate({ path: 'itemId', model: AccountingItem, select: 'nameEn nameKh' })
        .sort({ toDate: -1, fromDate: -1, createdAt: -1, _id: -1 })
        .limit(1000)
        .lean()
        .exec();
      return res.json({ entries });
    } catch (error) {
      return next(error);
    }
  });

  router.post('/', async (req, res, next) => {
    try {
      requirePermission(req, 'create');
      requireAccountingDatabase();
      requireBrand(req);
      if (!mongoose.isValidObjectId(req.subBrandId)) {
        throw routeError(409, 'Select a Subbrand before creating a business record');
      }
      const values = await normalizeValues(req.body, req);
      const entry = await AccountingBusinessEntry.create({
        ...values,
        type,
        brandId: req.brandId,
        subBrandId: req.subBrandId,
        createdBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
      });
      await entry.populate({ path: 'itemId', model: AccountingItem, select: 'nameEn nameKh' });
      return res.status(201).json({ entry });
    } catch (error) {
      return next(error);
    }
  });

  router.put('/:id', async (req, res, next) => {
    try {
      requirePermission(req, 'edit');
      requireAccountingDatabase();
      requireBrand(req);
      if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid business record ID');
      const values = await normalizeValues(req.body, req);
      const entry = await AccountingBusinessEntry.findOneAndUpdate(
        { _id: req.params.id, brandId: req.brandId, subBrandId: req.subBrandId, type },
        { $set: values },
        { new: true, runValidators: true },
      ).populate({ path: 'itemId', model: AccountingItem, select: 'nameEn nameKh' });
      if (!entry) throw routeError(404, `Business ${type} record was not found`);
      return res.json({ entry });
    } catch (error) {
      return next(error);
    }
  });

  router.delete('/:id', async (req, res, next) => {
    try {
      requirePermission(req, 'delete');
      requireAccountingDatabase();
      requireBrand(req);
      if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid business record ID');
      const entry = await AccountingBusinessEntry.findOneAndDelete({
        _id: req.params.id,
        brandId: req.brandId,
        subBrandId: req.subBrandId,
        type,
      });
      if (!entry) throw routeError(404, `Business ${type} record was not found`);
      return res.json({ deleted: true });
    } catch (error) {
      return next(error);
    }
  });

  return router;
}

export function createAccountingBusinessEntriesRouter(type) {
  if (!Object.prototype.hasOwnProperty.call(ROUTES, type)) {
    throw new Error('Business entry type must be expense or income');
  }
  return createRoute(type);
}
