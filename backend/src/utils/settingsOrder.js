import { nextSequenceValue } from './sequence.js';

export function readSettingsOrderNumber(value) {
  const orderNum = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : NaN;
  if (!Number.isSafeInteger(orderNum) || orderNum < 1) {
    const error = new Error('Order num must be a positive whole number');
    error.status = 400;
    throw error;
  }
  return orderNum;
}

export async function nextSettingsOrderNumber(Model, sequenceKey, filter = {}) {
  const highest = await Model.findOne({
    ...filter,
    orderNum: { $type: 'number' },
  })
    .sort({ orderNum: -1 })
    .select('orderNum')
    .lean();
  const minimum = Number.isSafeInteger(highest?.orderNum) && highest.orderNum > 0
    ? highest.orderNum
    : 0;
  return nextSequenceValue(`settingsOrder:${sequenceKey}`, minimum);
}

export function getSettingsOrderSort(direction = 'asc') {
  const multiplier = direction === 'desc' ? -1 : 1;
  return {
    orderNum: multiplier,
    createdAt: multiplier,
    _id: multiplier,
  };
}
