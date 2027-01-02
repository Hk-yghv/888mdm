import { Router } from 'express';
import mongoose from 'mongoose';
import { randomUUID } from 'crypto';
import Brand from '../models/Brand.js';
import Contract from '../models/Contract.js';
import MailConfig from '../models/MailConfig.js';
import ProductSetting from '../models/ProductSetting.js';
import SubBrand from '../models/SubBrand.js';
import { v2 as cloudinary } from 'cloudinary';
import { appConnection } from '../db/connections.js';
import {
  getContractTenantFilter,
  getTenantContext,
  runWithTenantContext,
} from '../middleware/tenantContext.js';
import {
  buildPendingUnenroleFilter,
  buildRedeemListFilter,
  buildRedeemedUnenroledFilter,
  parseContractListQuery,
} from '../utils/contractListQuery.js';
import { sortRedeemedContracts } from '../utils/redeemSort.js';
import { nextSequenceValue, releaseSequenceValue } from '../utils/sequence.js';
import { prepareActivatedScheduleEdit } from '../utils/activatedScheduleEdit.js';
import { getActivatedContractEditFields } from '../utils/activatedContractEdit.js';
import { getSavedCustomerTelegramIdentity } from '../utils/customerTelegramIdentity.js';
import { validateContractActionDates } from '../utils/contractActionDates.js';
import { validatePaymentCheckDateTime } from '../utils/paymentCheckDates.js';
import { getReceiptYearSuffix } from '../utils/receiptIdentifiers.js';
import { buildCustomerCountCycle } from '../utils/customerCountCycle.js';
import { sortActivatedContracts } from '../utils/activatedContractSort.js';
import {
  buildContractMenuCountFilter,
  getCambodiaDayBounds,
} from '../utils/contractMenuCounts.js';
import { sendWorkflowAlert } from '../services/telegramAlerts.js';
import { WORKFLOW_ALERT_ACTIONS } from '../utils/workflowAlertCodes.js';

const router = Router();
const ACTIVATE_ROUTE = '/contract/activate/activate_list';

function requireMailConfigEditPermission(req, res) {
  if (req.isSuperAdmin) return true;
  const permissions = req.account?.permissions || {};
  if (!Object.keys(permissions).length) return true;
  if (permissions[ACTIVATE_ROUTE]?.read === true
    && permissions[ACTIVATE_ROUTE]?.edit_mail_config === true) {
    return true;
  }
  res.status(403).json({ message: 'Edit Mail Config permission is required' });
  return false;
}

function canViewMailConfig(req) {
  if (req.isSuperAdmin) return true;
  const permissions = req.account?.permissions || {};
  return !Object.keys(permissions).length
    || (permissions[ACTIVATE_ROUTE]?.read === true
      && permissions[ACTIVATE_ROUTE]?.view_mail_config === true);
}

async function addMailConfigAccounts(contracts, req) {
  if (!canViewMailConfig(req)) return contracts;
  const configIds = [...new Set(contracts
    .map((contract) => contract.mailConfig?.id)
    .filter(Boolean)
    .map(String))];
  if (!configIds.length) return contracts;

  const configs = await MailConfig.find({
    _id: { $in: configIds },
    brandId: req.brandId,
    subBrandId: { $in: req.availableSubBrandIds || [req.subBrandId] },
  }).select('_id account').lean();
  const accountById = new Map(configs.map((config) => [String(config._id), config.account]));
  return contracts.map((contract) => {
    const account = accountById.get(String(contract.mailConfig?.id || ''));
    return account
      ? { ...contract, mailConfig: { ...contract.mailConfig, account } }
      : contract;
  });
}

async function getWorkflowAlertWarnings(code, contract, performedBy) {
  try {
    return await sendWorkflowAlert({ code, contract, performedBy });
  } catch (error) {
    console.error(`Contract ${contract?._id} was saved, but workflow alert ${code} could not be queued: ${error.message}`);
    return ['The contract was saved, but its Telegram workflow alert could not be queued. Check backend logs.'];
  }
}

const stageFilters = {
  applicant: { status: 'applicant' },
  ceo: {
    $or: [
      { status: { $in: ['ceo_pending', 'ceo_approved', 'device_enroled', 'failed_enrole', 'pending_schedule', 'activated', 'pending_redeem', 'pending_unenrole', 'rejected', 'redeemed', 'terminated', 'killed'] } },
      { status: 'cancelled', 'cancellation.sourceStage': 'accounting' },
    ],
  },
  enrole: {
    $or: [
      { ceoStatus: 'Approved', status: { $in: ['ceo_approved', 'device_enroled', 'failed_enrole', 'pending_schedule', 'activated', 'pending_redeem', 'pending_unenrole', 'redeemed', 'terminated', 'killed'] } },
      { status: 'cancelled', 'cancellation.sourceStage': 'accounting' },
    ],
  },
  accounting: {
    $or: [
      { status: 'device_enroled' },
      { disbursement: { $exists: true } },
      { status: 'cancelled', 'cancellation.sourceStage': 'accounting' },
    ],
  },
  pending_schedule: {
    $or: [
      { status: 'pending_schedule' },
      { 'paymentSchedule.finalizedAt': { $exists: true } },
    ],
  },
  activated: { status: 'activated' },
  installment_check: {
    status: { $in: ['activated', 'pending_redeem', 'pending_unenrole', 'redeemed'] },
    'paymentSchedule.finalizedAt': { $exists: true },
  },
  activated_list: { status: { $in: ['activated', 'pending_redeem'] } },
  pending_terminate: { status: 'activated', 'termination.status': 'Pending Terminate' },
  rejected: { status: 'rejected' },
  redeemed: { status: { $in: ['pending_redeem', 'redeemed'] } },
  redeemed_only: { status: 'redeemed' },
  terminated: { status: 'terminated' },
  killed_contract: { status: 'killed' },
  unenroled: {
    status: { $in: ['activated', 'redeemed', 'terminated'] },
    deviceStatus: 'Unenrole',
  },
  redeemed_unenroled: {
    $or: [
      { status: 'pending_unenrole' },
      { status: 'redeemed', deviceStatus: { $in: ['Enroled', 'Pending Unenrole', 'Unenrole'] } },
    ],
  },
  pending_unenrole: buildPendingUnenroleFilter(),
  redeemed_unenroled_only: buildRedeemedUnenroledFilter(),
  terminated_unenroled: { status: 'terminated', deviceStatus: 'Unenrole' },
  failed_enrole: { status: 'failed_enrole' },
  cancelled: { status: 'cancelled' },
  comments: { 'comments.0': { $exists: true } },
  all: {},
};

const contractMenuCountDefinitions = [
  {
    key: 'applicant',
    route: '/contract/applicant/applicant_list',
    pageKey: 'applicant',
    fallbackPath: 'createdAt',
    stageFilter: stageFilters.applicant,
  },
  {
    key: 'approval',
    route: '/contract/approve/approval_list',
    pageKey: 'approval',
    stageFilter: stageFilters.ceo,
  },
  {
    key: 'activate',
    route: '/contract/activate/activate_list',
    pageKey: 'activate',
    fallbackPath: 'paymentSchedule.finalizedAt',
    stageFilter: stageFilters.activated_list,
  },
  {
    key: 'redeem',
    route: '/contract/redeem/redeem_list',
    pageKey: 'redeem',
    fallbackPath: 'redemption.requestedAt',
    stageFilter: { $or: [stageFilters.redeemed, stageFilters.redeemed_unenroled] },
  },
  {
    key: 'reject',
    route: '/contract/rejected_cencelled/list',
    pageKey: 'reject',
    stageFilter: {
      $or: [stageFilters.rejected, stageFilters.cancelled, stageFilters.failed_enrole],
    },
  },
  {
    key: 'terminate',
    route: '/contract/terminate/terminate_list',
    pageKey: 'terminate',
    fallbackPath: 'termination.requestedAt',
    stageFilter: {
      $or: [
        stageFilters.pending_terminate,
        stageFilters.terminated_unenroled,
        stageFilters.killed_contract,
      ],
    },
  },
  {
    key: 'comment',
    route: '/contract/comment/comment_list',
    pageKey: 'comment',
    fallbackPath: 'comments.0.createdAt',
    stageFilter: stageFilters.comments,
  },
];

export function supportsAllSubBrandListing(stage) {
  return stage === 'all' || stage === 'comments';
}

function getContractListFilter(stage, pagination) {
  const filters = [stageFilters[stage], pagination.filter];
  if (['redeemed', 'redeemed_only'].includes(stage)) {
    filters.push(buildRedeemListFilter(pagination));
  }
  return { $and: filters };
}

router.get('/today-counts', async (req, res, next) => {
  try {
    res.set('Cache-Control', 'no-store');
    const permissions = req.account?.permissions || {};
    const hasConfiguredPermissions = Object.keys(permissions).length > 0;
    const readableDefinitions = contractMenuCountDefinitions.filter(({ route }) => (
      req.isSuperAdmin
      || !hasConfiguredPermissions
      || permissions[route]?.read === true
    ));
    if (!readableDefinitions.length) return res.json({ counts: {} });

    const { start, end } = getCambodiaDayBounds();
    const facets = Object.fromEntries(readableDefinitions.map(({
      key,
      pageKey,
      fallbackPath,
      stageFilter,
    }) => [
      key,
      [
        {
          $match: buildContractMenuCountFilter({
            stageFilter,
            pageKey,
            fallbackPath,
            start,
            end,
          }),
        },
        { $count: 'count' },
      ],
    ]));
    const [result = {}] = await Contract.collection.aggregate([
      { $match: getContractTenantFilter() },
      { $facet: facets },
    ]).toArray();
    const counts = Object.fromEntries(readableDefinitions.map(({ key }) => [
      key,
      result[key]?.[0]?.count || 0,
    ]));
    return res.json({ counts });
  } catch (error) {
    return next(error);
  }
});

async function getRedeemedContracts(filter, pagination) {
  if (!pagination) {
    const contracts = await Contract.find(filter).lean().exec();
    return { contracts: sortRedeemedContracts(contracts), totalCount: null };
  }

  const contractsForSort = await Contract.find(filter)
    .select('_id createdAt redemption.requestedAt redemption.redeemedAt paymentSchedule.rows.payments')
    .lean()
    .exec();
  const sortedContracts = sortRedeemedContracts(contractsForSort);
  const totalCount = sortedContracts.length;
  const pageIds = sortedContracts
    .slice(pagination.skip, pagination.skip + pagination.limit)
    .map(({ _id }) => _id);
  if (!pageIds.length) return { contracts: [], totalCount };

  const pageContracts = await Contract.find({ _id: { $in: pageIds } }).lean().exec();
  const contractsById = new Map(pageContracts.map((contract) => [String(contract._id), contract]));
  return {
    contracts: pageIds.map((id) => contractsById.get(String(id))).filter(Boolean),
    totalCount,
  };
}

async function getActivatedContracts(filter, pagination) {
  const query = Contract.find(filter);
  if (pagination) query.select('_id createdAt disbursement.date disbursement.time');
  const contracts = await query.lean().exec();
  const sortedContracts = sortActivatedContracts(contracts);
  if (!pagination) return { contracts: sortedContracts, totalCount: null };

  const totalCount = sortedContracts.length;
  const pageIds = sortedContracts
    .slice(pagination.skip, pagination.skip + pagination.limit)
    .map(({ _id }) => _id);
  if (!pageIds.length) return { contracts: [], totalCount };

  const pageContracts = await Contract.find({ _id: { $in: pageIds } }).lean().exec();
  const contractsById = new Map(pageContracts.map((contract) => [String(contract._id), contract]));
  return {
    contracts: pageIds.map((id) => contractsById.get(String(id))).filter(Boolean),
    totalCount,
  };
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function requiredText(value, field) {
  if (typeof value !== 'string' || !value.trim()) {
    const error = new Error(`${field} is required`);
    error.status = 400;
    throw error;
  }
  return value.trim();
}

function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function addSystemFeeToPayoffAllocations(allocations, systemFeeAmount) {
  if (!allocations.length || systemFeeAmount <= 0) return allocations;
  return allocations.map((allocation, index) => (
    index === 0
      ? {
        ...allocation,
        amount: roundMoney(allocation.amount + systemFeeAmount),
        otherAmount: roundMoney(allocation.otherAmount + systemFeeAmount),
      }
      : allocation
  ));
}

function getCambodiaDate(value = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Phnom_Penh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(value);
  const dateParts = Object.fromEntries(parts.map(({ type, value: partValue }) => [type, partValue]));
  return `${dateParts.year}-${dateParts.month}-${dateParts.day}`;
}

function getDateDayNumber(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  const dayFirstMatch = text.match(/^(\d{2})[-/](\d{2})[-/](\d{4})$/);
  const match = isoMatch || dayFirstMatch;
  if (!match) return null;
  const year = Number(isoMatch ? match[1] : match[3]);
  const month = Number(match[2]);
  const day = Number(isoMatch ? match[3] : match[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return Math.floor(date.getTime() / 86400000);
}

function getInstallmentPenaltyDays(row, today = getCambodiaDate()) {
  const dueDay = getDateDayNumber(row.dueDate);
  const todayDay = getDateDayNumber(today);
  const lateDays = dueDay === null || todayDay === null ? 0 : Math.max(0, todayDay - dueDay);
  const waivedDays = Number(row.penaltyWaivedDays) || 0;
  return Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays);
}

function getOtherChargesTotal(row) {
  const total = (Array.isArray(row.otherCharges) ? row.otherCharges : [])
    .reduce((sum, charge) => sum + (Number(charge.amount) || 0), 0);
  return roundMoney(total);
}

function getOtherChargesReason(row) {
  return (Array.isArray(row.otherCharges) ? row.otherCharges : [])
    .map((charge) => (typeof charge.reason === 'string' ? charge.reason.trim() : ''))
    .filter(Boolean)
    .join('; ');
}

function parseScheduleNumber(value, field) {
  const text = String(value ?? '').replace('%', '').trim();
  const parsed = Number(text);
  if (!text || !Number.isFinite(parsed) || parsed < 0) {
    const error = new Error(`${field} must be a non-negative number`);
    error.status = 400;
    throw error;
  }
  return parsed;
}

function isValidScheduleDate(value) {
  if (typeof value !== 'string') return false;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return false;
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year
    && date.getUTCMonth() === month - 1
    && date.getUTCDate() === day;
}

export function getUnenroleRequestDate(value) {
  if (!isValidScheduleDate(value)) return null;
  return new Date(`${value}T00:00:00.000+07:00`);
}

async function getSubBrandForContract(contract) {
  const configuredId = contract?.data?.subBrandId;
  const tenant = getTenantContext();
  const filter = tenant?.brandId ? { brandId: tenant.brandId } : {};
  if (configuredId && mongoose.isValidObjectId(configuredId)) {
    const subBrand = await SubBrand.findOne({ _id: configuredId, ...filter }).lean();
    if (subBrand) return subBrand;
  }
  const name = typeof contract?.data?.subBrand === 'string' ? contract.data.subBrand.trim() : '';
  if (!name) return null;
  return SubBrand.findOne({ name: new RegExp(`^${escapeRegex(name)}$`, 'i'), ...filter }).lean();
}

function getDailyPenaltyAmount(brand) {
  const amount = Number(brand?.dailyPenaltyAmount ?? 1);
  if (!Number.isFinite(amount) || amount < 0) {
    const error = new Error('The Brand daily penalty amount is invalid');
    error.status = 500;
    throw error;
  }
  return roundMoney(amount);
}

async function getDailyPenaltyAmountForContract(contract) {
  const subBrand = await getSubBrandForContract(contract);
  const brandId = subBrand?.brandId || contract?.data?.brandId;
  let brand = brandId && mongoose.isValidObjectId(brandId)
    ? await Brand.findById(brandId).select('name dailyPenaltyAmount').lean()
    : null;
  const brandName = typeof contract?.data?.brand === 'string' ? contract.data.brand.trim() : '';
  if (!brand && brandName) {
    brand = await Brand.findOne({ name: new RegExp(`^${escapeRegex(brandName)}$`, 'i') })
      .select('name dailyPenaltyAmount')
      .lean();
  }
  return brand ? getDailyPenaltyAmount(brand) : 1;
}

function getBrandForContract(contract, brandById, brandByName, subBrandById, subBrandByName) {
  const data = contract?.data || {};
  const subBrandId = String(data.subBrandId?._id || data.subBrandId || '');
  const subBrandName = typeof data.subBrand === 'string' ? data.subBrand.trim().toLocaleLowerCase() : '';
  const subBrand = subBrandById.get(subBrandId) || subBrandByName.get(subBrandName);
  const brandId = String(subBrand?.brandId || data.brandId?._id || data.brandId || '');
  const brandName = typeof data.brand === 'string' ? data.brand.trim().toLocaleLowerCase() : '';
  return brandById.get(brandId) || brandByName.get(brandName) || null;
}

function getIdentifierSettings(subBrand, type, paymentDate) {
  const prefixField = `${type}Prefix`;
  const digitsField = `${type}Digits`;
  const prefix = typeof subBrand?.[prefixField] === 'string'
    ? subBrand[prefixField].trim().replace(/-+$/, '')
    : '';
  const yearSuffix = type === 'orReceipt' || type === 'dvReceipt'
    ? getReceiptYearSuffix(paymentDate)
    : '';
  const digits = Number(subBrand?.[digitsField]);
  if (!prefix || !Number.isInteger(digits) || digits < 1 || digits > 15) {
    const error = new Error(`Configure a valid ${type} prefix and digit count for this Subbrand`);
    error.status = 409;
    throw error;
  }
  return { prefix, digits, yearSuffix };
}

function identifierPrefix({ prefix, yearSuffix = '' }) {
  return `${prefix}${yearSuffix}`;
}

function identifierPattern(settings) {
  return new RegExp(`^${escapeRegex(identifierPrefix(settings))}-(\\d{${settings.digits},})$`);
}

function formatIdentifier(settings, value) {
  return `${identifierPrefix(settings)}-${String(value).padStart(settings.digits, '0')}`;
}

function identifierExample(settings) {
  return formatIdentifier(settings, 0);
}

function getHighestIdentifierNumber(values, settings) {
  const pattern = identifierPattern(settings);
  return values.reduce((highest, value) => {
    const match = typeof value === 'string' ? value.match(pattern) : null;
    const number = match ? Number(match[1]) : NaN;
    return Number.isSafeInteger(number) && number >= 0 ? Math.max(highest, number) : highest;
  }, 0);
}

function isConfiguredIdentifier(value, settings) {
  return identifierPattern(settings).test(value);
}

async function getNextContractIdentifier(contract) {
  const subBrand = await getSubBrandForContract(contract);
  if (!subBrand) {
    const error = new Error('Select a configured Subbrand for this contract before disbursement');
    error.status = 409;
    throw error;
  }
  const settings = getIdentifierSettings(subBrand, 'contract');
  const regex = new RegExp(`^${escapeRegex(settings.prefix)}-\\d+$`);
  const existingNumbers = await Contract.distinct('contractNumber', {
    ...getContractTenantFilter(),
    contractNumber: regex,
  });
  const highest = getHighestIdentifierNumber(existingNumbers, settings);
  const sequence = await nextSequenceValue(`contractNumber:${subBrand._id}`, highest, appConnection);
  return formatIdentifier(settings, sequence);
}

async function getNextReceiptIdentifier(contractId, type, paymentDate) {
  if (!mongoose.isValidObjectId(contractId)) {
    const error = new Error('A valid contractId is required to generate a receipt number');
    error.status = 400;
    throw error;
  }
  const contract = await Contract.findById(contractId).lean();
  if (!contract) {
    const error = new Error('Contract was not found');
    error.status = 404;
    throw error;
  }
  const subBrand = await getSubBrandForContract(contract);
  if (!subBrand) {
    const error = new Error('This contract has no configured Subbrand for receipt numbering');
    error.status = 409;
    throw error;
  }
  const settings = getIdentifierSettings(subBrand, type, paymentDate);
  const regex = identifierPattern(settings);
  const path = type === 'orReceipt'
    ? 'paymentSchedule.rows.payments.orReceipt'
    : 'disbursement.dvReceipt';
  const receiptPaths = type === 'orReceipt'
    ? [path, 'redemption.otherPayments.orReceipt']
    : [path];
  const existingNumbers = (await Promise.all(receiptPaths.map((receiptPath) => (
    Contract.distinct(receiptPath, {
      ...getContractTenantFilter(),
      [receiptPath]: { $regex: regex },
    })
  )))).flat();
  return formatIdentifier(settings, getHighestIdentifierNumber(existingNumbers, settings) + 1);
}

async function getHighestCustomerIdNumber() {
  const existingIds = await Contract.collection.distinct('data.customerId', {
    'data.customerId': /^ID-\d+$/,
  });
  return existingIds.reduce((highest, customerId) => (
    Math.max(highest, Number(customerId.slice(3)))
  ), 0);
}

router.get('/customer/:customerId', async (req, res, next) => {
  try {
    const customerId = typeof req.params.customerId === 'string' ? req.params.customerId.trim() : '';
    if (!customerId || customerId.length > 100) {
      return res.status(400).json({ message: 'A valid Customer ID is required' });
    }

    const availableSubBrandIds = (req.availableSubBrandIds || []).map(String);
    if (!req.brandId || !availableSubBrandIds.length) {
      return res.status(409).json({ message: 'This Account has no available Subbrands for customer details' });
    }

    const fields = [
      '_id', 'status', 'contractNumber', 'createBy', 'executedBy', 'registrations', 'enroleBy',
      'deviceStatus', 'accountingStatus', 'ceoStatus', 'registrationDate', 'approval', 'enrollment',
      'disbursement', 'paymentSchedule', 'redemption', 'termination', 'killContract',
      'createdAt', 'updatedAt',
      'data.customerId', 'data.nameEn', 'data.nameKh', 'data.gender', 'data.dob', 'data.phones',
      'data.idType', 'data.idNumber', 'data.relativePhones',
      'data.idCardValidFrom', 'data.idCardExpiredDate',
      'data.brand', 'data.brandId', 'data.subBrand', 'data.subBrandId',
      'data.currentProvince', 'data.currentDistrict', 'data.currentCommune', 'data.currentVillage',
      'data.currentStreet', 'data.currentHouse',
      'data.permanentProvince', 'data.permanentDistrict', 'data.permanentCommune', 'data.permanentVillage',
      'data.permanentStreet', 'data.permanentHouse', 'data.birthProvince', 'data.birthDistrict',
      'data.birthCommune', 'data.birthVillage', 'data.birthStreet', 'data.birthHouse',
      'data.product', 'data.frequency', 'data.frequencyCode', 'data.term', 'data.termPeriods',
      'data.pawnPrice', 'data.interestRate', 'data.principal', 'data.paymentMethod1',
      'data.deviceModel', 'data.color', 'data.version', 'data.capacity', 'data.modelNumber',
      'data.serialNumber', 'data.imei', 'data.historyService',
    ].join(' ');
    const contracts = await runWithTenantContext({
      ...getTenantContext(),
      allSubBrands: true,
      availableSubBrandIds,
    }, () => Contract.find({ 'data.customerId': customerId })
      .select(fields)
      .sort({ createdAt: 1, _id: 1 })
      .lean()
      .exec());

    if (!contracts.length) return res.status(404).json({ message: 'Customer was not found' });
    return res.json({ customerId, contracts });
  } catch (error) {
    return next(error);
  }
});

router.get('/customers', async (req, res, next) => {
  try {
    if (!req.brandId) {
      return res.status(409).json({ message: 'A Brand is required to search customers' });
    }
    const subBrands = await SubBrand.find({ brandId: req.brandId }).select('_id').lean();
    const query = typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '';
    const name = {
      $cond: [
        { $ne: [{ $ifNull: ['$data.nameEn', ''] }, ''] },
        '$data.nameEn',
        { $ifNull: ['$data.nameKh', ''] },
      ],
    };
    const match = {
      $or: [
        { 'data.nameEn': { $type: 'string', $ne: '' } },
        { 'data.nameKh': { $type: 'string', $ne: '' } },
        ...(req.query.all === 'true'
          ? [
            { 'data.phones': { $exists: true } },
            { 'data.phone': { $type: 'string', $ne: '' } },
            { 'data.telephone': { $type: 'string', $ne: '' } },
            { 'data.relativePhones': { $exists: true } },
          ]
          : []),
      ],
    };

    if (query) {
      const search = new RegExp(escapeRegex(query), 'i');
      match.$and = [{
        $or: [
          { 'data.customerId': search },
          { 'data.nameEn': search },
          { 'data.nameKh': search },
          { 'data.idNumber': search },
          { 'data.phones': search },
        ],
      }];
    }

    const customers = await runWithTenantContext({
      ...getTenantContext(),
      allSubBrands: true,
      availableSubBrandIds: subBrands.map(({ _id }) => String(_id)),
    }, async () => Contract.aggregate([
      { $match: match },
      { $sort: { updatedAt: -1, createdAt: -1 } },
      {
        $addFields: {
          customerKey: {
            $cond: [
              { $ne: [{ $ifNull: ['$data.idNumber', ''] }, ''] },
              { $concat: ['id:', { $toString: '$data.idNumber' }] },
              {
                $cond: [
                  { $ne: [{ $ifNull: [{ $arrayElemAt: ['$data.phones', 0] }, ''] }, ''] },
                  { $concat: ['phone:', { $toString: { $arrayElemAt: ['$data.phones', 0] } }] },
                  {
                    $cond: [
                      { $ne: [{ $ifNull: ['$data.customerId', ''] }, ''] },
                      { $concat: ['customer:', { $toString: '$data.customerId' }] },
                      { $concat: ['name:', { $toLower: name }] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        $group: {
          _id: '$customerKey',
          data: { $first: '$data' },
          updatedAt: { $first: '$updatedAt' },
        },
      },
      { $sort: { updatedAt: -1 } },
      ...(req.query.all === 'true' ? [] : [{ $limit: 30 }]),
      {
        $project: {
          _id: 0,
          customerId: '$data.customerId',
          nameEn: '$data.nameEn',
          nameKh: '$data.nameKh',
          gender: '$data.gender',
          dob: '$data.dob',
          phones: { $ifNull: ['$data.phones', { $ifNull: ['$data.phone', '$data.telephone'] }] },
          idType: '$data.idType',
          idNumber: '$data.idNumber',
          relativePhones: '$data.relativePhones',
          brand: '$data.brand',
          brandId: '$data.brandId',
          subBrand: '$data.subBrand',
          subBrandId: '$data.subBrandId',
          currentProvince: '$data.currentProvince',
          currentDistrict: '$data.currentDistrict',
          currentCommune: '$data.currentCommune',
          currentVillage: '$data.currentVillage',
          currentStreet: '$data.currentStreet',
          currentHouse: '$data.currentHouse',
          permanentProvince: '$data.permanentProvince',
          permanentDistrict: '$data.permanentDistrict',
          permanentCommune: '$data.permanentCommune',
          permanentVillage: '$data.permanentVillage',
          permanentStreet: '$data.permanentStreet',
          permanentHouse: '$data.permanentHouse',
          birthProvince: '$data.birthProvince',
          birthDistrict: '$data.birthDistrict',
          birthCommune: '$data.birthCommune',
          birthVillage: '$data.birthVillage',
          birthStreet: '$data.birthStreet',
          birthHouse: '$data.birthHouse',
        },
      },
    ]).exec());

    return res.json({ customers });
  } catch (error) {
    return next(error);
  }
});

router.get('/customer-id/last-number', async (_req, res, next) => {
  try {
    const lastNumber = await getHighestCustomerIdNumber();
    return res.json({ lastNumber });
  } catch (error) {
    return next(error);
  }
});

router.get('/dv-receipt/next', async (req, res, next) => {
  try {
    const dvReceipt = await getNextReceiptIdentifier(req.query.contractId, 'dvReceipt', req.query.date);
    return res.json({ dvReceipt });
  } catch (error) {
    return next(error);
  }
});

router.get('/or-receipt/next', async (req, res, next) => {
  try {
    const orReceipt = await getNextReceiptIdentifier(req.query.contractId, 'orReceipt', req.query.date);
    return res.json({ orReceipt });
  } catch (error) {
    return next(error);
  }
});

router.get('/', async (req, res, next) => {
  try {
    const { stage } = req.query;
    if (!stage || !stageFilters[stage]) {
      return res.status(400).json({ message: 'A valid stage query is required' });
    }
    const requestedAllSubBrands = req.query.allSubBrands === 'true';
    if (requestedAllSubBrands && !supportsAllSubBrandListing(stage)) {
      return res.status(400).json({ message: 'All-Subbrand listing is only available for the all or comments stage' });
    }
    const includeAllSubBrands = Boolean(req.allSubBrands || requestedAllSubBrands);

    const subBrandFilter = includeAllSubBrands || stage === 'activated_list'
      ? { _id: { $in: req.availableSubBrandIds }, brandId: req.brandId }
      : { _id: req.subBrandId, brandId: req.brandId };
    const [brands, subBrands] = await Promise.all([
      Brand.find({ _id: req.brandId }).select('name dailyPenaltyAmount').lean(),
      SubBrand.find(subBrandFilter).select('name brandId').lean(),
    ]);
    const pagination = parseContractListQuery(req.query, {
      allowedDateFields: ['createdAt', 'registrationDate'],
      allowedRedemptionStatuses: stage === 'redeemed' ? ['Pending', 'Redeem', 'Renew'] : [],
      allowedRedemptionTypes: ['redeemed', 'redeemed_only'].includes(stage) ? ['Redeem', 'Renew'] : [],
      allowedDeviceStatuses: stage === 'redeemed'
        ? ['Pending Unenrole', 'Enroled', 'Unenrole']
        : [],
    });
    const cursor = new Date();
    if (req.query.changesSince !== undefined) {
      if (!pagination) {
        return res.status(400).json({ message: 'Contract changes require a paginated list query' });
      }
      if (requestedAllSubBrands) {
        return res.status(400).json({ message: 'Incremental listing does not support all subbrands' });
      }
      if (typeof req.query.changesSince !== 'string' || !Number.isFinite(Date.parse(req.query.changesSince))) {
        return res.status(400).json({ message: 'changesSince must be a valid timestamp' });
      }
      const changesSince = new Date(req.query.changesSince);
      if (changesSince > cursor) {
        return res.status(400).json({ message: 'changesSince cannot be in the future' });
      }
      const changedIds = await Contract.find({
        $and: [
          { updatedAt: { $gt: changesSince, $lte: cursor } },
          getContractTenantFilter(),
        ],
      }).distinct('_id').exec();
      const filter = getContractListFilter(stage, pagination);
      const [contracts, totalCount] = await Promise.all([
        changedIds.length
          ? Contract.find({
            $and: [
              filter,
              { _id: { $in: changedIds } },
            ],
          })
            .sort({ createdAt: -1, _id: -1 })
            .lean()
            .exec()
          : Promise.resolve([]),
        Contract.countDocuments({ $and: [filter, getContractTenantFilter()] }).exec(),
      ]);
      const matchingIds = new Set(contracts.map(({ _id }) => String(_id)));
      const removedIds = changedIds
        .map(String)
        .filter((id) => !matchingIds.has(id));
      const brandById = new Map(brands.map((brand) => [String(brand._id), brand]));
      const brandByName = new Map(brands.map((brand) => [brand.name.trim().toLocaleLowerCase(), brand]));
      const subBrandById = new Map(subBrands.map((subBrand) => [String(subBrand._id), subBrand]));
      const subBrandByName = new Map(subBrands.map((subBrand) => [subBrand.name.trim().toLocaleLowerCase(), subBrand]));
      const contractsWithPenalty = contracts.map((contract) => {
        const brand = getBrandForContract(contract, brandById, brandByName, subBrandById, subBrandByName);
        return {
          ...contract,
          dailyPenaltyAmount: brand ? getDailyPenaltyAmount(brand) : 1,
        };
      });
      const responseContracts = stage === 'activated_list'
        ? await addMailConfigAccounts(contractsWithPenalty, req)
        : contractsWithPenalty;
      return res.json({
        contracts: responseContracts,
        removedIds,
        totalCount,
        page: pagination.page,
        limit: pagination.limit,
        cursor: cursor.toISOString(),
      });
    }

    const contractQuery = async () => {
      if (!pagination) {
        const contracts = stage === 'redeemed'
          ? (await getRedeemedContracts(stageFilters[stage], null)).contracts
          : stage === 'activated_list'
            ? (await getActivatedContracts(stageFilters[stage], null)).contracts
            : await Contract.find(stageFilters[stage]).sort({ createdAt: -1 }).lean().exec();
        return {
          contracts,
          totalCount: null,
        };
      }

      const filter = getContractListFilter(stage, pagination);
      if (stage === 'redeemed') return getRedeemedContracts(filter, pagination);
      if (stage === 'activated_list') return getActivatedContracts(filter, pagination);

      const countFilter = { $and: [filter, getContractTenantFilter()] };
      const sort = stage === 'comments'
        ? { 'comments.createdAt': -1, _id: -1 }
        : { createdAt: -1, _id: -1 };
      const [contracts, totalCount] = await Promise.all([
        Contract.find(filter)
          .sort(sort)
          .skip(pagination.skip)
          .limit(pagination.limit)
          .lean()
          .exec(),
        Contract.countDocuments(countFilter).exec(),
      ]);
      return { contracts, totalCount };
    };
    const result = includeAllSubBrands
      ? await runWithTenantContext({
        ...getTenantContext(),
        allSubBrands: true,
        availableSubBrandIds: subBrands.map(({ _id }) => String(_id)),
      }, contractQuery)
      : await contractQuery();
    const { contracts } = result;
    const customerCountCycleByContractId = new Map();
    if (stage === 'activated_list' && contracts.length) {
      const historyContracts = await runWithTenantContext({
        ...getTenantContext(),
        allSubBrands: true,
        availableSubBrandIds: subBrands.map(({ _id }) => String(_id)),
      }, async () => Contract.find({
        status: 'activated',
      }).select('_id status data.brand data.customerId createdAt').sort({ createdAt: 1, _id: 1 }).lean().exec());

      const metadataByContractId = buildCustomerCountCycle(historyContracts);
      for (const [contractId, metadata] of metadataByContractId) {
        customerCountCycleByContractId.set(contractId, metadata);
      }
    }
    const brandById = new Map(brands.map((brand) => [String(brand._id), brand]));
    const brandByName = new Map(brands.map((brand) => [brand.name.trim().toLocaleLowerCase(), brand]));
    const subBrandById = new Map(subBrands.map((subBrand) => [String(subBrand._id), subBrand]));
    const subBrandByName = new Map(subBrands.map((subBrand) => [subBrand.name.trim().toLocaleLowerCase(), subBrand]));
    const contractsWithPenalty = contracts.map((contract) => {
      const brand = getBrandForContract(contract, brandById, brandByName, subBrandById, subBrandByName);
      return {
        ...contract,
        dailyPenaltyAmount: brand ? getDailyPenaltyAmount(brand) : 1,
        ...(stage === 'activated_list'
          ? customerCountCycleByContractId.get(String(contract._id))
            || (contract.status === 'activated'
              ? { customerCount: 1, cycle: 1 }
              : { customerCount: null, cycle: null })
          : {}),
      };
    });
    const responseContracts = stage === 'activated_list'
      ? await addMailConfigAccounts(contractsWithPenalty, req)
      : contractsWithPenalty;
    if (pagination) {
      return res.json({
        contracts: responseContracts,
        totalCount: result.totalCount,
        page: pagination.page,
        limit: pagination.limit,
        cursor: cursor.toISOString(),
      });
    }
    return res.json({ contracts: responseContracts });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract ID' });
    }
    const contract = await Contract.findOne({
      _id: req.params.id,
      ...getContractTenantFilter(),
    }).lean().exec();
    if (!contract) {
      return res.status(404).json({ message: 'Contract not found' });
    }
    const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);
    return res.json({
      contract: {
        ...contract,
        dailyPenaltyAmount,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const {
      data,
      createBy,
      executedBy,
      registrationsBy,
      date,
      time,
      action,
      generatedCustomerId,
      autoSave = false,
    } = req.body;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ message: 'Contract data is required' });
    }
    if (action !== 'save' && action !== 'submit') {
      return res.status(400).json({ message: 'Action must be save or submit' });
    }
    if (typeof autoSave !== 'boolean' || (autoSave && action !== 'save')) {
      return res.status(400).json({ message: 'Automatic saving is only available for saved Applications' });
    }

    const loggedInName = req.account?.name
      || req.account?.username
      || req.account?.accountId
      || String(req.account?._id || '');
    const creator = requiredText(autoSave ? loggedInName : createBy, 'Create By');
    const contractData = { ...data };
    contractData.customerId = requiredText(contractData.customerId, 'Customer ID');
    if (generatedCustomerId) {
      if (!/^ID-\d+$/.test(contractData.customerId)) {
        return res.status(400).json({ message: 'Generated Customer ID has an invalid format' });
      }
      const existingCustomerId = await Contract.collection.findOne(
        { 'data.customerId': contractData.customerId },
        { projection: { _id: 1 } },
      );
      if (existingCustomerId) {
        return res.status(409).json({ message: 'Customer ID is already in use; generate a new ID and try again' });
      }
    }
    const previousCustomerContracts = await runWithTenantContext({
      ...getTenantContext(),
      allSubBrands: true,
      availableSubBrandIds: (req.availableSubBrandIds || []).map(String),
    }, () => Contract.find({ 'data.customerId': contractData.customerId })
      .select('data.telegramUid data.telegramPhone')
      .sort({ updatedAt: -1, createdAt: -1, _id: -1 })
      .lean()
      .exec());
    const savedTelegramIdentity = getSavedCustomerTelegramIdentity(previousCustomerContracts);
    if (savedTelegramIdentity) Object.assign(contractData, savedTelegramIdentity);

    const createdAt = new Date();
    const contract = await Contract.create({
      data: contractData,
      createBy: creator,
      executedBy: action === 'submit' ? requiredText(executedBy, 'Signed By') : undefined,
      registrations: action === 'submit' ? (registrationsBy || undefined) : undefined,
      registrationDate: action === 'submit' && date ? { date, time: time || '' } : undefined,
      status: action === 'save' ? 'applicant' : 'ceo_pending',
      ceoStatus: action === 'save' ? 'Not Submitted' : 'Pending Approve',
      pageEnteredAt: {
        [action === 'save' ? 'applicant' : 'approval']: createdAt,
      },
      createdAt,
    });

    const alertWarnings = action === 'submit'
      ? await getWorkflowAlertWarnings(WORKFLOW_ALERT_ACTIONS.submit, contract, contract.executedBy || contract.createBy)
      : [];
    return res.status(201).json({ contract, alertWarnings });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const { data, createBy } = req.body;
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return res.status(400).json({ message: 'Contract data is required' });
    }

    const currentContract = await Contract.findById(req.params.id).select('status termination.status').lean();
    if (currentContract?.status === 'activated') {
      if (!req.isSuperAdmin) {
        return res.status(403).json({ message: 'Only the SuperAdmin can edit an activated contract' });
      }
      if (currentContract.termination?.status === 'Pending Terminate') {
        return res.status(409).json({ message: 'A contract pending termination cannot be edited' });
      }
      const activatedFields = getActivatedContractEditFields(data);
      if (!Object.keys(activatedFields).length) {
        return res.status(400).json({ message: 'No editable customer or device information was provided' });
      }
      const updatedActivated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'activated',
          'termination.status': { $ne: 'Pending Terminate' },
        },
        { $set: activatedFields },
        { new: true, runValidators: true },
      );
      if (!updatedActivated) {
        return res.status(409).json({ message: 'The activated contract changed while saving; refresh and try again' });
      }
      return res.json({ contract: updatedActivated });
    }

    const fields = { data };
    if (createBy !== undefined) fields.createBy = requiredText(createBy, 'Create By');
    const updated = await Contract.findOneAndUpdate(
      { _id: req.params.id, status: { $in: ['applicant', 'ceo_pending', 'ceo_approved'] } },
      { $set: fields },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'Contract cannot be edited in its current stage' });
    }

    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/links', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const { section } = req.body;
    const fieldsBySection = {
      facebook: ['facebookUid', 'facebookLink'],
      telegram: ['telegramUid', 'telegramPhone'],
      urlFile: ['urlFile'],
      all: ['facebookUid', 'facebookLink', 'telegramUid', 'telegramPhone', 'urlFile'],
    };
    const fields = Object.prototype.hasOwnProperty.call(fieldsBySection, section)
      ? fieldsBySection[section]
      : null;
    if (!fields) {
      return res.status(400).json({ message: 'A valid link section is required' });
    }

    const valuesToSet = {};
    for (const field of fields) {
      if (typeof req.body[field] !== 'string') {
        return res.status(400).json({ message: `${field} must be a string` });
      }
      valuesToSet[`data.${field}`] = req.body[field].trim();
    }

    const updated = await Contract.findOneAndUpdate(
      { _id: req.params.id, status: 'activated' },
      { $set: valuesToSet },
      { new: true, runValidators: true },
    );
    if (!updated) {
      await deletePaymentHistoryImageFile(normalizedImage);
      return res.status(404).json({ message: 'Contract was not found' });
    }
    if (oldImage) await deletePaymentHistoryImageFile(oldImage);

    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

const PAYMENT_HISTORY_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const PAYMENT_HISTORY_CLOUDINARY_FOLDER = 'Home/installment/History Payment';

function configurePaymentHistoryCloudinary() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) {
    const error = new Error('Cloudinary is not configured for payment history images');
    error.status = 503;
    throw error;
  }
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
}

async function deletePaymentHistoryCloudinaryImage(image) {
  if (!image?.publicId) return;
  configurePaymentHistoryCloudinary();
  const result = await cloudinary.uploader.destroy(image.publicId, {
    resource_type: 'image',
    type: image.deliveryType || (image.url ? 'upload' : 'authenticated'),
    invalidate: true,
  });
  if (!['deleted', 'not_found'].includes(result.result)) {
    throw new Error(`Cloudinary did not delete payment image (${result.result || 'unknown result'})`);
  }
}

function getStoredHistoryImage(contract, target, rowIndex, paymentIndex) {
  if (target === 'disbursement') return contract.disbursement?.historyImage || null;
  const row = contract.paymentSchedule?.rows?.[rowIndex];
  return row?.payments?.[paymentIndex]?.historyImage || null;
}

router.get('/:id/history-image/:imageId', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }
    if (!/^[a-zA-Z0-9_/-]{16,300}$/.test(req.params.imageId) || req.params.imageId.includes('..')) {
      return res.status(400).json({ message: 'Invalid history image id' });
    }

    const contract = await Contract.findById(req.params.id).lean();
    if (!contract) return res.status(404).json({ message: 'Contract was not found' });

    const scheduleRows = contract.paymentSchedule?.rows || [];
    const candidates = [
      contract.disbursement?.historyImage,
      ...scheduleRows.flatMap((row) => (row.payments || []).map((payment) => payment.historyImage)),
    ].filter(Boolean);
    const image = candidates.find((item) => (
      item.id === req.params.imageId || item.publicId === req.params.imageId
    ));
    if (!image?.publicId) return res.status(404).json({ message: 'History image was not found' });

    configurePaymentHistoryCloudinary();
    const imageUrl = cloudinary.url(image.publicId, {
      secure: true,
      sign_url: image.deliveryType === 'authenticated',
      type: image.deliveryType || (image.url ? 'upload' : 'authenticated'),
      resource_type: 'image',
      version: image.version,
      format: image.format,
    });
    const imageResponse = await fetch(imageUrl);
    if (!imageResponse.ok) {
      return res.status(502).json({ message: 'Could not retrieve the payment image from Cloudinary' });
    }
    const imageBuffer = Buffer.from(await imageResponse.arrayBuffer());
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('Vary', 'Origin, Referer, Cookie');
    res.setHeader('Content-Disposition', 'inline');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.type(PAYMENT_HISTORY_IMAGE_MIME_TYPES.has(image.mimeType) ? image.mimeType : 'application/octet-stream');
    return res.send(imageBuffer);
  } catch (error) {
    return next(error);
  }
});

router.post('/:id/history-image/upload', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const { target, rowIndex, paymentIndex, image } = req.body || {};
    if (!['disbursement', 'received'].includes(target)) {
      return res.status(400).json({ message: 'A valid history image target is required' });
    }
    if (!image?.data || typeof image.data !== 'string') {
      return res.status(400).json({ message: 'A valid history image file is required' });
    }
    const mimeType = typeof image.mimeType === 'string' ? image.mimeType.toLowerCase().trim() : '';
    if (!PAYMENT_HISTORY_IMAGE_MIME_TYPES.has(mimeType)) {
      return res.status(400).json({ message: 'Only JPEG, PNG, WebP, and GIF images are supported' });
    }

    const encoded = image.data.replace(/^data:[^;]+;base64,/, '').replace(/\s/g, '');
    if (!encoded || encoded.length > 14 * 1024 * 1024) {
      return res.status(400).json({ message: 'History image is too large' });
    }
    if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) {
      return res.status(400).json({ message: 'History image data is invalid' });
    }
    let buffer;
    try {
      buffer = Buffer.from(encoded, 'base64');
    } catch {
      return res.status(400).json({ message: 'History image data is invalid' });
    }
    if (!buffer.length || buffer.length > 10 * 1024 * 1024) {
      return res.status(400).json({ message: 'History image size must be 10 MB or less' });
    }

    const rowPosition = target === 'received' ? Number(rowIndex) : null;
    const paymentPosition = target === 'received' ? Number(paymentIndex) : null;
    if (target === 'received'
      && (!Number.isInteger(rowPosition) || rowPosition < 0
        || !Number.isInteger(paymentPosition) || paymentPosition < 0)) {
      return res.status(400).json({ message: 'Valid payment row and payment indexes are required' });
    }

    const contract = await Contract.findById(req.params.id).lean();
    if (!contract) return res.status(404).json({ message: 'Contract was not found' });
    const oldImage = getStoredHistoryImage(contract, target, rowPosition, paymentPosition);

    configurePaymentHistoryCloudinary();
    const imageId = randomUUID();
    const cloudinaryAsset = await cloudinary.uploader.upload(
      `data:${mimeType};base64,${buffer.toString('base64')}`,
      {
        folder: PAYMENT_HISTORY_CLOUDINARY_FOLDER,
        public_id: imageId,
        resource_type: 'image',
        type: 'authenticated',
        access_mode: 'authenticated',
        overwrite: false,
        unique_filename: false,
      },
    );
    const normalizedImage = {
      id: imageId,
      publicId: cloudinaryAsset.public_id,
      deliveryType: 'authenticated',
      version: cloudinaryAsset.version,
      format: cloudinaryAsset.format,
      mimeType: cloudinaryAsset.resource_type === 'image'
        ? mimeType
        : 'application/octet-stream',
      name: typeof image.name === 'string' ? image.name.trim().slice(0, 255) : imageId,
      size: buffer.length,
      uploadedAt: new Date().toISOString(),
    };

    let valuesToSet;
    if (target === 'disbursement') {
      valuesToSet = { 'disbursement.historyImage': normalizedImage };
    } else {
      valuesToSet = {
        [`paymentSchedule.rows.${rowPosition}.payments.${paymentPosition}.historyImage`]: normalizedImage,
      };
    }

    const updated = await Contract.findOneAndUpdate(
      { _id: req.params.id },
      { $set: valuesToSet },
      { new: true, runValidators: true },
    );
    if (!updated) {
      await deletePaymentHistoryCloudinaryImage(normalizedImage);
      return res.status(404).json({ message: 'Contract was not found' });
    }

    let cleanupWarning = '';
    if (oldImage?.publicId) {
      try {
        await deletePaymentHistoryCloudinaryImage(oldImage);
      } catch (cleanupError) {
        cleanupWarning = cleanupError.message || 'Could not delete the replaced image from Cloudinary';
      }
    }

    return res.json({ contract: updated, cleanupWarning });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id/history-image', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const { target, rowIndex, paymentIndex } = req.body || {};
    if (!['disbursement', 'received'].includes(target)) {
      return res.status(400).json({ message: 'A valid history image target is required' });
    }
    const rowPosition = target === 'received' ? Number(rowIndex) : null;
    const paymentPosition = target === 'received' ? Number(paymentIndex) : null;
    if (target === 'received'
      && (!Number.isInteger(rowPosition) || rowPosition < 0
        || !Number.isInteger(paymentPosition) || paymentPosition < 0)) {
      return res.status(400).json({ message: 'Valid payment row and payment indexes are required' });
    }

    const contract = await Contract.findById(req.params.id).lean();
    if (!contract) return res.status(404).json({ message: 'Contract was not found' });
    const oldImage = getStoredHistoryImage(contract, target, rowPosition, paymentPosition);
    if (!oldImage) return res.status(404).json({ message: 'History image was not found' });

    let unset;
    if (target === 'disbursement') {
      unset = { 'disbursement.historyImage': '' };
    } else {
      unset = {
        [`paymentSchedule.rows.${rowPosition}.payments.${paymentPosition}.historyImage`]: '',
      };
    }
    const updated = await Contract.findByIdAndUpdate(
      req.params.id,
      { $unset: unset },
      { new: true, runValidators: true },
    );
    if (!updated) return res.status(404).json({ message: 'Contract was not found' });

    await deletePaymentHistoryCloudinaryImage(oldImage);
    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

async function shouldRequireAccountFields(paymentMethodName, contract) {
  if (!paymentMethodName) return true;
  const filter = {
    settingType: 'Payment Method 2',
    name: paymentMethodName,
  };
  const brandId = contract?.data?.brandId;
  if (brandId) {
    filter.$or = [{ brandId }, { brandId: null }, { brandId: { $exists: false } }];
  }
  const setting = await ProductSetting.findOne(filter).select('showAccounts').lean();
  return setting ? setting.showAccounts !== false : true;
}

router.patch('/:id/installments/:month/more', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    if (!Number.isInteger(month) || month < 1) {
      return res.status(400).json({ message: 'Installment month must be a positive whole number' });
    }
    const amount = Number(req.body.amount);
    const submittedReason = typeof req.body.reason === 'string' ? req.body.reason.trim() : '';
    const isNonCompliance = req.body.category === 'nonCompliance'
      || submittedReason.toLowerCase() === 'non-compliance';
    const category = isNonCompliance ? 'nonCompliance' : req.body.category ?? 'systemFee';
    if (!['systemFee', 'nonCompliance'].includes(category)) {
      return res.status(400).json({ message: 'Charge category is invalid' });
    }
    const reason = category === 'nonCompliance'
      ? 'Non-Compliance'
      : requiredText(submittedReason, 'Reason');
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
    if (!Number.isFinite(amount) || amount <= 0 || reason.length > 1000 || comment.length > 1000) {
      return res.status(400).json({ message: 'Charge amount or reason is invalid' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }
    if (contract.paymentSchedule.rows.some((scheduleRow) => (
      (scheduleRow.payments || []).some((payment) => payment.status === 'Pending Paid')
    ))) {
      return res.status(409).json({ message: 'Resolve the pending payment before adding a System Fee' });
    }
    const charge = {
      chargeId: new mongoose.Types.ObjectId().toString(),
      amount: roundMoney(amount),
      reason,
      category,
      ...(comment ? { comment } : {}),
      recordedAt: new Date(),
    };
    const rows = contract.paymentSchedule.rows.map((scheduleRow, index) => {
      if (index !== rowIndex) return scheduleRow;
      const otherCharges = [
        ...(Array.isArray(scheduleRow.otherCharges) ? scheduleRow.otherCharges : []),
        charge,
      ];
      const baseDue = Number(scheduleRow.principal || 0) + Number(scheduleRow.interest || 0);
      const penaltyDue = Number(scheduleRow.penalty) || 0;
      return {
        ...scheduleRow,
        otherCharges,
        totalDue: roundMoney(baseDue + penaltyDue + getOtherChargesTotal({ otherCharges })),
      };
    });
    const scheduleTotalDue = contract.paymentSchedule.totalDue == null
      ? contract.paymentSchedule.rows.reduce((total, scheduleRow) => (
        total
        + Number(scheduleRow.principal || 0)
        + Number(scheduleRow.interest || 0)
        + (Number(scheduleRow.penalty) || 0)
        + getOtherChargesTotal(scheduleRow)
      ), 0)
      : Number(contract.paymentSchedule.totalDue);
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      {
        $set: {
          'paymentSchedule.rows': rows,
          'paymentSchedule.totalDue': roundMoney(scheduleTotalDue + charge.amount),
        },
      },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
    }

    return res.json({ contract: updated, charge });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/:month/payment', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    if (!Number.isInteger(month) || month < 1) {
      return res.status(400).json({ message: 'Installment month must be a positive whole number' });
    }

    const orReceipt = requiredText(req.body.orReceipt, 'OR.Receipt');
    const paymentMethod = requiredText(req.body.paymentMethod, 'Payment account');
    const submittedBy = requiredText(req.body.submittedBy, 'Submit by');
    const date = requiredText(req.body.date, 'Payment date');
    const time = requiredText(req.body.time, 'Payment time');
    const validPaymentTime = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|(?:0?[1-9]|1[0-2]):[0-5]\d (?:AM|PM))$/.test(time);
    if (!isValidScheduleDate(date) || !validPaymentTime) {
      return res.status(400).json({ message: 'Payment date or time is invalid' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const showAccountFields = await shouldRequireAccountFields(paymentMethod, contract);
    const fromAccount = showAccountFields ? requiredText(req.body.fromAccount, 'From account') : '';
    const toAccount = showAccountFields ? requiredText(req.body.toAccount, 'To account') : '';
    const subBrand = await getSubBrandForContract(contract);
    const receiptSettings = getIdentifierSettings(subBrand, 'orReceipt', date);
    if (!isConfiguredIdentifier(orReceipt, receiptSettings)) {
      return res.status(400).json({ message: `OR.Receipt must use the configured format ${identifierExample(receiptSettings)}` });
    }
    if (contract.paymentSchedule.rows.some((scheduleRow) => (
      (scheduleRow.payments || []).some((payment) => payment.kind === 'payoff' && payment.status === 'Pending Paid')
    ))) {
      return res.status(409).json({ message: 'A payoff payment is pending confirmation' });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }

    const row = contract.paymentSchedule.rows[rowIndex];
    if ((row.payments || []).some((payment) => payment.status === 'Pending Paid')) {
      return res.status(409).json({ message: 'This installment already has a pending payment' });
    }

    const principal = Number(row.principal);
    const interest = Number(row.interest);
    const customerPaid = Number(row.customerPaid) || 0;
    const otherPaid = Number(row.otherPaid) || 0;
    const otherDue = getOtherChargesTotal(row);
    if (!Number.isFinite(principal) || !Number.isFinite(interest) || principal < 0 || interest < 0) {
      return res.status(400).json({ message: 'Installment amounts are invalid' });
    }
    const corePaid = Math.max(0, customerPaid - otherPaid);
    const penaltyDays = principal + interest > corePaid ? getInstallmentPenaltyDays(row) : 0;
    const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);
    const penaltyAmount = roundMoney(penaltyDays * dailyPenaltyAmount);
    const totalDue = roundMoney(principal + interest + penaltyAmount + otherDue);
    const paymentAmount = roundMoney(totalDue - customerPaid);
    if (paymentAmount <= 0) {
      return res.status(409).json({ message: 'This installment has no outstanding balance' });
    }

    const duplicateReceipt = await Contract.exists({
      $or: [
        { 'paymentSchedule.rows.payments.orReceipt': orReceipt },
        { 'redemption.otherPayments.orReceipt': orReceipt },
      ],
    });
    if (duplicateReceipt) {
      return res.status(409).json({ message: 'OR.Receipt number is already in use' });
    }

    const payment = {
      orReceipt,
      paymentAmount,
      otherAmount: roundMoney(Math.max(0, otherDue - otherPaid)),
      otherReason: getOtherChargesReason(row),
      systemFeeAmount: roundMoney(Math.max(0, otherDue - otherPaid)),
      systemFeeReason: getOtherChargesReason(row),
      penaltyDays,
      penaltyAmount,
      paymentMethod,
      fromAccount,
      toAccount,
      submittedBy,
      reference: typeof req.body.reference === 'string' ? req.body.reference.trim() : '',
      remark: typeof req.body.remark === 'string' ? req.body.remark.trim() : '',
      comment: typeof req.body.comment === 'string' ? req.body.comment.trim() : '',
      date,
      time,
      status: 'Pending Paid',
      recordedAt: new Date(),
    };
    const rows = contract.paymentSchedule.rows.map((scheduleRow, index) => (
      index === rowIndex
        ? { ...scheduleRow, payments: [...(scheduleRow.payments || []), payment] }
        : scheduleRow
    ));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      { $set: { 'paymentSchedule.rows': rows } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/:month/penalty', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    if (!Number.isInteger(month) || month < 1) {
      return res.status(400).json({ message: 'Installment month must be a positive whole number' });
    }

    const orReceipt = requiredText(req.body.orReceipt, 'OR.Receipt');
    const paymentMethod = requiredText(req.body.paymentMethod || req.body.payBy, 'Payment Method');
    const amount = Number(req.body.amount);
    const payDate = requiredText(req.body.payDate, 'Pay date');
    const payTime = typeof req.body.payTime === 'string' && req.body.payTime.trim()
      ? req.body.payTime.trim()
      : (typeof req.body.time === 'string' ? req.body.time.trim() : '');
    const submittedBy = requiredText(req.body.submittedBy || req.body.payBy || req.body.paymentMethod, 'Submit by');
    const comment = typeof req.body.comment === 'string' ? req.body.comment.trim() : '';
    const reference = typeof req.body.reference === 'string' ? req.body.reference.trim() : '';
    if (!Number.isFinite(amount) || amount <= 0 || !isValidScheduleDate(payDate)) {
      return res.status(400).json({ message: 'Penalty amount or pay date is invalid' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const showAccountFields = await shouldRequireAccountFields(paymentMethod, contract);
    const fromAccount = showAccountFields ? requiredText(req.body.fromAccount, 'From account') : '';
    const toAccount = showAccountFields ? requiredText(req.body.toAccount, 'To account') : '';
    const subBrand = await getSubBrandForContract(contract);
    const receiptSettings = getIdentifierSettings(subBrand, 'orReceipt', payDate);
    if (!isConfiguredIdentifier(orReceipt, receiptSettings)) {
      return res.status(400).json({ message: `OR.Receipt must use the configured format ${identifierExample(receiptSettings)}` });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }

    const row = contract.paymentSchedule.rows[rowIndex];
    if ((row.payments || []).some((payment) => payment.status === 'Pending Paid')) {
      return res.status(409).json({ message: 'This installment already has a pending payment' });
    }

    const duplicateReceipt = await Contract.exists({
      $or: [
        { 'paymentSchedule.rows.payments.orReceipt': orReceipt },
        { 'redemption.otherPayments.orReceipt': orReceipt },
      ],
    });
    if (duplicateReceipt) {
      return res.status(409).json({ message: 'OR.Receipt number is already in use' });
    }

    const allExistingPenalties = contract.paymentSchedule.rows.flatMap((r) => (
      (r.payments || []).filter((p) => p.kind === 'penalty')
    ));
    const nonComplianceCount = allExistingPenalties.length + 1;
    const paymentType = `Non-Compliance-${nonComplianceCount}`;

    const payment = {
      paymentId: new mongoose.Types.ObjectId().toString(),
      kind: 'penalty',
      paymentType,
      orReceipt,
      paymentAmount: roundMoney(amount),
      paymentMethod,
      submittedBy,
      comment,
      reference,
      date: payDate,
      time: payTime,
      remark: typeof req.body.remark === 'string' ? req.body.remark.trim() : '',
      fromAccount,
      toAccount,
      status: 'Pending Paid',
      recordedAt: new Date(),
    };
    const rows = contract.paymentSchedule.rows.map((scheduleRow, index) => (
      index === rowIndex
        ? { ...scheduleRow, payments: [...(scheduleRow.payments || []), payment] }
        : scheduleRow
    ));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      { $set: { 'paymentSchedule.rows': rows } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/payoff', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const requestedSystemFeeAmount = req.body.systemFeeAmount === undefined
      ? 0
      : Number(req.body.systemFeeAmount);
    if (!Number.isFinite(requestedSystemFeeAmount) || requestedSystemFeeAmount < 0) {
      return res.status(400).json({ message: 'System Fee amount must be a non-negative number' });
    }
    const systemFeeAmount = roundMoney(requestedSystemFeeAmount);

    const orReceipt = requiredText(req.body.orReceipt, 'OR.Receipt');
    const paymentMethod = requiredText(req.body.paymentMethod, 'Payment account');
    const submittedBy = requiredText(req.body.submittedBy, 'Submit by');
    const date = requiredText(req.body.date, 'Payment date');
    const time = requiredText(req.body.time, 'Payment time');
    const validPaymentTime = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|(?:0?[1-9]|1[0-2]):[0-5]\d (?:AM|PM))$/.test(time);
    if (!isValidScheduleDate(date) || !validPaymentTime) {
      return res.status(400).json({ message: 'Payment date or time is invalid' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const showAccountFields = await shouldRequireAccountFields(paymentMethod, contract);
    const fromAccount = showAccountFields ? requiredText(req.body.fromAccount, 'From account') : '';
    const toAccount = showAccountFields ? requiredText(req.body.toAccount, 'To account') : '';
    const subBrand = await getSubBrandForContract(contract);
    const receiptSettings = getIdentifierSettings(subBrand, 'orReceipt', date);
    if (!isConfiguredIdentifier(orReceipt, receiptSettings)) {
      return res.status(400).json({ message: `OR.Receipt must use the configured format ${identifierExample(receiptSettings)}` });
    }
    const rows = contract.paymentSchedule.rows;
    if (rows.some((row) => (row.payments || []).some((payment) => payment.status === 'Pending Paid'))) {
      return res.status(409).json({ message: 'Confirm or resolve pending installment payments before paying off' });
    }
    const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);

    const installmentAllocations = rows.map((row, index) => {
      const principal = Number(row.principal);
      const interest = Number(row.interest);
      const customerPaid = Number(row.customerPaid) || 0;
      const otherPaid = Number(row.otherPaid) || 0;
      const corePaid = Math.max(0, customerPaid - otherPaid);
      const otherAmount = Math.max(0, getOtherChargesTotal(row) - otherPaid);
      if (!Number.isFinite(principal) || !Number.isFinite(interest) || principal < 0 || interest < 0) {
        const error = new Error(`Month ${index + 1} installment amounts are invalid`);
        error.status = 400;
        throw error;
      }
      const penalty = principal + interest > corePaid
        ? roundMoney(getInstallmentPenaltyDays(row) * dailyPenaltyAmount)
        : 0;
      const amount = roundMoney(Math.max(0, principal + interest + penalty - corePaid) + otherAmount);
      return amount > 0
        ? { month: Number(row.month || index + 1), amount, otherAmount }
        : null;
    }).filter(Boolean);
    const allocations = addSystemFeeToPayoffAllocations(installmentAllocations, systemFeeAmount);
    const paymentAmount = roundMoney(allocations.reduce((total, allocation) => total + allocation.amount, 0));
    if (paymentAmount <= 0 || !allocations.length) {
      return res.status(409).json({ message: 'This contract has no outstanding balance to pay off' });
    }

    const duplicateReceipt = await Contract.exists({
      $or: [
        { 'paymentSchedule.rows.payments.orReceipt': orReceipt },
        { 'redemption.otherPayments.orReceipt': orReceipt },
      ],
    });
    if (duplicateReceipt) {
      return res.status(409).json({ message: 'OR.Receipt number is already in use' });
    }

    const payment = {
      kind: 'payoff',
      orReceipt,
      paymentAmount,
      otherAmount: roundMoney(allocations.reduce((total, allocation) => total + allocation.otherAmount, 0)),
      otherReason: rows
        .map((row) => getOtherChargesReason(row))
        .filter(Boolean)
        .concat(systemFeeAmount > 0 ? ['Payoff System Fee'] : [])
        .join('; '),
      systemFeeAmount: roundMoney(allocations.reduce((total, allocation) => total + allocation.otherAmount, 0)),
      systemFeeReason: rows
        .map((row) => getOtherChargesReason(row))
        .filter(Boolean)
        .concat(systemFeeAmount > 0 ? ['Payoff System Fee'] : [])
        .join('; '),
      allocations,
      paymentMethod,
      fromAccount,
      toAccount,
      submittedBy,
      reference: typeof req.body.reference === 'string' ? req.body.reference.trim() : '',
      remark: typeof req.body.remark === 'string' ? req.body.remark.trim() : '',
      comment: typeof req.body.comment === 'string' ? req.body.comment.trim() : '',
      date,
      time,
      status: 'Pending Paid',
      recordedAt: new Date(),
    };
    const firstMonth = allocations[0].month;
    const rowsWithPayment = rows.map((row, index) => (
      Number(row.month || index + 1) === firstMonth
        ? { ...row, payments: [...(row.payments || []), payment] }
        : row
    ));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      { $set: { 'paymentSchedule.rows': rowsWithPayment } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/:month/payment/check', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    if (!Number.isInteger(month) || month < 1) {
      return res.status(400).json({ message: 'Installment month must be a positive whole number' });
    }

    const submittedBy = requiredText(req.body.submittedBy, 'Submit by');
    const checkedBy = requiredText(req.body.checkedBy, 'Checked by');
    const checkedDate = requiredText(req.body.checkedDate, 'Check date');
    const checkedTime = requiredText(req.body.checkedTime, 'Check time');
    const validCheckTime = /^(?:(?:[01]\d|2[0-3]):[0-5]\d|(?:0?[1-9]|1[0-2]):[0-5]\d (?:AM|PM))$/.test(checkedTime);
    if (!isValidScheduleDate(checkedDate) || !validCheckTime) {
      return res.status(400).json({ message: 'Check date or time is invalid' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }

    const row = contract.paymentSchedule.rows[rowIndex];
    const payments = row.payments || [];
    const paymentIndex = payments.findIndex((payment) => payment.status === 'Pending Paid');
    if (paymentIndex < 0) {
      return res.status(409).json({ message: 'No pending payment was found for this installment' });
    }
    const dateTimeError = validatePaymentCheckDateTime({
      payment: payments[paymentIndex],
      checkedDate,
      checkedTime,
    });
    if (dateTimeError) return res.status(400).json({ message: dateTimeError });

    const reference = typeof req.body.reference === 'string' && req.body.reference.trim()
      ? req.body.reference.trim()
      : (payments[paymentIndex].reference || (
        payments[paymentIndex].kind === 'penalty' ? '' : payments[paymentIndex].comment || '—'
      ));
    const remark = typeof req.body.remark === 'string'
      ? req.body.remark.trim()
      : (payments[paymentIndex].remark || '');

    const paymentAmount = Number(payments[paymentIndex].paymentAmount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
      return res.status(409).json({ message: 'The pending payment amount is invalid' });
    }

    let paymentType = payments[paymentIndex].paymentType;
    if (!paymentType && payments[paymentIndex].kind === 'penalty') {
      const allExistingPenalties = contract.paymentSchedule.rows.flatMap((r) => (
        (r.payments || []).filter((p) => p.kind === 'penalty')
      )).sort((a, b) => new Date(a.recordedAt || a.date || 0) - new Date(b.recordedAt || b.date || 0));
      const idx = allExistingPenalties.findIndex((p) => p.paymentId === payments[paymentIndex].paymentId || p.orReceipt === payments[paymentIndex].orReceipt);
      paymentType = `Non-Compliance-${idx >= 0 ? idx + 1 : 1}`;
    }

    const payment = {
      ...payments[paymentIndex],
      status: 'Paid',
      submittedBy,
      checkedBy,
      reference,
      remark,
      ...(paymentType ? { paymentType } : {}),
      checkedDate,
      checkedTime,
      checkedAt: new Date(),
    };
    const updatedPayments = payments.map((item, index) => (index === paymentIndex ? payment : item));
    let rows;
    if (payments[paymentIndex].kind === 'payoff') {
      const allocations = payments[paymentIndex].allocations;
      if (!Array.isArray(allocations) || !allocations.length) {
        return res.status(409).json({ message: 'The payoff allocation is invalid' });
      }
      const allocationByMonth = new Map(allocations.map((allocation) => [
        Number(allocation.month),
        allocation,
      ]));
      const allocatedTotal = Array.from(allocationByMonth.values())
        .reduce((total, allocation) => total + Number(allocation.amount), 0);
      if (allocationByMonth.size !== allocations.length
        || Array.from(allocationByMonth.values()).some((allocation) => (
          !Number.isFinite(Number(allocation.amount))
          || Number(allocation.amount) <= 0
          || !Number.isFinite(Number(allocation.otherAmount || 0))
          || Number(allocation.otherAmount || 0) < 0
          || Number(allocation.otherAmount || 0) > Number(allocation.amount)
        ))
        || Math.abs(allocatedTotal - paymentAmount) > 0.005) {
        return res.status(409).json({ message: 'The payoff allocation is invalid' });
      }
      rows = contract.paymentSchedule.rows.map((scheduleRow, index) => {
        const monthNumber = Number(scheduleRow.month || index + 1);
        const allocation = allocationByMonth.get(monthNumber);
        const allocatedAmount = Number(allocation?.amount) || 0;
        if (allocation && !allocationByMonth.delete(monthNumber)) {
          return scheduleRow;
        }
        return {
          ...scheduleRow,
          ...(allocatedAmount ? {
            customerPaid: roundMoney((Number(scheduleRow.customerPaid) || 0) + allocatedAmount),
            otherPaid: roundMoney((Number(scheduleRow.otherPaid) || 0) + (Number(allocation.otherAmount) || 0)),
            paidDate: payment.date,
          } : {}),
          ...(index === rowIndex ? { payments: updatedPayments } : {}),
        };
      });
      if (allocationByMonth.size) {
        return res.status(409).json({ message: 'The payoff allocation refers to an unknown installment' });
      }
    } else if (payments[paymentIndex].kind === 'penalty') {
      rows = contract.paymentSchedule.rows.map((scheduleRow, index) => (
        index === rowIndex ? { ...scheduleRow, payments: updatedPayments } : scheduleRow
      ));
    } else {
      rows = contract.paymentSchedule.rows.map((scheduleRow, index) => (
        index === rowIndex
          ? {
            ...scheduleRow,
            customerPaid: roundMoney((Number(scheduleRow.customerPaid) || 0) + paymentAmount),
            otherPaid: roundMoney((Number(scheduleRow.otherPaid) || 0) + (Number(payment.otherAmount) || 0)),
            paidDate: payment.date,
            payments: updatedPayments,
          }
          : scheduleRow
      ));
    }
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      { $set: { 'paymentSchedule.rows': rows } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while checking; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/:month/payment/reject', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    if (!Number.isInteger(month) || month < 1) {
      return res.status(400).json({ message: 'Installment month must be a positive whole number' });
    }

    const rejectedBy = requiredText(req.body.rejectedBy, 'Rejected by');
    const rejectionComment = requiredText(req.body.comment, 'Comment');
    const paymentId = typeof req.body.paymentId === 'string' ? req.body.paymentId.trim() : '';
    const orReceipt = typeof req.body.orReceipt === 'string' ? req.body.orReceipt.trim() : '';
    if (rejectionComment.length > 1000) {
      return res.status(400).json({ message: 'Comment must be 1000 characters or fewer' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }

    const row = contract.paymentSchedule.rows[rowIndex];
    const payments = row.payments || [];
    const pendingPaymentIndexes = payments.reduce((indexes, payment, index) => {
      if (payment.status !== 'Pending Paid') return indexes;
      if (paymentId && payment.paymentId !== paymentId) return indexes;
      if (!paymentId && orReceipt && payment.orReceipt !== orReceipt) return indexes;
      indexes.push(index);
      return indexes;
    }, []);
    if (pendingPaymentIndexes.length !== 1) {
      return res.status(409).json({
        message: pendingPaymentIndexes.length
          ? 'The pending payment could not be uniquely identified'
          : 'No pending payment was found for this installment',
      });
    }
    const [paymentIndex] = pendingPaymentIndexes;

    const payment = {
      ...payments[paymentIndex],
      status: 'Rejected',
      orReceipt: '',
      rejectedBy,
      rejectionComment,
      rejectedAt: new Date(),
    };
    const updatedPayments = payments.map((item, index) => (index === paymentIndex ? payment : item));
    const rows = contract.paymentSchedule.rows.map((scheduleRow, index) => (
      index === rowIndex ? { ...scheduleRow, payments: updatedPayments } : scheduleRow
    ));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      { $set: { 'paymentSchedule.rows': rows } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while rejecting the payment; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/redeem-more/:paymentId/check', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const submittedBy = requiredText(req.body.submittedBy, 'Submit by');
    const checkedBy = requiredText(req.body.checkedBy, 'Checked by');
    const checkedDate = requiredText(req.body.checkedDate, 'Check date');
    const checkedTime = requiredText(req.body.checkedTime, 'Check time');
    const reference = typeof req.body.reference === 'string' ? req.body.reference.trim() : '';
    const remark = typeof req.body.remark === 'string' ? req.body.remark.trim() : '';
    if (!isValidScheduleDate(checkedDate) || !/^\d{2}:\d{2}(?::\d{2})?$/.test(checkedTime)) {
      return res.status(400).json({ message: 'Check date or time is invalid' });
    }
    if (reference.length > 1000 || remark.length > 1000) {
      return res.status(400).json({ message: 'Reference and remark must be 1000 characters or fewer' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'redeemed' }).lean();
    const payments = contract?.redemption?.otherPayments || [];
    const paymentIndex = payments.findIndex((payment) => (
      payment.paymentId === req.params.paymentId && payment.status === 'Pending Paid'
    ));
    if (paymentIndex < 0) {
      return res.status(409).json({ message: 'No pending System Fee payment was found' });
    }
    const dateTimeError = validatePaymentCheckDateTime({
      payment: payments[paymentIndex],
      checkedDate,
      checkedTime,
    });
    if (dateTimeError) {
      return res.status(400).json({ message: dateTimeError });
    }

    const payment = {
      ...payments[paymentIndex],
      status: 'Paid',
      submittedBy,
      checkedBy,
      checkedDate,
      checkedTime,
      checkedAt: new Date(),
      reference: reference || payments[paymentIndex].otherReason || '',
      remark,
    };
    const updatedPayments = payments.map((item, index) => (index === paymentIndex ? payment : item));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'redeemed', updatedAt: contract.updatedAt },
      { $set: { 'redemption.otherPayments': updatedPayments } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while checking; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/redeem-more/:paymentId/reject', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const rejectedBy = requiredText(req.body.rejectedBy, 'Rejected by');
    const rejectionComment = requiredText(req.body.comment, 'Comment');
    if (rejectionComment.length > 1000) {
      return res.status(400).json({ message: 'Comment must be 1000 characters or fewer' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'redeemed' }).lean();
    const payments = contract?.redemption?.otherPayments || [];
    const paymentIndex = payments.findIndex((payment) => (
      payment.paymentId === req.params.paymentId && payment.status === 'Pending Paid'
    ));
    if (paymentIndex < 0) {
      return res.status(409).json({ message: 'No pending System Fee payment was found' });
    }

    const payment = {
      ...payments[paymentIndex],
      status: 'Rejected',
      orReceipt: '',
      rejectedBy,
      rejectionComment,
      rejectedAt: new Date(),
    };
    const updatedPayments = payments.map((item, index) => (index === paymentIndex ? payment : item));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'redeemed', updatedAt: contract.updatedAt },
      { $set: { 'redemption.otherPayments': updatedPayments } },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while rejecting the payment; refresh and try again' });
    }

    return res.json({ contract: updated, payment });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/installments/:month/waive-penalty', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const month = Number(req.params.month);
    const daysToWaive = Number(req.body.days);
    if (!Number.isInteger(month) || month < 1 || !Number.isInteger(daysToWaive) || daysToWaive < 1) {
      return res.status(400).json({ message: 'Month and penalty days must be positive whole numbers' });
    }

    const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
    if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
      return res.status(409).json({ message: 'An activated payment schedule is required' });
    }
    const rowIndex = contract.paymentSchedule.rows.findIndex((row, index) => Number(row.month || index + 1) === month);
    if (rowIndex < 0) {
      return res.status(404).json({ message: 'Installment month was not found' });
    }

    const row = contract.paymentSchedule.rows[rowIndex];
    if ((row.payments || []).some((payment) => payment.status === 'Pending Paid')) {
      return res.status(409).json({ message: 'Penalty cannot be changed while a payment is pending' });
    }
    const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);
    const customerPaid = Number(row.customerPaid) || 0;
    const corePaid = Math.max(0, customerPaid - (Number(row.otherPaid) || 0));
    const baseAmount = Number(row.principal) + Number(row.interest);
    const currentPenaltyDays = getInstallmentPenaltyDays(row);
    if (corePaid >= baseAmount + roundMoney(currentPenaltyDays * dailyPenaltyAmount)) {
      return res.status(409).json({ message: 'A paid installment cannot have its penalty changed' });
    }

    if (daysToWaive > currentPenaltyDays) {
      return res.status(400).json({ message: 'Cannot waive more penalty days than are currently due' });
    }
    const penaltyDays = currentPenaltyDays - daysToWaive;
    const rows = contract.paymentSchedule.rows.map((scheduleRow, index) => {
      const currentRowPenaltyDays = index === rowIndex ? penaltyDays : getInstallmentPenaltyDays(scheduleRow);
      const penalty = roundMoney(currentRowPenaltyDays * dailyPenaltyAmount);
      return {
        ...scheduleRow,
        ...(index === rowIndex ? {
          penaltyDays,
          penaltyWaivedDays: (Number(scheduleRow.penaltyWaivedDays) || 0) + daysToWaive,
        } : { penaltyDays: currentRowPenaltyDays }),
        penalty,
        totalDue: roundMoney(
          Number(scheduleRow.principal)
          + Number(scheduleRow.interest)
          + penalty
          + getOtherChargesTotal(scheduleRow),
        ),
      };
    });
    const totalPenalty = roundMoney(rows.reduce((total, scheduleRow) => total + (Number(scheduleRow.penalty) || 0), 0));
    const totalDue = roundMoney(rows.reduce((total, scheduleRow) => (
      total
      + Number(scheduleRow.principal || 0)
      + Number(scheduleRow.interest || 0)
      + (Number(scheduleRow.penalty) || 0)
      + getOtherChargesTotal(scheduleRow)
    ), 0));
    const updated = await Contract.findOneAndUpdate(
      { _id: contract._id, status: 'activated', updatedAt: contract.updatedAt },
      {
        $set: {
          'paymentSchedule.rows': rows,
          'paymentSchedule.totalPenalty': totalPenalty,
          'paymentSchedule.totalDue': totalDue,
        },
      },
      { new: true, runValidators: true },
    );
    if (!updated) {
      return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
    }

    return res.json({ contract: updated });
  } catch (error) {
    return next(error);
  }
});

router.patch('/:id/actions', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ message: 'Invalid contract id' });
    }

    const { action, ...details } = req.body;
    let updated;

    if (action === 'submit') {
      const createBy = requiredText(details.createBy, 'Create By');
      const executedBy = requiredText(details.executedBy, 'Signed By');
      const registrations = details.registrationsBy || details.registrations || '';
      if (details.data !== undefined && (
        !details.data || typeof details.data !== 'object' || Array.isArray(details.data)
      )) {
        return res.status(400).json({ message: 'Contract data must be an object' });
      }

      const fieldsToSet = {
        status: 'ceo_pending',
        ceoStatus: 'Pending Approve',
        createBy,
        executedBy,
        registrations,
        deviceStatus: 'Unenrole',
        accountingStatus: 'Pending Disburse',
        'pageEnteredAt.approval': new Date(),
        ...(details.data ? { data: details.data } : {}),
        ...(details.date ? { registrationDate: { date: details.date, time: details.time || '' } } : {}),
      };
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: { $in: ['applicant', 'ceo_pending', 'ceo_approved'] } },
        {
          $set: fieldsToSet,
          $unset: {
            approval: 1,
            enrollment: 1,
            disbursement: 1,
            contractNumber: 1,
            paymentMethod2: 1,
            enroleBy: 1,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'cancel') {
      const officerName = requiredText(details.officerName, 'Cancelled by');
      const cancellation = {
        officerName,
        comment: details.comment || '',
        date: details.date || new Date(),
        time: details.time || '',
      };
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'device_enroled' },
        {
          $set: {
            status: 'cancelled',
            ceoStatus: 'Cancelled',
            accountingStatus: 'Cancelled',
            cancellation: { ...cancellation, sourceStage: 'accounting' },
            'pageEnteredAt.reject': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
      if (!updated) {
        updated = await Contract.findOneAndUpdate(
          { _id: req.params.id, status: 'applicant' },
          {
            $set: {
              status: 'cancelled',
              ceoStatus: 'Cancelled',
              accountingStatus: 'Cancelled',
              cancellation: { ...cancellation, sourceStage: 'applicant' },
              'pageEnteredAt.reject': new Date(),
            },
          },
          { new: true, runValidators: true },
        );
      }
    } else if (action === 'failed') {
      const officerName = requiredText(details.officerName, 'Officer name');
      const comment = requiredText(details.comment, 'Failure reason');
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'ceo_approved' },
        {
          $set: {
            status: 'failed_enrole',
            deviceStatus: 'Failed',
            enrollment: {
              officerName,
              comment,
              date: details.date || new Date(),
              time: details.time || '',
            },
            'pageEnteredAt.reject': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'approve' || action === 'reject') {
      const officerName = requiredText(details.officerName, 'Officer name');
      if (action === 'reject') requiredText(details.comment, 'Rejection reason');
      if (action === 'approve') {
        const currentContract = await Contract.findOne({
          _id: req.params.id,
          status: 'ceo_pending',
        }).select('createdAt registrationDate').lean();
        if (!currentContract) {
          return res.status(409).json({ message: 'This contract is no longer waiting for CEO approval' });
        }
        const dateError = validateContractActionDates({
          action,
          date: details.date,
          time: details.time,
          contract: currentContract,
        });
        if (dateError) return res.status(400).json({ message: dateError });
      }
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'ceo_pending' },
        {
          $set: {
            status: action === 'approve' ? 'ceo_approved' : 'rejected',
            ceoStatus: action === 'approve' ? 'Approved' : 'Rejected',
            approval: {
              action,
              officerName,
              date: details.date || new Date(),
              time: details.time || '',
              comment: details.comment || '',
            },
            ...(action === 'reject' ? { 'pageEnteredAt.reject': new Date() } : {}),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'enrole') {
      const officerName = requiredText(details.officerName, 'Officer name');
      const imeiInput = requiredText(details.imei, 'IMEI');
      const imeiDigits = imeiInput.replace(/\s/g, '');
      if (!/^[\d\s]+$/.test(imeiInput) || !/^\d{15}$/.test(imeiDigits)) {
        return res.status(400).json({ message: 'IMEI must contain exactly 15 digits' });
      }
      const currentContract = await Contract.findOne({
        _id: req.params.id,
        status: 'ceo_approved',
      }).select('approval').lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'This contract is no longer waiting for device enrolment' });
      }
      const dateError = validateContractActionDates({
        action,
        date: details.date,
        contract: currentContract,
      });
      if (dateError) return res.status(400).json({ message: dateError });
      const imei = `${imeiDigits.slice(0, 2)} ${imeiDigits.slice(2, 8)} ${imeiDigits.slice(8, 14)} ${imeiDigits.slice(14)}`;
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'ceo_approved' },
        {
          $set: {
            status: 'device_enroled',
            deviceStatus: 'Enroled',
            enroleBy: officerName,
            'data.imei': imei,
            enrollment: {
              officerName,
              imei,
              date: details.date || new Date(),
              time: details.time || '',
            },
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'disburse') {
      const officerName = requiredText(details.officerName, 'Officer name');
      const amount = requiredText(details.amount, 'Amount');
      let paymentMethod2Setting = null;
      if (details.paymentMethod2SettingId) {
        if (!mongoose.isValidObjectId(details.paymentMethod2SettingId)) {
          return res.status(400).json({ message: 'Invalid Payment Method 2 setting' });
        }
        paymentMethod2Setting = await ProductSetting.findOne({
          _id: details.paymentMethod2SettingId,
          settingType: 'Payment Method 2',
        }).select('name showAccounts');
        if (!paymentMethod2Setting) {
          return res.status(400).json({ message: 'Selected Payment Method 2 was not found' });
        }
      }
      const showAccountFields = paymentMethod2Setting ? paymentMethod2Setting.showAccounts !== false : true;
      const fromAccount = showAccountFields ? requiredText(details.fromAccount, 'From account') : '';
      const toAccount = showAccountFields ? requiredText(details.toAccount, 'To account') : '';
      const referent = details.referent || '';
      const dvReceipt = requiredText(details.dvReceipt, 'DV.Receipt');
      const remark = details.remark || '';
      const paymentMethod2 = paymentMethod2Setting?.name || details.paymentMethod2 || details.bankAccount || fromAccount;

      const currentContract = await Contract.findOne({ _id: req.params.id, status: 'device_enroled' }).lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'A device-enrolled contract is required before disbursement' });
      }
      const dateError = validateContractActionDates({
        action,
        date: details.date,
        time: details.time,
        contract: currentContract,
      });
      if (dateError) return res.status(400).json({ message: dateError });
      const subBrand = await getSubBrandForContract(currentContract);
      const receiptSettings = getIdentifierSettings(subBrand, 'dvReceipt', details.date);
      if (!isConfiguredIdentifier(dvReceipt, receiptSettings)) {
        return res.status(400).json({ message: `DV.Receipt must use the configured format ${identifierExample(receiptSettings)}` });
      }
      const duplicateReceipt = await Contract.exists({
        'disbursement.dvReceipt': dvReceipt,
        _id: { $ne: req.params.id },
      });
      if (duplicateReceipt) {
        return res.status(409).json({ message: 'DV.Receipt number is already in use' });
      }

      const contractNumber = await getNextContractIdentifier(currentContract);

      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'device_enroled' },
        {
          $set: {
            status: 'pending_schedule',
            accountingStatus: 'Disbursed',
            contractNumber,
            paymentMethod2,
            disbursement: {
              officerName,
              amount,
              fromAccount,
              toAccount,
              referent,
              dvReceipt,
              recordedAt: new Date(),
              remark,
              paymentMethod2,
              bankAccount: paymentMethod2,
              date: details.date || new Date(),
              time: details.time || '',
            },
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'setSchedule') {
      const overrideFields = ['amount', 'interestRate', 'principalInstallmentRate'];
      const hasScheduleOverrides = overrideFields.some((field) => Object.prototype.hasOwnProperty.call(details, field));
      if (hasScheduleOverrides && !req.isSuperAdmin) {
        return res.status(403).json({ message: 'Only the SuperAdmin can override payment schedule amounts and rates' });
      }

      const contract = await Contract.findOne({
        _id: req.params.id,
        status: 'pending_schedule',
      }).lean();
      if (!contract) {
        return res.status(409).json({ message: 'Only paid contracts awaiting a schedule can be scheduled' });
      }

      const amountText = String(contract.disbursement?.amount ?? '').replace(/[^0-9.-]/g, '');
      const amount = hasScheduleOverrides
        ? parseScheduleNumber(details.amount, 'Amount')
        : parseScheduleNumber(amountText, 'Amount');
      if (amount <= 0) {
        return res.status(400).json({ message: 'Amount must be greater than zero' });
      }
      const paymentMethod = String(contract.data?.paymentMethod1 || contract.data?.paymentMethod || '')
        .toLowerCase()
        .replace(/[\s_-]/g, '');
      if (paymentMethod !== 'fixedinstallment') {
        return res.status(400).json({ message: 'Payment schedules are currently supported only for Fixed Installment' });
      }
      const termMatch = String(contract.data?.termPeriods || contract.data?.term || '').match(/\d+/);
      const termPeriods = termMatch ? Number(termMatch[0]) : 0;
      const frequencyCode = contract.data?.frequencyCode || 'Month';
      if (!Number.isSafeInteger(termPeriods) || termPeriods < 1 || termPeriods > 600) {
        return res.status(400).json({ message: 'Contract term must be between 1 and 600 periods' });
      }
      if (!['Day', 'Week', 'Month', 'Year'].includes(frequencyCode)) {
        return res.status(400).json({ message: 'Contract frequency must be Day, Week, Month, or Year' });
      }
      const interestRate = hasScheduleOverrides
        ? parseScheduleNumber(details.interestRate, 'Interest Rate')
        : parseScheduleNumber(contract.data?.interestRate, 'Interest Rate');
      const principalInstallmentRate = hasScheduleOverrides
        ? parseScheduleNumber(details.principalInstallmentRate, 'Principal Installment')
        : parseScheduleNumber(contract.data?.principal, 'Principal Installment');
      if (!Array.isArray(details.rows) || details.rows.length !== termPeriods) {
        return res.status(400).json({ message: `Schedule must contain exactly ${termPeriods} ${frequencyCode} periods` });
      }
      const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);

      const rows = details.rows.map((row, index) => {
        if (!row || !isValidScheduleDate(row.dueDate)) {
          const error = new Error(`Period ${index + 1} must have a valid due date`);
          error.status = 400;
          throw error;
        }
        const principal = roundMoney(parseScheduleNumber(row.principal, `Period ${index + 1} principal`));
        const interest = roundMoney(parseScheduleNumber(row.interest, `Period ${index + 1} interest`));
        const penaltyDays = Number(row.penaltyDays);
        if (!Number.isInteger(penaltyDays) || penaltyDays < 0) {
          const error = new Error(`Period ${index + 1} penalty days must be a non-negative whole number`);
          error.status = 400;
          throw error;
        }
        const customerPaid = roundMoney(parseScheduleNumber(row.customerPaid, `Period ${index + 1} customer paid`));
        return { month: index + 1, dueDate: row.dueDate, principal, interest, penaltyDays, customerPaid };
      });

      const principalTotal = roundMoney(rows.reduce((total, row) => total + row.principal, 0));
      if (principalTotal !== roundMoney(amount)) {
        return res.status(400).json({ message: 'Principal installments must add up to the loan amount' });
      }

      let totalScheduleDue = 0;
      let principalRepaid = 0;
      const savedRows = rows.map((row) => {
        const penalty = roundMoney(row.penaltyDays * dailyPenaltyAmount);
        const amountDue = roundMoney(row.principal + row.interest);
        const totalDue = roundMoney(amountDue + penalty);
        totalScheduleDue = roundMoney(totalScheduleDue + totalDue);
        if (totalDue > 0 && row.customerPaid >= totalDue) {
          principalRepaid = roundMoney(principalRepaid + row.principal);
        }
        return {
          ...row,
          loanAmount: roundMoney(amount),
          penalty,
          amountDue,
          totalDue,
          remainingPrincipal: roundMoney(Math.max(0, amount - principalRepaid)),
        };
      });
      const totalInterest = roundMoney(savedRows.reduce((total, row) => total + row.interest, 0));
      const totalPenalty = roundMoney(savedRows.reduce((total, row) => total + row.penalty, 0));
      const totalPaid = roundMoney(savedRows.reduce((total, row) => total + row.customerPaid, 0));
      const firstDueDate = savedRows[0].dueDate;
      const lastDueDate = savedRows[savedRows.length - 1].dueDate;
      const finalizedAt = new Date();

      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'pending_schedule' },
        {
          $set: {
            status: 'activated',
            paymentSchedule: {
              interestRate,
              principalInstallmentRate,
              amount: roundMoney(amount),
              termMonths: termPeriods,
              termPeriods,
              frequencyCode,
              firstDueDate,
              lastDueDate,
              totalPrincipal: roundMoney(amount),
              totalInterest,
              totalPenalty,
              totalPayment: roundMoney(amount + totalInterest),
              totalDue: totalScheduleDue,
              totalPaid,
              rows: savedRows,
              finalizedAt,
            },
            'pageEnteredAt.activate': finalizedAt,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'editActivatedSchedule') {
      if (!req.isSuperAdmin) {
        return res.status(403).json({ message: 'Only the SuperAdmin can edit an activated payment schedule' });
      }
      const contract = await Contract.findOne({
        _id: req.params.id,
        status: 'activated',
        'termination.status': { $ne: 'Pending Terminate' },
      }).lean();
      if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
        return res.status(409).json({ message: 'An activated payment schedule is required' });
      }
      const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);
      const paymentSchedule = prepareActivatedScheduleEdit({
        schedule: contract.paymentSchedule,
        requestedRows: details.rows,
        dailyPenaltyAmount,
        getPenaltyDays: getInstallmentPenaltyDays,
        isValidScheduleDate,
      });
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'activated',
          'termination.status': { $ne: 'Pending Terminate' },
          updatedAt: contract.updatedAt,
        },
        {
          $set: {
            'paymentSchedule.amount': paymentSchedule.amount,
            'paymentSchedule.totalPrincipal': paymentSchedule.totalPrincipal,
            'paymentSchedule.totalInterest': paymentSchedule.totalInterest,
            'paymentSchedule.totalPenalty': paymentSchedule.totalPenalty,
            'paymentSchedule.totalPayment': paymentSchedule.totalPayment,
            'paymentSchedule.totalDue': paymentSchedule.totalDue,
            'paymentSchedule.totalPaid': paymentSchedule.totalPaid,
            'paymentSchedule.firstDueDate': paymentSchedule.firstDueDate,
            'paymentSchedule.lastDueDate': paymentSchedule.lastDueDate,
            'paymentSchedule.rows': paymentSchedule.rows,
          },
        },
        { new: true, runValidators: true },
      );
      if (!updated) {
        return res.status(409).json({ message: 'The contract changed while saving; refresh and try again' });
      }
    } else if (action === 'updateContractSys') {
      if (typeof details.contractSys !== 'string' || details.contractSys.trim().length > 100) {
        return res.status(400).json({ message: 'Contract Sys must be text with 100 characters or fewer' });
      }
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: { $in: ['activated', 'pending_redeem'] },
        },
        { $set: { contractSys: details.contractSys.trim() } },
        { new: true, runValidators: true },
      );
    } else if (action === 'updateUdidDevice') {
      if (typeof details.udidDevice !== 'string' || details.udidDevice.trim().length > 200) {
        return res.status(400).json({ message: 'UDID Device must be text with 200 characters or fewer' });
      }
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: { $in: ['activated', 'pending_redeem'] },
        },
        { $set: { 'data.udidDevice': details.udidDevice.trim() } },
        { new: true, runValidators: true },
      );
    } else if (action === 'setMailConfig') {
      if (!requireMailConfigEditPermission(req, res)) return;
      if (details.configId !== null && details.configId !== ''
        && !mongoose.isValidObjectId(details.configId)) {
        return res.status(400).json({ message: 'Select a valid Mail Config or clear the selection' });
      }
      const contract = await Contract.findOne({
        _id: req.params.id,
        status: { $in: ['activated', 'pending_redeem'] },
      });
      if (!contract) {
        return res.status(409).json({ message: 'Mail Config can only be changed for an activated contract' });
      }

      const config = details.configId
        ? await MailConfig.findOne({
          _id: details.configId,
          brandId: req.brandId,
          subBrandId: req.subBrandId,
        }).select('_id configId type name account')
        : null;
      if (details.configId && !config) {
        return res.status(404).json({ message: 'Mail Config was not found for the selected Brand and Subbrand' });
      }

      const previousConfigId = String(contract.mailConfig?.id || '');
      const nextConfigId = config ? String(config._id) : '';
      if (previousConfigId === nextConfigId) {
        return res.json({ contract });
      }

      const history = Array.isArray(contract.mailConfigHistory)
        ? [...contract.mailConfigHistory]
        : [];
      const actor = req.account.name || req.account.username || req.account.accountId || String(req.account._id);
      if (previousConfigId) {
        for (let index = history.length - 1; index >= 0; index -= 1) {
          const entry = history[index];
          if (String(entry.configId || '') === previousConfigId && !entry.unlinkedAt) {
            history[index] = { ...entry, unlinkedAt: new Date(), unlinkedBy: actor };
            break;
          }
        }
      }
      contract.mailConfig = config ? {
        id: nextConfigId,
        configId: config.configId,
        type: config.type,
        linkedAt: new Date(),
        linkedBy: actor,
      } : null;
      if (config) {
        history.push({
          configId: nextConfigId,
          configAutoId: config.configId,
          type: config.type,
          contractNumber: contract.contractNumber || '',
          deviceModel: contract.data?.deviceModel || '',
          serialNumber: contract.data?.serialNumber || '',
          imei: contract.data?.imei || '',
          deviceStatus: contract.deviceStatus || 'Unenrole',
          linkedAt: contract.mailConfig.linkedAt,
          linkedBy: actor,
        });
      }
      contract.mailConfigHistory = history;
      contract.markModified('mailConfigHistory');
      updated = await contract.save();
    } else if (action === 'requestRedeem' || action === 'requestRenew') {
      const redemptionType = action === 'requestRenew' ? 'Renew' : 'Redeem';
      const redeemedBy = requiredText(details.redeemedBy, `${redemptionType} By`);
      const contract = await Contract.findOne({ _id: req.params.id, status: 'activated' }).lean();
      if (!contract?.paymentSchedule?.finalizedAt || !Array.isArray(contract.paymentSchedule.rows)) {
        return res.status(409).json({ message: `An activated payment schedule is required before requesting ${redemptionType.toLowerCase()}` });
      }
      const dailyPenaltyAmount = await getDailyPenaltyAmountForContract(contract);
      const hasPendingPayment = contract.paymentSchedule.rows.some((row) => (
        (row.payments || []).some((payment) => payment.status === 'Pending Paid')
      ));
      const hasOutstandingBalance = contract.paymentSchedule.rows.some((row) => {
        const principal = Number(row.principal);
        const interest = Number(row.interest);
        const customerPaid = Number(row.customerPaid) || 0;
        const otherPaid = Number(row.otherPaid) || 0;
        const corePaid = Math.max(0, customerPaid - otherPaid);
        const otherDue = getOtherChargesTotal(row);
        const penalty = principal + interest > corePaid
          ? roundMoney(getInstallmentPenaltyDays(row) * dailyPenaltyAmount)
          : 0;
        return roundMoney(principal + interest + penalty + otherDue - customerPaid) > 0.005;
      });
      if (hasPendingPayment || hasOutstandingBalance) {
        return res.status(409).json({ message: `All installment payments must be confirmed before requesting ${redemptionType.toLowerCase()}` });
      }
      const requestedAt = new Date();
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'activated', updatedAt: contract.updatedAt },
        {
          $set: {
            status: 'pending_redeem',
            redemption: { status: 'Pending', type: redemptionType, redeemedBy, requestedAt },
            'pageEnteredAt.redeem': requestedAt,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'finalizeRedeem') {
      const currentContract = await Contract.findOne({ _id: req.params.id, status: 'pending_redeem' })
        .select('redemption.type updatedAt')
        .lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'Contract is not in the required stage for this action' });
      }
      const completedAt = new Date();
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'pending_redeem', updatedAt: currentContract.updatedAt },
        {
          $set: {
            status: 'redeemed',
            deviceStatus: 'Enroled',
            'redemption.status': currentContract.redemption?.type === 'Renew' ? 'Renew' : 'Redeem',
            'redemption.redeemConfirmedAt': completedAt,
            'redemption.redeemedAt': completedAt,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'requestRedeemUnenrole') {
      const unenroledBy = requiredText(details.unenroledBy, 'Unenrole By');
      const unenroleDate = requiredText(details.unenroleDate, 'Unenrole Date');
      const unenroleRequestedAt = getUnenroleRequestDate(unenroleDate);
      if (!unenroleRequestedAt) {
        return res.status(400).json({ message: 'A valid Unenrole Date is required' });
      }
      const contract = await Contract.findOne({
        _id: req.params.id,
        status: 'redeemed',
        deviceStatus: 'Enroled',
      }).select('updatedAt redemption.type').lean();
      if (!contract) {
        return res.status(409).json({ message: 'A redeemed, enrolled device is required before requesting unenrolment' });
      }
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'redeemed',
          deviceStatus: 'Enroled',
          updatedAt: contract.updatedAt,
        },
        {
          $set: {
            deviceStatus: 'Pending Unenrole',
            'redemption.unenroledBy': unenroledBy,
            'redemption.unenroleRequestedAt': unenroleRequestedAt,
          },
          $unset: { 'redemption.unenroleRejectedAt': 1 },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'rejectRedeemUnenrole') {
      const pendingFilter = buildPendingUnenroleFilter();
      const contract = await Contract.findOne({
        $and: [
          { _id: req.params.id },
          pendingFilter,
        ],
      }).select('updatedAt').lean();
      if (!contract) {
        return res.status(409).json({ message: 'Contract is not awaiting device unenrolment' });
      }
      updated = await Contract.findOneAndUpdate(
        {
          $and: [
            { _id: req.params.id, updatedAt: contract.updatedAt },
            pendingFilter,
          ],
        },
        {
          $set: {
            status: 'redeemed',
            deviceStatus: 'Enroled',
            'redemption.unenroleRejectedAt': new Date(),
          },
          $unset: {
            'redemption.unenroleRequestedAt': 1,
            'redemption.unenroledBy': 1,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'releaseRedeem' || action === 'rejectRedeem') {
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'pending_redeem' },
        {
          $set: {
            status: 'activated',
            'redemption.status': 'Rejected',
            'redemption.rejectedAt': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'reopenRedeemDecision') {
      const currentContract = await Contract.findOne({
        _id: req.params.id,
        status: 'redeemed',
        deviceStatus: 'Pending Unenrole',
      })
        .select('updatedAt')
        .lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'Only a confirmed Redeem or Renew awaiting unenrolment can be reopened' });
      }
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'redeemed',
          deviceStatus: 'Pending Unenrole',
          updatedAt: currentContract.updatedAt,
        },
        {
          $set: {
            status: 'activated',
            deviceStatus: 'Enroled',
            'redemption.status': 'Pending',
            'redemption.decisionReopenedAt': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'finalizeRedeemUnenrole') {
      const redeemedBy = requiredText(details.redeemedBy, 'Redeem By');
      const unenroledBy = requiredText(details.unenroledBy, 'Unenrole By');
      const confirmedUnenroledBy = requiredText(details.confirmedUnenroledBy, 'Confirm Unenrole By');
      const requestedSystemFeeAmountValue = details.systemFeeAmount ?? details.otherAmount;
      const requestedSystemFeeAmount = requestedSystemFeeAmountValue == null || requestedSystemFeeAmountValue === ''
        ? 0
        : Number(requestedSystemFeeAmountValue);
      if (!Number.isFinite(requestedSystemFeeAmount) || requestedSystemFeeAmount < 0) {
        return res.status(400).json({ message: 'System Fee amount must be a non-negative number' });
      }
      const tenantFilter = getContractTenantFilter();
      const currentContract = await Contract.findOne({
        $and: [
          tenantFilter,
          { _id: req.params.id },
          {
            $or: [
              { status: 'pending_unenrole' },
              { status: 'redeemed', deviceStatus: 'Pending Unenrole' },
            ],
          },
        ],
      })
        .select('data.imei data.brandId data.subBrandId')
        .lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'Contract is not in the required stage for this action' });
      }
      const imei = String(currentContract.data?.imei || '').replace(/\D/g, '');
      if (!/^\d{15}$/.test(imei)) {
        return res.status(409).json({ message: 'A valid IMEI is required to confirm device unenrolment' });
      }

      let systemFeePayment;
      if (requestedSystemFeeAmount > 0) {
        const systemFeeReason = requiredText(details.systemFeeReason ?? details.otherReason, 'System Fee reason');
        const otherDate = requiredText(details.systemFeeDate ?? details.otherDate, 'System Fee payment date');
        const orReceipt = requiredText(details.orReceipt, 'OR.Receipt');
        if (systemFeeReason.length > 1000 || !isValidScheduleDate(otherDate)) {
          return res.status(400).json({ message: 'System Fee reason or payment date is invalid' });
        }
        const subBrand = await getSubBrandForContract(currentContract);
        const receiptSettings = getIdentifierSettings(subBrand, 'orReceipt', otherDate);
        if (!isConfiguredIdentifier(orReceipt, receiptSettings)) {
          return res.status(400).json({ message: `OR.Receipt must use the configured format ${identifierExample(receiptSettings)}` });
        }
        const duplicateReceipt = await Contract.exists({
          $and: [
            tenantFilter,
            {
              $or: [
                { 'paymentSchedule.rows.payments.orReceipt': orReceipt },
                { 'redemption.otherPayments.orReceipt': orReceipt },
              ],
            },
          ],
        });
        if (duplicateReceipt) {
          return res.status(409).json({ message: 'OR.Receipt number is already in use' });
        }
        systemFeePayment = {
          paymentId: new mongoose.Types.ObjectId().toString(),
          kind: 'other',
          orReceipt,
          paymentAmount: roundMoney(requestedSystemFeeAmount),
          systemFeeAmount: roundMoney(requestedSystemFeeAmount),
          systemFeeReason,
          otherAmount: roundMoney(requestedSystemFeeAmount),
          otherReason: systemFeeReason,
          date: otherDate,
          status: 'Pending Paid',
          submittedBy: confirmedUnenroledBy,
          confirmedUnenroledBy,
          recordedAt: new Date(),
        };
      }

      const imeiPattern = new RegExp(`^\\s*${imei.split('').join('\\s*')}\\s*$`);
      const linkedContracts = await Contract.find({
        $and: [
          tenantFilter,
          { 'data.imei': imeiPattern },
          {
            $or: [
              { status: 'pending_unenrole' },
              { status: 'pending_redeem', 'redemption.type': 'Renew' },
              { status: 'redeemed', deviceStatus: { $ne: 'Unenrole' } },
            ],
          },
        ],
      })
        .select('_id status updatedAt redemption.type redemption.redeemedAt')
        .lean();
      if (!linkedContracts.some((contract) => String(contract._id) === String(currentContract._id))) {
        return res.status(409).json({ message: 'One or more linked contracts changed before unenrolment was confirmed' });
      }
      const completedAt = new Date();
      const result = await Contract.bulkWrite(linkedContracts.map((contract) => {
        const values = {
          status: 'redeemed',
          deviceStatus: 'Unenrole',
          'redemption.status': contract.redemption?.type === 'Renew' ? 'Renew' : 'Redeem',
          'redemption.unenroledBy': unenroledBy,
          'redemption.confirmedUnenroledBy': confirmedUnenroledBy,
          'redemption.unenroledAt': completedAt,
        };
        if (String(contract._id) === String(currentContract._id)) {
          values['redemption.redeemedBy'] = redeemedBy;
        }
        if (contract.status !== 'redeemed' && !contract.redemption?.redeemedAt) {
          values['redemption.redeemedAt'] = completedAt;
        }
        const update = { $set: values };
        if (systemFeePayment && String(contract._id) === String(currentContract._id)) {
          update.$push = { 'redemption.otherPayments': systemFeePayment };
        }
        return {
          updateOne: {
            filter: {
              _id: contract._id,
              status: contract.status,
              updatedAt: contract.updatedAt,
              'data.imei': imeiPattern,
              ...tenantFilter,
            },
            update,
          },
        };
      }), { ordered: true });
      if (result.modifiedCount !== linkedContracts.length) {
        return res.status(409).json({ message: 'One or more linked contracts changed before unenrolment was confirmed' });
      }
      updated = await Contract.findOne({ _id: req.params.id, ...tenantFilter }).lean().exec();
    } else if (action === 'requestTerminate') {
      const officerName = requiredText(details.officerName, 'Terminate By');
      const date = requiredText(details.date, 'Terminate Date');
      const comment = requiredText(details.description, 'Termination description');
      const requestedAt = new Date();
      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'activated',
          'termination.status': { $ne: 'Pending Terminate' },
        },
        {
          $set: {
            termination: {
              status: 'Pending Terminate',
              officerName,
              date,
              comment,
              requestedAt,
            },
            'pageEnteredAt.terminate': requestedAt,
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'rejectTerminate') {
      updated = await Contract.findOneAndUpdate(
        { _id: req.params.id, status: 'activated', 'termination.status': 'Pending Terminate' },
        {
          $set: {
            'termination.status': 'Rejected',
            'termination.rejectedAt': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'finalizeTerminate') {
      const currentContract = await Contract.findOne({
        _id: req.params.id,
        status: 'activated',
        'termination.status': 'Pending Terminate',
      }).select('contractNumber').lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'Contract is not in the required stage for this action' });
      }

      const contractNumber = String(currentContract.contractNumber || '').trim().replace(/^TM-/i, '');
      if (!contractNumber) {
        return res.status(409).json({ message: 'A contract number is required to finalize termination' });
      }

      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'activated',
          'termination.status': 'Pending Terminate',
          contractNumber: currentContract.contractNumber,
        },
        {
          $set: {
            status: 'terminated',
            deviceStatus: 'Unenrole',
            contractNumber: `TM-${contractNumber}`,
            'termination.status': 'Terminated',
            'termination.unenroledAt': new Date(),
          },
        },
        { new: true, runValidators: true },
      );
    } else if (action === 'killContract') {
      const killedBy = requiredText(details.killedBy, 'Kill Contract By');
      const comment = requiredText(details.comment, 'Comment');
      const currentContract = await Contract.findOne({
        _id: req.params.id,
        status: 'terminated',
        deviceStatus: 'Unenrole',
      }).select('contractNumber data').lean();
      if (!currentContract) {
        return res.status(409).json({ message: 'Only terminated contracts with an unenroled device can be killed' });
      }

      const terminatedContractNumber = String(currentContract.contractNumber || '').trim();
      const reusableContractNumber = terminatedContractNumber.replace(/^TM-/i, '');
      const subBrand = await getSubBrandForContract(currentContract);
      if (!subBrand) {
        return res.status(409).json({ message: 'A configured Subbrand is required to release this Contract Number' });
      }
      getIdentifierSettings(subBrand, 'contract');
      const match = reusableContractNumber.match(/(?:^|-)(\d+)$/);
      const sequenceValue = match ? Number(match[1]) : NaN;
      if (!Number.isSafeInteger(sequenceValue) || sequenceValue < 1) {
        return res.status(409).json({ message: 'This Contract Number does not contain a valid sequence number and cannot be released' });
      }

      const duplicateNumber = await Contract.exists({
        _id: { $ne: currentContract._id },
        contractNumber: reusableContractNumber,
        $or: [
          { 'data.subBrandId': subBrand._id },
          { 'data.subBrandId': String(subBrand._id) },
          { 'data.subBrand': subBrand.name },
        ],
      });
      if (duplicateNumber) {
        return res.status(409).json({ message: 'This Contract Number is already assigned to another contract and cannot be released' });
      }

      updated = await Contract.findOneAndUpdate(
        {
          _id: req.params.id,
          status: 'terminated',
          deviceStatus: 'Unenrole',
          contractNumber: terminatedContractNumber,
        },
        {
          $set: {
            status: 'killed',
            contractNumber: `KC-${reusableContractNumber}`,
            killContract: {
              killedBy,
              comment,
              killedAt: new Date(),
              originalContractNumber: reusableContractNumber,
              terminatedContractNumber,
            },
          },
        },
        { new: true, runValidators: true },
      );
      if (updated) {
        await releaseSequenceValue(`contractNumber:${subBrand._id}`, sequenceValue, appConnection);
      }
    } else if (action === 'comment') {
      const text = requiredText(details.comment, 'Comment');
      const validExpirationTypes = ['oneDay', 'custom', 'untilNext'];
      const expirationType = details.expirationType;
      if (expirationType !== undefined && !validExpirationTypes.includes(expirationType)) {
        return res.status(400).json({ message: 'Comment expiration type is invalid' });
      }
      const expirationDate = typeof details.expirationDate === 'string' ? details.expirationDate.trim() : '';
      if (['oneDay', 'custom'].includes(expirationType) && !isValidScheduleDate(expirationDate)) {
        return res.status(400).json({ message: 'Comment expiration date is invalid' });
      }
      if (expirationType === 'untilNext' && expirationDate) {
        return res.status(400).json({ message: 'Until-next-comment expiration cannot include a date' });
      }
      const expiration = typeof details.expiration === 'string' ? details.expiration.trim() : '';
      const contactVia = typeof details.contactVia === 'string' ? details.contactVia.trim().slice(0, 120) : '';
      const createdAt = new Date();
      const comment = {
        commentId: new mongoose.Types.ObjectId().toString(),
        text,
        contactVia,
        expiration,
        expirationType: expirationType || '',
        expirationDate,
        createdBy: details.officerName || '',
        createdAt,
      };
      updated = await Contract.findByIdAndUpdate(
        req.params.id,
        {
          $set: { 'pageEnteredAt.comment': createdAt },
          $push: { comments: { $each: [comment], $position: 0 } },
        },
        { new: true },
      );
    } else if (action === 'editComment') {
      const text = requiredText(details.comment, 'Comment');
      const commentIndex = Number(details.commentIndex);
      if (!Number.isInteger(commentIndex) || commentIndex < 0) {
        return res.status(400).json({ message: 'Comment index is invalid' });
      }

      const contract = await Contract.findById(req.params.id).select('comments').lean();
      if (!contract) {
        return res.status(404).json({ message: 'Contract was not found' });
      }
      const comments = Array.isArray(contract.comments) ? contract.comments : [];
      const target = comments[commentIndex];
      if (!target) {
        return res.status(404).json({ message: 'Comment was not found' });
      }
      if (details.commentId && target.commentId !== details.commentId) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      const targetText = target.text || target.comment || '';
      if (typeof details.originalText === 'string' && targetText !== details.originalText) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      if (details.createdAt && new Date(target.createdAt).getTime() !== new Date(details.createdAt).getTime()) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      const latestIndex = comments.reduce((currentIndex, comment, index) => {
        if (currentIndex < 0) return index;
        const currentTime = new Date(comments[currentIndex].createdAt || 0).getTime() || 0;
        const commentTime = new Date(comment.createdAt || 0).getTime() || 0;
        return commentTime > currentTime || (commentTime === currentTime && index < currentIndex)
          ? index
          : currentIndex;
      }, -1);
      if (commentIndex !== latestIndex) {
        return res.status(409).json({ message: 'Only the latest comment can be edited' });
      }

      const textField = typeof target.text === 'string' ? 'text' : 'comment';
      const filter = {
        _id: req.params.id,
        [`comments.${commentIndex}.${textField}`]: target[textField],
      };
      if (target.commentId) {
        filter[`comments.${commentIndex}.commentId`] = target.commentId;
      }
      if (target.createdAt) {
        filter[`comments.${commentIndex}.createdAt`] = target.createdAt;
      }
      const updateFields = { [`comments.${commentIndex}.text`]: text };
      if (typeof details.contactVia === 'string') {
        updateFields[`comments.${commentIndex}.contactVia`] = details.contactVia.trim().slice(0, 120);
      }
      updated = await Contract.findOneAndUpdate(
        filter,
        { $set: updateFields },
        { new: true },
      );
    } else if (action === 'expireComment') {
      const commentIndex = Number(details.commentIndex);
      if (!Number.isInteger(commentIndex) || commentIndex < 0) {
        return res.status(400).json({ message: 'Comment index is invalid' });
      }

      const contract = await Contract.findById(req.params.id).select('comments').lean();
      if (!contract) {
        return res.status(404).json({ message: 'Contract was not found' });
      }
      const comments = Array.isArray(contract.comments) ? contract.comments : [];
      const target = comments[commentIndex];
      if (!target) {
        return res.status(404).json({ message: 'Comment was not found' });
      }
      if (details.commentId && target.commentId !== details.commentId) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      const textField = typeof target.text === 'string' ? 'text' : 'comment';
      if (typeof details.originalText === 'string' && target[textField] !== details.originalText) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      if (details.createdAt && new Date(target.createdAt).getTime() !== new Date(details.createdAt).getTime()) {
        return res.status(409).json({ message: 'Comment changed; refresh and try again' });
      }
      const latestIndex = comments.reduce((currentIndex, comment, index) => {
        if (currentIndex < 0) return index;
        const currentTime = new Date(comments[currentIndex].createdAt || 0).getTime() || 0;
        const commentTime = new Date(comment.createdAt || 0).getTime() || 0;
        return commentTime > currentTime || (commentTime === currentTime && index < currentIndex)
          ? index
          : currentIndex;
      }, -1);
      if (commentIndex !== latestIndex) {
        return res.status(409).json({ message: 'Only the latest comment can be expired' });
      }
      if (target.expiredAt) {
        return res.status(409).json({ message: 'Comment is already expired' });
      }

      const filter = {
        _id: req.params.id,
        [`comments.${commentIndex}.${textField}`]: target[textField],
        [`comments.${commentIndex}.expiredAt`]: { $exists: false },
      };
      if (target.commentId) {
        filter[`comments.${commentIndex}.commentId`] = target.commentId;
      }
      if (target.createdAt) {
        filter[`comments.${commentIndex}.createdAt`] = target.createdAt;
      }
      updated = await Contract.findOneAndUpdate(
        filter,
        { $set: { [`comments.${commentIndex}.expiredAt`]: new Date() } },
        { new: true },
      );
    } else {
      return res.status(400).json({ message: 'Unsupported contract action' });
    }

    if (!updated) {
      return res.status(409).json({ message: 'Contract is not in the required stage for this action' });
    }
    const workflowCode = WORKFLOW_ALERT_ACTIONS[action];
    if (!workflowCode) return res.json({ contract: updated });
    const performedBy = action === 'submit'
      ? updated.executedBy || updated.createBy
      : action === 'approve'
        ? updated.approval?.officerName
        : action === 'enrole'
          ? updated.enroleBy
          : action === 'disburse'
            ? updated.disbursement?.officerName
            : details.performedBy || details.scheduleBy || '';
    const alertWarnings = await getWorkflowAlertWarnings(workflowCode, updated, performedBy);
    return res.json({ contract: updated, alertWarnings });
  } catch (error) {
    return next(error);
  }
});

export default router;
