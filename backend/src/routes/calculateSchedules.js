import { Router } from 'express';
import mongoose from 'mongoose';
import CalculateSchedule from '../models/CalculateSchedule.js';
import Brand from '../models/Brand.js';
import SubBrand from '../models/SubBrand.js';
import { appConnection } from '../db/connections.js';
import { nextSequenceValue } from '../utils/sequence.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function requiredText(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    throw invalidRequest(`${field} is required`);
  }
  return value.trim();
}

function parseNonNegativeNumber(value, field) {
  const number = Number(String(value ?? '').replace('%', '').trim());
  if (!Number.isFinite(number) || number < 0) {
    throw invalidRequest(`${field} must be a non-negative number`);
  }
  return number;
}

function isValidDate(value) {
  const match = typeof value === 'string' ? value.match(/^(\d{4})-(\d{2})-(\d{2})$/) : null;
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

function toCurrencyCents(value) {
  const amount = Number(value) || 0;
  return Math.round((amount + Math.sign(amount) * 1e-8) * 100);
}

function roundPrincipalToCents(value) {
  const cents = (Number(value) || 0) * 100;
  return Math.round(cents + 1e-8);
}

function roundMoney(value) {
  return toCurrencyCents(value) / 100;
}

function getIdentifierSettings(subBrand) {
  const prefix = typeof subBrand?.contractPrefix === 'string'
    ? subBrand.contractPrefix.trim().replace(/-+$/, '')
    : '';
  const digits = Number(subBrand?.contractDigits);
  if (!prefix || !Number.isInteger(digits) || digits < 1 || digits > 15) {
    const error = new Error('Configure a valid Contract prefix and digit count for this Subbrand');
    error.status = 409;
    throw error;
  }
  return { prefix, digits };
}

function scheduleSequenceId(subBrandId) {
  return `calculateScheduleContractNumber:${subBrandId}`;
}

function formatContractNumber(settings, value) {
  return `${settings.prefix}-${String(value).padStart(settings.digits, '0')}`;
}

async function getHighestSavedScheduleNumber(subBrandId) {
  const existingNumbers = await CalculateSchedule.distinct('contractNumber', { subBrandId });
  return existingNumbers.reduce((highest, value) => {
    const match = typeof value === 'string' ? value.match(/-(\d+)$/) : null;
    const number = match ? Number(match[1]) : NaN;
    return Number.isSafeInteger(number) && number >= 0 ? Math.max(highest, number) : highest;
  }, 0);
}

async function getHighestScheduleNumber(subBrandId) {
  const [highestRecordNumber, sequence] = await Promise.all([
    getHighestSavedScheduleNumber(subBrandId),
    appConnection.collection('sequences').findOne({
      _id: scheduleSequenceId(subBrandId),
    }),
  ]);
  const highestSequenceNumber = Number.isSafeInteger(sequence?.value) && sequence.value >= 0
    ? sequence.value
    : 0;
  return Math.max(highestRecordNumber, highestSequenceNumber);
}

async function previewContractNumber(subBrandId, settings) {
  const highest = await getHighestScheduleNumber(subBrandId);
  return formatContractNumber(settings, highest + 1);
}

async function allocateContractNumber(subBrandId, settings) {
  const highest = await getHighestScheduleNumber(subBrandId);
  const sequence = await nextSequenceValue(scheduleSequenceId(subBrandId), highest, appConnection);
  return formatContractNumber(settings, sequence);
}

function makeDueDate(startDate, monthOffset) {
  const [year, month, day] = startDate.split('-').map(Number);
  const targetMonth = month - 1 + monthOffset;
  const targetYear = year + Math.floor(targetMonth / 12);
  const targetMonthOfYear = targetMonth % 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonthOfYear + 1, 0)).getUTCDate();
  return `${targetYear}-${String(targetMonthOfYear + 1).padStart(2, '0')}-${String(Math.min(day, lastDay)).padStart(2, '0')}`;
}

async function buildRecord(body, currentBrandId, currentSubBrandId) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw invalidRequest('Schedule details must be an object');
  }
  const customerName = requiredText(body.customerName, 'Customer name');
  const assetName = requiredText(body.assetName, 'Asset name');
  const startDate = requiredText(body.startDate, 'Start date');
  if (!isValidDate(startDate)) throw invalidRequest('Start date is invalid');

  const principalInput = parseNonNegativeNumber(body.principal, 'Principal');
  const ratePercent = parseNonNegativeNumber(body.ratePercent, 'Rate');
  const months = Number(body.months);
  if (principalInput <= 0) throw invalidRequest('Principal must be greater than zero');
  if (!Number.isInteger(months) || months < 1 || months > 600) {
    throw invalidRequest('Duration must be a whole number between 1 and 600 months');
  }

  if (!mongoose.isValidObjectId(body.brandId)) throw invalidRequest('Select a valid Brand');
  if (!mongoose.isValidObjectId(body.subBrandId)) throw invalidRequest('Select a valid Subbrand');
  if (String(body.brandId) !== currentBrandId || String(body.subBrandId) !== currentSubBrandId) {
    const error = new Error('Schedules can only be saved in the selected Brand and Subbrand');
    error.status = 403;
    throw error;
  }
  const subBrand = await SubBrand.findOne({
    _id: body.subBrandId,
    brandId: currentBrandId,
  }).select('_id brandId contractPrefix contractDigits');
  if (!subBrand) throw invalidRequest('Selected Subbrand does not belong to the selected Brand');
  const identifierSettings = getIdentifierSettings(subBrand);

  const principalCents = roundPrincipalToCents(principalInput);
  if (!Number.isSafeInteger(principalCents) || principalCents <= 0) {
    throw invalidRequest('Principal is too large to calculate safely');
  }
  const principal = principalCents / 100;
  const monthlyInterest = roundMoney(principal * ratePercent / 100);
  if (!Number.isSafeInteger(principalCents) || !Number.isFinite(monthlyInterest)) {
    throw invalidRequest('Principal or rate is too large to calculate safely');
  }
  const monthlyPrincipalCents = roundPrincipalToCents(principal / months);
  if (!Number.isSafeInteger(monthlyPrincipalCents)) {
    throw invalidRequest('Monthly principal is too large to calculate safely');
  }
  let remainingPrincipalCents = principalCents;
  const schedule = Array.from({ length: months }, (_, index) => {
    const principalPaymentCents = index === months - 1
      ? remainingPrincipalCents
      : Math.min(remainingPrincipalCents, monthlyPrincipalCents);
    remainingPrincipalCents -= principalPaymentCents;
    const monthlyPrincipal = principalPaymentCents / 100;
    return {
      no: index + 1,
      dueDate: makeDueDate(startDate, index + 1),
      principal,
      monthlyPrincipal,
      interestAndFee: monthlyInterest,
      totalDueMonth: roundMoney(monthlyPrincipal + monthlyInterest),
      remainingBalance: Math.max(0, remainingPrincipalCents / 100),
    };
  });
  const totalInterest = roundMoney(monthlyInterest * months);
  const totalRepayment = roundMoney(schedule.reduce((total, row) => total + row.totalDueMonth, 0));
  if (!Number.isFinite(totalInterest) || !Number.isFinite(totalRepayment)) {
    throw invalidRequest('The schedule total is too large to calculate safely');
  }
  const notes = typeof body.notes === 'string' ? body.notes.trim() : '';
  const createdBy = typeof body.createdBy === 'string' && body.createdBy.trim()
    ? body.createdBy.trim()
    : 'Staff';

  return {
    identifierSettings,
    values: {
      customerName,
      assetName,
      startDate,
      principal,
      ratePercent,
      months,
      monthlyInterest,
      totalInterest,
      totalRepayment,
      schedule,
      notes,
      createdBy,
      brandId: subBrand.brandId,
      subBrandId: subBrand._id,
    },
  };
}

router.get('/', async (req, res, next) => {
  try {
    const records = await CalculateSchedule.find({
      brandId: req.brandId,
      subBrandId: req.allSubBrands ? { $in: req.availableSubBrandIds } : req.subBrandId,
    })
      .populate({ path: 'brandId', model: Brand, select: 'name code' })
      .populate({ path: 'subBrandId', model: SubBrand, select: 'name code' })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(1000)
      .lean();
    return res.json({ success: true, data: records });
  } catch (error) {
    return next(error);
  }
});

router.get('/next-contract-number', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.query.subBrandId)) {
      return res.status(400).json({ success: false, message: 'Select a valid Subbrand' });
    }
    if (String(req.query.subBrandId) !== req.subBrandId) {
      return res.status(403).json({ success: false, message: 'This Account cannot access the selected Subbrand' });
    }
    const subBrand = await SubBrand.findOne({ _id: req.query.subBrandId, brandId: req.brandId })
      .select('_id contractPrefix contractDigits');
    if (!subBrand) return res.status(404).json({ success: false, message: 'Subbrand was not found' });
    const settings = getIdentifierSettings(subBrand);
    const contractNumber = await previewContractNumber(subBrand._id, settings);
    return res.json({ success: true, data: { contractNumber } });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const { values, identifierSettings } = await buildRecord(req.body, req.brandId, req.subBrandId);
    const contractNumber = await allocateContractNumber(values.subBrandId, identifierSettings);
    const record = await CalculateSchedule.create({ ...values, contractNumber });
    await record.populate([
      { path: 'brandId', model: Brand, select: 'name code' },
      { path: 'subBrandId', model: SubBrand, select: 'name code' },
    ]);
    return res.status(201).json({ success: true, data: record });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid schedule id' });
    }
    const current = await CalculateSchedule.findOne({
      _id: req.params.id,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
    }).select('subBrandId contractNumber');
    if (!current) return res.status(404).json({ success: false, message: 'Schedule record was not found' });
    const { values, identifierSettings } = await buildRecord(req.body, req.brandId, req.subBrandId);
    const contractNumber = String(current.subBrandId) === String(values.subBrandId)
      ? current.contractNumber
      : await allocateContractNumber(values.subBrandId, identifierSettings);
    const updated = await CalculateSchedule.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId, subBrandId: req.subBrandId },
      { $set: { ...values, contractNumber } },
      { new: true, runValidators: true },
    );
    if (!updated) return res.status(404).json({ success: false, message: 'Schedule record was not found' });
    await updated.populate([
      { path: 'brandId', model: Brand, select: 'name code' },
      { path: 'subBrandId', model: SubBrand, select: 'name code' },
    ]);
    return res.json({ success: true, data: updated });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ success: false, message: 'Invalid schedule id' });
    }
    const deleted = await CalculateSchedule.findOneAndDelete({
      _id: req.params.id,
      brandId: req.brandId,
      subBrandId: req.subBrandId,
    });
    if (!deleted) return res.status(404).json({ success: false, message: 'Schedule record was not found' });
    const deletedNumberMatch = typeof deleted.contractNumber === 'string'
      ? deleted.contractNumber.match(/-(\d+)$/)
      : null;
    const deletedNumber = deletedNumberMatch ? Number(deletedNumberMatch[1]) : NaN;
    if (mongoose.isValidObjectId(deleted.subBrandId) && Number.isSafeInteger(deletedNumber) && deletedNumber >= 0) {
      const sequenceId = scheduleSequenceId(deleted.subBrandId);
      const sequences = appConnection.collection('sequences');
      const sequence = await sequences.findOne({ _id: sequenceId });
      if (sequence?.value === deletedNumber) {
        const highestRemainingNumber = await getHighestSavedScheduleNumber(deleted.subBrandId);
        if (highestRemainingNumber < deletedNumber) {
          await sequences.updateOne(
            { _id: sequenceId, value: deletedNumber },
            { $set: { value: highestRemainingNumber } },
          );
        }
      }
    }
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
