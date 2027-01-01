const SEARCH_FIELDS = [
  'contractNumber',
  'data.customerId',
  'data.nameEn',
  'data.nameKh',
  'data.idNumber',
  'data.serialNumber',
];
const MAX_PAGE_SIZE = 500;
const MAX_SEARCH_LENGTH = 100;
const CAMBODIA_OFFSET_MS = 7 * 60 * 60 * 1000;

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function parsePositiveInteger(value, fallback, maximum, field) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^\d+$/.test(value)) {
    throw requestError(`${field} must be a positive integer`);
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw requestError(`${field} must be between 1 and ${maximum}`);
  }
  return parsed;
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDate(value, field) {
  if (value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw requestError(`${field} must use YYYY-MM-DD format`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year
    || utcDate.getUTCMonth() !== month - 1
    || utcDate.getUTCDate() !== day
  ) {
    throw requestError(`${field} must be a valid date`);
  }
  return new Date(utcDate.getTime() - CAMBODIA_OFFSET_MS);
}

function getRegistrationDateExpression() {
  const dateValue = { $ifNull: ['$registrationDate.date', '$registrationDate'] };
  const dateString = { $convert: { input: dateValue, to: 'string', onError: '', onNull: '' } };
  const dayFirstPattern = '^\\d{2}-\\d{2}-\\d{4}$';
  const yearFirstPattern = '^\\d{4}-\\d{2}-\\d{2}$';

  return {
    $switch: {
      branches: [
        { case: { $eq: [{ $type: dateValue }, 'date'] }, then: dateValue },
        {
          case: { $regexMatch: { input: dateString, regex: dayFirstPattern } },
          then: {
            $dateFromString: {
              dateString,
              format: '%d-%m-%Y',
              timezone: 'Asia/Phnom_Penh',
              onError: null,
              onNull: null,
            },
          },
        },
        {
          case: { $regexMatch: { input: dateString, regex: yearFirstPattern } },
          then: {
            $dateFromString: {
              dateString,
              format: '%Y-%m-%d',
              timezone: 'Asia/Phnom_Penh',
              onError: null,
              onNull: null,
            },
          },
        },
      ],
      default: { $convert: { input: dateValue, to: 'date', onError: null, onNull: null } },
    },
  };
}

export function parseContractListQuery(query, {
  allowedDateFields = ['createdAt'],
  allowedRedemptionStatuses = [],
  allowedRedemptionTypes = [],
  allowedDeviceStatuses = [],
} = {}) {
  if (query.paginate !== 'true') return null;

  const page = parsePositiveInteger(query.page, 1, 1000000, 'page');
  const limit = parsePositiveInteger(query.limit, 10, MAX_PAGE_SIZE, 'limit');
  const rawSearch = query.search === undefined ? '' : query.search;
  if (typeof rawSearch !== 'string' || rawSearch.length > MAX_SEARCH_LENGTH) {
    throw requestError(`search must be no more than ${MAX_SEARCH_LENGTH} characters`);
  }

  const search = rawSearch.trim().toLocaleUpperCase();
  const fromDate = parseDate(query.fromDate, 'fromDate');
  const toDate = parseDate(query.toDate, 'toDate');
  const dateField = query.dateField === undefined ? 'createdAt' : query.dateField;
  if (typeof dateField !== 'string' || !allowedDateFields.includes(dateField)) {
    throw requestError('dateField is not supported');
  }
  const redemptionStatus = query.redemptionStatus === undefined ? '' : query.redemptionStatus;
  if (
    typeof redemptionStatus !== 'string'
    || (redemptionStatus && !allowedRedemptionStatuses.includes(redemptionStatus))
  ) {
    throw requestError('redemptionStatus is not supported');
  }
  const redemptionType = query.redemptionType === undefined ? '' : query.redemptionType;
  if (
    typeof redemptionType !== 'string'
    || (redemptionType && !allowedRedemptionTypes.includes(redemptionType))
  ) {
    throw requestError('redemptionType is not supported');
  }
  const deviceStatus = query.deviceStatus === undefined ? '' : query.deviceStatus;
  if (
    typeof deviceStatus !== 'string'
    || (deviceStatus && !allowedDeviceStatuses.includes(deviceStatus))
  ) {
    throw requestError('deviceStatus is not supported');
  }
  if (fromDate && toDate && fromDate > toDate) {
    throw requestError('fromDate must be on or before toDate');
  }

  const filters = [];
  if (search) {
    const prefix = new RegExp(`^${escapeRegex(search)}`);
    filters.push({
      $or: SEARCH_FIELDS.map((field) => ({ [field]: prefix })),
    });
  }

  if (fromDate || toDate) {
    const endExclusive = toDate
      ? new Date(toDate.getTime() + 24 * 60 * 60 * 1000)
      : null;
    if (dateField === 'createdAt') {
      const createdAt = {};
      if (fromDate) createdAt.$gte = fromDate;
      if (endExclusive) createdAt.$lt = endExclusive;
      filters.push({ createdAt });
    } else {
      const registrationDate = getRegistrationDateExpression();
      const range = [];
      if (fromDate) range.push({ $gte: [registrationDate, fromDate] });
      if (endExclusive) range.push({ $lt: [registrationDate, endExclusive] });
      filters.push({ $expr: { $and: range } });
    }
  }

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    redemptionStatus,
    redemptionType,
    deviceStatus,
    filter: filters.length === 1 ? filters[0] : filters.length ? { $and: filters } : {},
  };
}

export function buildRedeemListFilter({
  redemptionStatus = '',
  redemptionType = '',
  deviceStatus = '',
} = {}) {
  const filters = [];
  if (redemptionStatus === 'Pending') {
    filters.push({ status: 'pending_redeem' });
  } else if (redemptionStatus === 'Redeem') {
    filters.push({ status: 'redeemed', 'redemption.type': { $ne: 'Renew' } });
  } else if (redemptionStatus === 'Renew') {
    filters.push({ 'redemption.type': 'Renew' });
  }
  if (redemptionType === 'Redeem') {
    filters.push({ 'redemption.type': { $ne: 'Renew' } });
  } else if (redemptionType === 'Renew') {
    filters.push({ 'redemption.type': 'Renew' });
  }
  if (deviceStatus) filters.push({ deviceStatus });
  return filters.length ? { $and: filters } : {};
}

export function buildPendingUnenroleFilter() {
  return {
    $or: [
      { status: 'pending_unenrole' },
      { status: 'redeemed', deviceStatus: 'Pending Unenrole' },
    ],
  };
}

export function buildRedeemedUnenroledFilter() {
  return { status: 'redeemed', deviceStatus: 'Unenrole' };
}
