import { AsyncLocalStorage } from 'node:async_hooks';
import mongoose from 'mongoose';

const tenantContext = new AsyncLocalStorage();

export function runWithTenantContext(context, callback) {
  return tenantContext.run(context, callback);
}

export function getTenantContext() {
  return tenantContext.getStore();
}

export function getContractTenantFilter() {
  const context = getTenantContext();
  if (!context?.brandId) return {};
  const toValues = (value) => {
    const values = [value];
    if (mongoose.isValidObjectId(value)) values.push(new mongoose.Types.ObjectId(value));
    return values;
  };
  if (context.allSubBrands) {
    const subBrandValues = (context.availableSubBrandIds || []).flatMap(toValues);
    return {
      'data.brandId': { $in: toValues(context.brandId) },
      'data.subBrandId': { $in: subBrandValues },
    };
  }
  if (!context.subBrandId) return {};
  return {
    'data.brandId': { $in: toValues(context.brandId) },
    'data.subBrandId': { $in: toValues(context.subBrandId) },
  };
}
