import { Router } from 'express';
import mongoose from 'mongoose';
import CustomerContractDocument from '../models/CustomerContractDocument.js';
import { appConnection } from '../db/connections.js';
import { normalizeCustomerContractDocument } from '../utils/customerContractDocument.js';

const router = Router();
const CUSTOMER_CONTRACT_ROUTE = '/customer-contract';

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requirePermission(req, action) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  const permission = permissions[CUSTOMER_CONTRACT_ROUTE];
  if (permission?.read !== true || (action && permission[action] !== true)) {
    throw routeError(403, `Customer Contract ${action || 'read'} permission is required`);
  }
}

function requireDatabase() {
  if (appConnection.readyState !== 1) {
    throw routeError(503, 'Customer Contract storage is unavailable');
  }
}

function requireBrand(req) {
  if (!mongoose.isValidObjectId(req.brandId)) {
    throw routeError(409, 'Select a Brand before managing Customer Contracts');
  }
}

function getSubBrandScope(req) {
  return req.allSubBrands
    ? { $in: req.availableSubBrandIds }
    : req.subBrandId;
}

router.get('/', async (req, res, next) => {
  try {
    requirePermission(req, 'read');
    requireDatabase();
    requireBrand(req);
    const contracts = await CustomerContractDocument.find({
      brandId: req.brandId,
      subBrandId: getSubBrandScope(req),
    }).sort({ createdAt: -1, _id: -1 }).limit(1000).lean().exec();
    return res.json({ contracts });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'read');
    requireDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw routeError(400, 'Invalid Customer Contract ID');
    }
    const contract = await CustomerContractDocument.findOne({
      _id: req.params.id,
      brandId: req.brandId,
      subBrandId: getSubBrandScope(req),
    }).lean().exec();
    if (!contract) throw routeError(404, 'Customer Contract was not found');
    return res.json({ contract });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requirePermission(req, 'create');
    requireDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.subBrandId)) {
      throw routeError(409, 'Select a Subbrand before creating a Customer Contract');
    }

    let values;
    try {
      values = normalizeCustomerContractDocument(req.body);
    } catch (validationError) {
      throw routeError(400, validationError.message);
    }
    const contract = await CustomerContractDocument.create({
      ...values,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
      createdBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
    });
    return res.status(201).json({ contract });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    requireDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw routeError(400, 'Invalid Customer Contract ID');
    }

    let values;
    try {
      values = normalizeCustomerContractDocument(req.body);
    } catch (validationError) {
      throw routeError(400, validationError.message);
    }
    const contract = await CustomerContractDocument.findOneAndUpdate(
      {
        _id: req.params.id,
        brandId: req.brandId,
        subBrandId: getSubBrandScope(req),
      },
      { $set: values },
      { new: true, runValidators: true },
    );
    if (!contract) throw routeError(404, 'Customer Contract was not found');
    return res.json({ contract });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'delete');
    requireDatabase();
    requireBrand(req);
    if (!mongoose.isValidObjectId(req.params.id)) {
      throw routeError(400, 'Invalid Customer Contract ID');
    }
    const contract = await CustomerContractDocument.findOneAndDelete({
      _id: req.params.id,
      brandId: req.brandId,
      subBrandId: getSubBrandScope(req),
    });
    if (!contract) throw routeError(404, 'Customer Contract was not found');
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
