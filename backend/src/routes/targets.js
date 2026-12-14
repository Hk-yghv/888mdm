import { Router } from 'express';
import mongoose from 'mongoose';
import Contract from '../models/Contract.js';
import SubBrand from '../models/SubBrand.js';
import Target from '../models/Target.js';
import { calculateTargetPeriods, getTargetPeriodKey } from '../utils/targetMetrics.js';

const router = Router();
const ROUTE = '/target';
const MAX_DASHBOARD_TARGET_PERIODS = 36;
const TARGET_STATUSES = [
  'ceo_pending',
  'ceo_approved',
  'device_enroled',
  'pending_schedule',
  'activated',
  'pending_redeem',
  'pending_unenrole',
  'redeemed',
];

function routeError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requirePermission(req, action) {
  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length) return;
  const permission = permissions[ROUTE];
  const canReadDashboardProgress = !action
    && req.partnerStaffPage === '/dashboard'
    && permissions['/dashboard']?.read === true;
  if ((!canReadDashboardProgress && permission?.read !== true)
    || (action && permission?.[action] !== true)) {
    throw routeError(403, `${action || 'Read'} permission is required for Target`);
  }
}

function requireBrand(req) {
  if (!mongoose.isValidObjectId(req.brandId)) {
    throw routeError(409, 'Select a Brand before managing Targets');
  }
}

async function requireBrandWideAccess(req) {
  requireBrand(req);
  const subBrands = await SubBrand.find({ brandId: req.brandId }).select('_id').lean().exec();
  const availableSubBrandIds = new Set((req.availableSubBrandIds || []).map(String));
  if (subBrands.some(({ _id }) => !availableSubBrandIds.has(String(_id)))) {
    throw routeError(403, 'Target management requires access to all Subbrands in this Brand');
  }
}

function parseDateKey(value, label) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw routeError(400, `${label} must use YYYY-MM-DD format`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw routeError(400, `${label} must be a valid date`);
  }
  return value;
}

function getCambodiaDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function nextDateKey(value) {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

function startOfCambodiaDate(value) {
  return new Date(`${value}T00:00:00+07:00`);
}

function readGoal(value, metric) {
  const goal = Number(value);
  if (!Number.isFinite(goal) || goal <= 0 || goal > 999999999999) {
    throw routeError(400, 'Target goal must be a positive number');
  }
  if (metric === 'money' && Math.abs(goal * 100 - Math.round(goal * 100)) > 1e-7) {
    throw routeError(400, 'Money targets must use no more than two decimal places');
  }
  if (metric !== 'money' && !Number.isSafeInteger(goal)) {
    throw routeError(400, 'Device and customer targets must be whole numbers');
  }
  return goal;
}

function readTargetDetails(body, existingExpiredDate = '') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw routeError(400, 'Target details are required');
  }
  if (!['money', 'device', 'customer'].includes(body.metric)) {
    throw routeError(400, 'Select a valid Target metric');
  }
  if (!['day', 'month', 'year'].includes(body.period)) {
    throw routeError(400, 'Select a valid Target period');
  }

  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!name || name.length > 120) {
    throw routeError(400, 'Target name is required and must be 120 characters or fewer');
  }
  const startDate = parseDateKey(body.startDate, 'Start date');
  const goal = readGoal(body.goal, body.metric);
  const expiredDate = Object.prototype.hasOwnProperty.call(body, 'expiredDate')
    ? body.expiredDate ? parseDateKey(body.expiredDate, 'Expired date') : ''
    : existingExpiredDate;
  if (expiredDate && expiredDate < startDate) {
    throw routeError(400, 'Expired date cannot be before the Target start date');
  }

  return { name, startDate, metric: body.metric, goal, period: body.period, expiredDate };
}

async function loadDailyMetrics(brandId, subBrandIds, startDate, endDate) {
  const brandValues = [String(brandId)];
  if (mongoose.isValidObjectId(brandId)) brandValues.push(new mongoose.Types.ObjectId(brandId));
  const subBrandValues = subBrandIds.flatMap((id) => (
    mongoose.isValidObjectId(id) ? [String(id), new mongoose.Types.ObjectId(id)] : [String(id)]
  ));

  const rows = await Contract.collection.aggregate([
    {
      $match: {
        'data.brandId': { $in: brandValues },
        'data.subBrandId': { $in: subBrandValues },
        status: { $in: TARGET_STATUSES },
        createdAt: {
          $gte: startOfCambodiaDate(startDate),
          $lt: startOfCambodiaDate(nextDateKey(endDate)),
        },
      },
    },
    {
      $project: {
        date: {
          $dateToString: {
            format: '%Y-%m-%d',
            date: '$createdAt',
            timezone: 'Asia/Phnom_Penh',
          },
        },
        amount: {
          $convert: {
            input: '$disbursement.amount',
            to: 'double',
            onError: 0,
            onNull: 0,
          },
        },
        device: { $literal: 1 },
        customerId: { $ifNull: ['$data.customerId', ''] },
      },
    },
    {
      $group: {
        _id: '$date',
        amount: { $sum: '$amount' },
        devices: { $sum: '$device' },
        customers: { $addToSet: '$customerId' },
      },
    },
  ]).toArray();

  return Object.fromEntries(rows.map((row) => [
    row._id,
    {
      amount: row.amount,
      devices: row.devices,
      customers: row.customers.filter(Boolean),
    },
  ]));
}

router.get('/', async (req, res, next) => {
  try {
    requirePermission(req);
    await requireBrandWideAccess(req);
    const targets = await Target.find({ brandId: req.brandId })
      .sort({ createdAt: -1, _id: -1 })
      .lean()
      .exec();
    const today = getCambodiaDateKey();
    const measurableTargets = targets.filter((target) => target.startDate <= today);
    const startDate = measurableTargets.reduce(
      (earliest, target) => (!earliest || target.startDate < earliest ? target.startDate : earliest),
      '',
    );
    const endDate = measurableTargets.reduce((latest, target) => {
      const targetEnd = target.expiredDate && target.expiredDate < today ? target.expiredDate : today;
      return targetEnd > latest ? targetEnd : latest;
    }, '');
    const dailyMetrics = startDate
      ? await loadDailyMetrics(req.brandId, req.availableSubBrandIds || [], startDate, endDate)
      : {};
    const includePeriods = req.query.includePeriods === 'true';
    const completedPeriods = [];
    let completedPeriodCount = 0;
    const rows = targets.map((target) => {
      const periods = calculateTargetPeriods(target, dailyMetrics, today);
      const achievedPeriods = periods.filter((period) => period.completed);
      completedPeriodCount += achievedPeriods.length;
      if (!includePeriods) {
        completedPeriods.push(...achievedPeriods.map((period) => ({
          ...period,
          targetId: String(target._id),
          targetName: target.name || '',
          metric: target.metric,
          periodType: target.period,
          targetGoal: target.goal,
        })));
      }
      const currentPeriodKey = target.startDate <= today
        && (!target.expiredDate || target.expiredDate >= today)
        ? getTargetPeriodKey(today, target.period)
        : periods[periods.length - 1]?.period || '';
      const currentPeriod = periods.find((period) => period.period === currentPeriodKey);
      return {
        ...target,
        completedPeriods: achievedPeriods.length,
        currentProgress: currentPeriod?.actual || 0,
        ...(includePeriods ? {
          periods: periods.slice(-MAX_DASHBOARD_TARGET_PERIODS),
          periodsCount: periods.length,
        } : {}),
      };
    });

    if (!includePeriods) {
      completedPeriods.sort((left, right) => (
        right.period.localeCompare(left.period) || left.targetId.localeCompare(right.targetId)
      ));
    }

    return res.json({
      targets: rows,
      completedPeriods: includePeriods ? [] : completedPeriods,
      summary: {
        totalTargets: rows.length,
        endedTargets: rows.filter((target) => target.expiredDate && target.expiredDate < today).length,
        completedPeriods: completedPeriodCount,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requirePermission(req, 'create');
    await requireBrandWideAccess(req);
    const details = readTargetDetails(req.body);
    const target = await Target.create({
      brandId: req.brandId,
      ...details,
      createdBy: String(req.account?.name || req.account?.accountId || 'Unknown').trim(),
    });
    return res.status(201).json({ target });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    await requireBrandWideAccess(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid Target ID');
    const target = await Target.findOne({ _id: req.params.id, brandId: req.brandId });
    if (!target) throw routeError(404, 'Target was not found');

    const details = readTargetDetails(req.body, target.expiredDate);
    const expirationChanged = details.expiredDate !== target.expiredDate;
    target.startDate = details.startDate;
    target.name = details.name;
    target.metric = details.metric;
    target.goal = details.goal;
    target.period = details.period;
    target.expiredDate = details.expiredDate;
    if (!details.expiredDate) target.endedBy = '';
    else if (expirationChanged) {
      target.endedBy = String(req.account?.name || req.account?.accountId || 'Unknown').trim();
    }
    await target.save();
    return res.json({ target });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/end', async (req, res, next) => {
  try {
    requirePermission(req, 'edit');
    await requireBrandWideAccess(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid Target ID');
    const target = await Target.findOne({ _id: req.params.id, brandId: req.brandId });
    if (!target) throw routeError(404, 'Target was not found');
    if (target.expiredDate) throw routeError(409, 'This Target has already ended');

    const expiredDate = parseDateKey(req.body?.expiredDate, 'Expired date');
    if (expiredDate < target.startDate) {
      throw routeError(400, 'Expired date cannot be before the Target start date');
    }
    target.expiredDate = expiredDate;
    target.endedBy = String(req.account?.name || req.account?.accountId || 'Unknown').trim();
    await target.save();
    return res.json({ target });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requirePermission(req, 'delete');
    await requireBrandWideAccess(req);
    if (!mongoose.isValidObjectId(req.params.id)) throw routeError(400, 'Invalid Target ID');
    const target = await Target.findOneAndDelete({ _id: req.params.id, brandId: req.brandId }).exec();
    if (!target) throw routeError(404, 'Target was not found');
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
