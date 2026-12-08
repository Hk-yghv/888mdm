import { Router } from 'express';
import mongoose from 'mongoose';
import Contract from '../models/Contract.js';
import DailyEntry from '../models/DailyEntry.js';
import { dailyEntryConnection } from '../db/connections.js';
import {
  dailyEntrySourceMatchesDate,
  getDailyEntryScheduleTotals,
  groupDailyEntryPaymentRows,
} from '../utils/dailyEntry.js';

const router = Router();
const ENTRY_TYPES = new Set(['payment', 'payoff', 'renewal', 'non_compliance']);
const PAYMENT_FIELDS = [
  'paymentId',
  'orReceipt',
  'paymentAmount',
  'penaltyAmount',
  'paymentType',
  'kind',
  'reference',
  'date',
  'recordedAt',
  'time',
  'paymentMethod',
  'fromAccount',
  'toAccount',
  'submittedBy',
];

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireDailyEntryDatabase() {
  if (dailyEntryConnection.readyState !== 1) {
    throw routeError(503, 'Configure MONGODB_URI_DAILY_ENTRY to use Daily Entry');
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseEntryDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function getCustomerSnapshot(contract) {
  const data = contract.data || {};
  return {
    customerId: data.customerId || '',
    nameEn: data.nameEn || '',
    nameKh: data.nameKh || '',
    brand: data.brand || '',
    subBrand: data.subBrand || '',
  };
}

function getContractSearch(search) {
  if (!search) return {};
  const expression = new RegExp(escapeRegex(search), 'i');
  return {
    $or: [
      { contractNumber: expression },
      { 'data.customerId': expression },
      { 'data.idNumber': expression },
      { 'data.nameEn': expression },
      { 'data.nameKh': expression },
    ],
  };
}

function getCambodiaDateBounds(date) {
  const start = new Date(`${date}T00:00:00+07:00`);
  return { start, end: new Date(start.getTime() + 24 * 60 * 60 * 1000) };
}

function getPaymentSourceDateFilter(paymentPath, date) {
  if (!date) return null;
  const [year, month, day] = date.split('-');
  const dayFirstDate = `${day}-${month}-${year}`;
  const { start, end } = getCambodiaDateBounds(date);
  return {
    $or: [
      { [`${paymentPath}.date`]: { $in: [date, dayFirstDate] } },
      {
        $and: [
          { [`${paymentPath}.date`]: { $in: [null, ''] } },
          { [`${paymentPath}.recordedAt`]: { $gte: start, $lt: end } },
        ],
      },
    ],
  };
}

function buildPaidPaymentPipeline(type, search, date) {
  const searchFilter = getContractSearch(search);
  const kindFilter = type === 'non_compliance'
    ? { 'paymentSchedule.rows.payments.kind': 'penalty' }
    : { 'paymentSchedule.rows.payments.kind': { $nin: ['penalty', 'payoff'] } };
  const paymentPath = 'paymentSchedule.rows.payments';
  const rowFilters = [kindFilter];
  if (Object.keys(searchFilter).length) rowFilters.push(searchFilter);
  const dateFilter = getPaymentSourceDateFilter(paymentPath, date);
  if (dateFilter) rowFilters.push(dateFilter);
  return [
    {
      $match: {
        'paymentSchedule.finalizedAt': { $exists: true },
        'paymentSchedule.rows.payments.status': 'Paid',
        ...searchFilter,
      },
    },
    { $unwind: { path: '$paymentSchedule.rows', includeArrayIndex: 'rowIndex' } },
    { $unwind: '$paymentSchedule.rows.payments' },
    {
      $match: {
        'paymentSchedule.rows.payments.status': 'Paid',
        $and: rowFilters,
      },
    },
    { $sort: { [`${paymentPath}.date`]: -1, createdAt: -1 } },
    { $limit: 250 },
    {
      $project: {
        _id: 0,
        contractId: { $toString: '$_id' },
        contractNumber: 1,
        customerId: '$data.customerId',
        nameEn: '$data.nameEn',
        nameKh: '$data.nameKh',
        brand: '$data.brand',
        subBrand: '$data.subBrand',
        installment: {
          $ifNull: ['$paymentSchedule.rows.month', { $add: ['$rowIndex', 1] }],
        },
        principal: { $ifNull: ['$paymentSchedule.rows.principal', 0] },
        interest: { $ifNull: ['$paymentSchedule.rows.interest', 0] },
        latePenalty: {
          $ifNull: [`$${paymentPath}.penaltyAmount`, { $ifNull: ['$paymentSchedule.rows.penalty', 0] }],
        },
        total: { $ifNull: [`$${paymentPath}.paymentAmount`, 0] },
        payment: Object.fromEntries(PAYMENT_FIELDS.map((field) => [field, `$${paymentPath}.${field}`])),
      },
    },
  ];
}

function getPaidPayment(contract, body, type, date) {
  const month = Number(body.installment);
  const row = contract.paymentSchedule?.rows?.find((item, index) => (
    Number(item.month || index + 1) === month
  ));
  if (!row) throw routeError(404, 'The selected installment was not found');

  const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
  const orReceipt = typeof body.orReceipt === 'string' ? body.orReceipt.trim() : '';
  const payment = (row.payments || []).find((item) => (
    paymentId ? item.paymentId === paymentId : Boolean(orReceipt && item.orReceipt === orReceipt)
  ));
  if (!payment || payment.status !== 'Paid') {
    throw routeError(409, 'The selected payment is not confirmed as Paid');
  }
  if (type === 'non_compliance' ? payment.kind !== 'penalty' : ['penalty', 'payoff'].includes(payment.kind)) {
    throw routeError(400, 'The selected payment does not match this Daily Entry type');
  }
  if (!dailyEntrySourceMatchesDate(payment.date, payment.recordedAt, date)) {
    throw routeError(409, 'The selected payment was not paid on the selected date');
  }
  return { row, payment, installment: month };
}

function getPaymentSnapshot(contract, row, payment, type, installment) {
  const isNonCompliance = type === 'non_compliance';
  const principal = isNonCompliance ? 0 : Number(row.principal) || 0;
  const interest = isNonCompliance ? 0 : Number(row.interest) || 0;
  const latePenalty = isNonCompliance
    ? Number(payment.paymentAmount) || 0
    : Number(payment.penaltyAmount ?? row.penalty) || 0;
  return {
    customer: getCustomerSnapshot(contract),
    contractNumber: contract.contractNumber || '',
    installment,
    paymentType: payment.paymentType || (isNonCompliance ? 'Non-Compliance' : `Installment ${installment}`),
    orReceipt: payment.orReceipt || '',
    paymentDate: payment.date || payment.recordedAt || '',
    paymentTime: payment.time || '',
    principal,
    interest,
    latePenalty,
    total: Number(payment.paymentAmount) || 0,
    paymentMethod: payment.paymentMethod || '',
  };
}

async function getSources(type, search, date) {
  if (type === 'payment' || type === 'non_compliance') {
    const rows = await Contract.aggregate(buildPaidPaymentPipeline(type, search, date)).exec();
    return groupDailyEntryPaymentRows(rows);
  }

  if (type === 'payoff' || type === 'renewal') {
    const filter = { status: 'redeemed', ...getContractSearch(search) };
    if (date) {
      const { start, end } = getCambodiaDateBounds(date);
      filter['redemption.redeemedAt'] = { $gte: start, $lt: end };
    }
    const contracts = await Contract.find(filter)
      .select('_id contractNumber createdAt data.customerId data.nameEn data.nameKh data.brand data.subBrand paymentSchedule.rows.month paymentSchedule.rows.principal paymentSchedule.rows.interest paymentSchedule.rows.penalty')
      .sort({ 'redemption.redeemedAt': -1, createdAt: -1 })
      .limit(100)
      .lean()
      .exec();
    return contracts.map((contract) => ({
      contractId: String(contract._id),
      contractNumber: contract.contractNumber || '',
      customer: getCustomerSnapshot(contract),
      totals: getDailyEntryScheduleTotals(contract.paymentSchedule?.rows || []),
    }));
  }

  throw routeError(400, 'Invalid Daily Entry source type');
}

router.get('/sources/:type', async (req, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const date = req.query.date ?? '';
    if (typeof date !== 'string' || (date && !parseEntryDate(date))) {
      throw routeError(400, 'A valid source date is required');
    }
    const sources = await getSources(req.params.type, search, date);
    return res.json({ sources });
  } catch (error) {
    return next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    const type = typeof req.query.type === 'string' ? req.query.type : '';
    if (!ENTRY_TYPES.has(type)) throw routeError(400, 'A valid Daily Entry type is required');

    const { fromDate, toDate } = req.query;
    if (fromDate !== undefined && (typeof fromDate !== 'string' || (fromDate && !parseEntryDate(fromDate)))) {
      throw routeError(400, 'A valid from date is required');
    }
    if (toDate !== undefined && (typeof toDate !== 'string' || (toDate && !parseEntryDate(toDate)))) {
      throw routeError(400, 'A valid to date is required');
    }
    if (fromDate && toDate && fromDate > toDate) {
      throw routeError(400, 'The from date must be on or before the to date');
    }

    const dateFilter = {};
    if (fromDate) dateFilter.$gte = fromDate;
    if (toDate) dateFilter.$lte = toDate;
    const entries = await DailyEntry.find({
      brandId: req.brandId,
      subBrandId: req.allSubBrands ? { $in: req.availableSubBrandIds } : req.subBrandId,
      type,
      ...(Object.keys(dateFilter).length ? { date: dateFilter } : {}),
    }).sort({ date: -1, createdAt: -1 }).limit(500).lean().exec();
    return res.json({ entries });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    const { type, date } = req.body;
    const contractId = typeof req.body.contractId === 'string' ? req.body.contractId.trim() : '';
    if (!ENTRY_TYPES.has(type)) throw routeError(400, 'A valid Daily Entry type is required');
    if (!parseEntryDate(date)) throw routeError(400, 'A valid entry date is required');
    if (!mongoose.isValidObjectId(contractId)) throw routeError(400, 'A valid source contract is required');

    const contract = await Contract.findById(contractId).lean().exec();
    if (!contract) throw routeError(404, 'The source contract was not found in this Subbrand');

    let source = { contractId: String(contract._id) };
    let snapshot;
    let newContractAmount;
    if (type === 'payment' || type === 'non_compliance') {
      const { row, payment, installment } = getPaidPayment(contract, req.body, type, date);
      source = {
        ...source,
        installment,
        paymentId: payment.paymentId || '',
        orReceipt: payment.orReceipt || '',
      };
      snapshot = getPaymentSnapshot(contract, row, payment, type, installment);
    } else {
      if (contract.status !== 'redeemed') {
        throw routeError(409, 'Only Redeemed contracts can be used for payoff or renewal entries');
      }
      if (!dailyEntrySourceMatchesDate('', contract.redemption?.redeemedAt, date)) {
        throw routeError(409, 'The selected contract was not redeemed on the selected date');
      }
      const totals = getDailyEntryScheduleTotals(contract.paymentSchedule?.rows || []);
      snapshot = {
        customer: getCustomerSnapshot(contract),
        contractNumber: contract.contractNumber || '',
        redeemedAt: contract.redemption?.redeemedAt || null,
        ...totals,
      };
      if (type === 'renewal') {
        newContractAmount = Number(req.body.newContractAmount);
        if (!Number.isFinite(newContractAmount) || newContractAmount <= 0) {
          throw routeError(400, 'A positive new contract amount is required for renewal');
        }
      }
    }

    const entry = await DailyEntry.create({
      brandId: req.brandId,
      subBrandId: req.subBrandId,
      type,
      date,
      source,
      snapshot,
      ...(newContractAmount === undefined ? {} : { newContractAmount }),
      submittedBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
    });
    return res.status(201).json({ entry });
  } catch (error) {
    return next(error);
  }
});

export default router;
