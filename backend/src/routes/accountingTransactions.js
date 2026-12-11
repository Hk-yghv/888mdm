import { Router } from 'express';
import mongoose from 'mongoose';
import AccountingTransaction from '../models/AccountingTransaction.js';
import { dailyEntryConnection } from '../db/connections.js';
import { nextSequenceValue } from '../utils/sequence.js';
import {
  isValidTransactionDate,
  normalizeAccountingTransaction,
} from '../utils/accountingTransaction.js';

const router = Router();
const ACCOUNTING_ROUTE = '/accounting/transactions';
const TRANSACTION_TYPES = new Set(['income', 'expense']);

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requirePermission(req, action) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  const routePermission = permissions[ACCOUNTING_ROUTE];
  if (routePermission?.read !== true || (action && routePermission[action] !== true)) {
    throw routeError(403, `${action || 'Read'} permission is required for Accounting Transactions`);
  }
}

function requireDailyEntryDatabase() {
  if (dailyEntryConnection.readyState !== 1) {
    throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Accounting Transactions');
  }
}

function requireBrand(req) {
  if (!mongoose.isValidObjectId(req.brandId)) {
    throw routeError(409, 'Select a Brand before managing transactions');
  }
}

function parseTransactionId(value) {
  if (!mongoose.isValidObjectId(value)) throw routeError(400, 'Invalid transaction ID');
  return value;
}

function parseDateFilter(value, label) {
  if (value !== undefined && (typeof value !== 'string' || (value && !isValidTransactionDate(value)))) {
    throw routeError(400, `A valid ${label} is required`);
  }
  return value || '';
}

router.get('/', async (req, res, next) => {
  try {
    requirePermission(req, 'read');
    requireDailyEntryDatabase();
    requireBrand(req);

    const fromDate = parseDateFilter(req.query.fromDate, 'from date');
    const toDate = parseDateFilter(req.query.toDate, 'to date');
    if (fromDate && toDate && fromDate > toDate) {
      throw routeError(400, 'The from date must be on or before the to date');
    }
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    if (type && !TRANSACTION_TYPES.has(type)) {
      throw routeError(400, 'Select a valid transaction type');
    }

    const date = {};
    if (fromDate) date.$gte = fromDate;
    if (toDate) date.$lte = toDate;
    const subBrandId = req.allSubBrands
      ? { $in: req.availableSubBrandIds }
      : req.subBrandId;
    const entries = await AccountingTransaction.find({
      brandId: req.brandId,
      subBrandId,
      ...(type ? { type } : {}),
      ...(Object.keys(date).length ? { date } : {}),
    }).sort({ date: -1, time: -1, createdAt: -1, _id: -1 }).limit(1000).lean().exec();
    return res.json({ entries });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requirePermission(req, 'create');
    requireDailyEntryDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.subBrandId)) {
      throw routeError(409, 'Select a Subbrand before creating a transaction');
    }

    const values = normalizeAccountingTransaction(req.body);
    const year = values.date.slice(0, 4);
    const sequence = await nextSequenceValue(
      `accountingReceipt:${req.brandId}:${req.subBrandId}:${year}`,
      0,
      dailyEntryConnection,
    );
    const entry = await AccountingTransaction.create({
      ...values,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
      receiptNumber: `RCP-${year}-${String(sequence).padStart(6, '0')}`,
      submittedBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
    });
    return res.status(201).json({ entry });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    requireDailyEntryDatabase();
    requireBrand(req);
    const id = parseTransactionId(req.params.id);
    const values = normalizeAccountingTransaction(req.body);
    const entry = await AccountingTransaction.findOneAndUpdate(
      { _id: id, brandId: req.brandId, subBrandId: req.subBrandId },
      { $set: values, $unset: { customer: 1 } },
      { new: true, runValidators: true },
    ).lean().exec();
    if (!entry) throw routeError(404, 'Transaction was not found for this Brand and Subbrand');
    return res.json({ entry });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'delete');
    requireDailyEntryDatabase();
    requireBrand(req);
    const id = parseTransactionId(req.params.id);
    const entry = await AccountingTransaction.findOneAndDelete({
      _id: id,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
    }).lean().exec();
    if (!entry) throw routeError(404, 'Transaction was not found for this Brand and Subbrand');
    return res.json({ deleted: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
