import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import ProductSetting from '../models/ProductSetting.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { requireSettingsRead } from '../utils/settingsReadAccess.js';
import {
  buildListSearch,
  executeListQuery,
  formatListResponse,
  getMaxListOrderNumber,
  parseListPagination,
  readListSearch,
} from '../utils/listPagination.js';

const router = Router();

const SETTING_PREFIXES = {
  Model: 'MOD',
  'Product Type': 'PTY',
  Color: 'COL',
  'Model Number': 'MNO',
  Capacity: 'CAP',
  'ID Type': 'IDT',
  Product: 'PRD',
  'Payment Method 1': 'PM1',
  'Payment Method 2': 'PM2',
  Frequency: 'FRE',
  Term: 'TRM',
  'Interest & Principal': 'IPR',
  'History Service': 'HSR',
  'History Service Status': 'HSS',
  Contact: 'CNT',
};
const FREQUENCY_CODES = new Set(['Day', 'Week', 'Month', 'Year']);
const REFERENCE_FIELDS = ['modelId', 'productTypeId', 'colorId', 'modelNumberId', 'productId', 'paymentMethodId', 'frequencyId'];
const MAX_TERM = 600;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_DATA_URI_PATTERN = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;
const BRAND_SETTING_TAB_IDS = {
  Term: 'term',
  'Interest & Principal': 'interest_principal',
};

function requestError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function readText(value, label, maxLength, required = false) {
  if (value === undefined || value === null) {
    if (required) throw requestError(`${label} is required`);
    return '';
  }
  if (typeof value !== 'string') throw requestError(`${label} must be text`);
  const text = value.trim();
  if (required && !text) throw requestError(`${label} is required`);
  if (text.length > maxLength) throw requestError(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

function readNumber(value, label, { integer = false, min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const number = typeof value === 'number'
    ? value
    : typeof value === 'string' && value.trim()
      ? Number(value)
      : NaN;
  if (!Number.isFinite(number) || number < min || number > max || (integer && !Number.isSafeInteger(number))) {
    throw requestError(`${label} must be a ${integer ? 'whole number' : 'valid number'} from ${min} to ${max}`);
  }
  return number;
}

function readImageData(value) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw requestError('Image must be a Base64 data URI');

  const match = value.match(IMAGE_DATA_URI_PATTERN);
  if (!match) throw requestError('Image must be a JPEG, PNG, WebP, or GIF Base64 image');
  if (match[2].length > Math.ceil(MAX_IMAGE_BYTES / 3) * 4) {
    throw requestError('Image must be 5 MB or smaller');
  }

  const image = Buffer.from(match[2], 'base64');
  if (image.length > MAX_IMAGE_BYTES || image.toString('base64') !== match[2]) {
    throw requestError('Image must be a valid Base64 image no larger than 5 MB');
  }
  const mimeType = match[1];
  const isValidImage = mimeType === 'image/jpeg'
    ? image.length >= 3 && image[0] === 0xff && image[1] === 0xd8 && image[2] === 0xff
    : mimeType === 'image/png'
      ? image.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
      : mimeType === 'image/gif'
        ? image.length >= 6 && ['GIF87a', 'GIF89a'].includes(image.toString('ascii', 0, 6))
        : image.length >= 12
          && image.toString('ascii', 0, 4) === 'RIFF'
          && image.toString('ascii', 8, 12) === 'WEBP';
  if (!isValidImage) throw requestError('Image contents do not match the selected image type');
  return value;
}

async function requireReference(id, expectedType, label) {
  if (!mongoose.isValidObjectId(id)) throw requestError(`Select a valid ${label}`);
  const record = await ProductSetting.findOne({ _id: id, settingType: expectedType }).select('_id modelId colorId productId paymentMethodId');
  if (!record) throw requestError(`Selected ${label} was not found`);
  return record;
}

async function requireBrand(id) {
  if (!mongoose.isValidObjectId(id)) throw requestError('Select a valid Brand');
  const brand = await Brand.findById(id).select('_id');
  if (!brand) throw requestError('Selected Brand was not found');
  return brand;
}

async function buildValues(body, excludedId = '', currentBrandId = '') {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Product setting details must be an object');
  }
  const settingType = body.settingType;
  if (!Object.prototype.hasOwnProperty.call(SETTING_PREFIXES, settingType)) {
    throw requestError('Select a valid setting type');
  }

  const values = { settingType };
  const nameRequired = ['Model', 'Product Type', 'Color', 'Model Number', 'Capacity', 'ID Type', 'Product', 'Payment Method 1', 'Payment Method 2', 'Frequency', 'History Service', 'History Service Status', 'Contact'].includes(settingType);
  if (nameRequired) values.name = readText(body.name, 'Name', 120, true);
  values.description = readText(body.description, 'Description', 1000);
  if (settingType === 'Model') {
    const productType = await requireReference(body.productTypeId, 'Product Type', 'Product Type');
    values.productTypeId = productType._id;
  }
  if (settingType === 'History Service' && body.status !== undefined) {
    values.status = readText(body.status, 'Status', 120);
  }
  if (settingType === 'Payment Method 2') {
    if (body.showAccounts !== undefined && typeof body.showAccounts !== 'boolean') {
      throw requestError('Show Accounts must be true or false');
    }
    values.showAccounts = body.showAccounts !== false;
  }

  if (settingType === 'Color' || settingType === 'Capacity') {
    const model = await requireReference(body.modelId, 'Model', 'Model');
    values.modelId = model._id;
  }
  if (settingType === 'Color') {
    values.imageData = readImageData(body.imageData);
    values.thumbnailData = readImageData(body.thumbnailData);
    values.hasImage = Boolean(values.imageData);
  }
  if (settingType === 'Payment Method 1' || settingType === 'Frequency' || settingType === 'Term' || settingType === 'Interest & Principal') {
    const product = await requireReference(body.productId, 'Product', 'Product');
    values.productId = product._id;
  }
  if (settingType === 'Frequency' || settingType === 'Term' || settingType === 'Interest & Principal') {
    const paymentMethod = await requireReference(body.paymentMethodId, 'Payment Method 1', 'Payment Method 1');
    if (String(paymentMethod.productId) !== String(values.productId)) {
      throw requestError('Selected Payment Method 1 does not belong to the selected Product');
    }
    values.paymentMethodId = paymentMethod._id;
  }
  if (settingType === 'Frequency') {
    const code = readText(body.code, 'Code', 20, true);
    if (!FREQUENCY_CODES.has(code)) throw requestError(`Frequency Code must be one of: ${Array.from(FREQUENCY_CODES).join(', ')}`);
    values.code = code;
  }
  if (settingType === 'Term' || settingType === 'Interest & Principal') {
    const frequency = await requireReference(body.frequencyId, 'Frequency', 'Frequency');
    if (String(frequency.productId) !== String(values.productId)
      || String(frequency.paymentMethodId) !== String(values.paymentMethodId)) {
      throw requestError('Selected Frequency does not match the selected Product and Payment Method 1');
    }
    values.frequencyId = frequency._id;
  }
  if (settingType === 'Term' || settingType === 'Interest & Principal') {
    if (String(body.brandId) !== currentBrandId) {
      throw requestError('Product settings can only be created in your Brand', 403);
    }
    const brand = await requireBrand(body.brandId);
    values.brandId = brand._id;
  }
  if (settingType === 'Term') {
    values.from = readNumber(body.from, 'From', { integer: true, min: 1, max: MAX_TERM });
    values.to = readNumber(body.to, 'To', { integer: true, min: values.from, max: MAX_TERM });
    const overlappingTerm = await ProductSetting.findOne({
      _id: { $ne: excludedId || null },
      settingType: 'Term',
      productId: values.productId,
      brandId: values.brandId,
      paymentMethodId: values.paymentMethodId,
      frequencyId: values.frequencyId,
      from: { $lte: values.to },
      to: { $gte: values.from },
    }).select('_id');
    if (overlappingTerm) throw requestError('This Term range overlaps an existing range for the selected Product, Brand, Payment Method 1, and Frequency', 409);
  }
  if (settingType === 'Interest & Principal') {
    values.interestRate = readNumber(body.interestRate, 'Interest Rate');
    values.interestDescription = readText(body.interestDescription, 'Description Interest', 1000);
    values.principalInstallment = readNumber(body.principalInstallment, 'Principal Installment');
    values.principalDescription = readText(body.principalDescription, 'Description Principal', 1000);
  }

  if (settingType === 'Frequency' || settingType === 'Interest & Principal') {
    const uniqueValues = settingType === 'Frequency'
      ? { settingType, productId: values.productId, paymentMethodId: values.paymentMethodId, code: values.code }
      : { settingType, productId: values.productId, brandId: values.brandId, paymentMethodId: values.paymentMethodId, frequencyId: values.frequencyId };
    const duplicate = await ProductSetting.findOne({
      ...uniqueValues,
      _id: { $ne: excludedId || null },
    }).select('_id');
    if (duplicate) {
      throw requestError(`A ${settingType} setting already exists for this selection`, 409);
    }
  }

  if (['Model', 'Product Type', 'Color', 'Model Number', 'Capacity', 'ID Type', 'Product', 'Payment Method 1', 'Payment Method 2', 'History Service', 'History Service Status', 'Contact'].includes(settingType)) {
    values.name = readText(body.name, settingType, 120, true);
  }
  if (body.orderNum !== undefined) values.orderNum = readSettingsOrderNumber(body.orderNum);
  return values;
}

function populateReferences(query) {
  return REFERENCE_FIELDS.reduce(
    (result, field) => result.populate(field, 'settingId settingType name code'),
    query,
  ).populate('brandId', 'brandId name code');
}

router.get('/', async (req, res, next) => {
  try {
    const includeAllBrandsType = req.query.includeAllBrandsType;
    if (includeAllBrandsType) {
      if (!Object.prototype.hasOwnProperty.call(BRAND_SETTING_TAB_IDS, includeAllBrandsType)) {
        return res.status(400).json({ message: 'Invalid cross-Brand product setting type' });
      }
      if (req.query.type && req.query.type !== includeAllBrandsType) {
        return res.status(400).json({ message: 'The requested product setting type does not match the cross-Brand type' });
      }
      requireSettingsRead(req, '/settings/product_device/list', BRAND_SETTING_TAB_IDS[includeAllBrandsType]);
    }

    const filter = {
      $or: [
        { settingType: { $nin: ['Term', 'Interest & Principal'] } },
        { brandId: req.brandId },
      ],
    };
    const summaryFilter = { ...filter, $or: filter.$or.slice() };
    if (includeAllBrandsType) summaryFilter.$or.push({ settingType: includeAllBrandsType });
    if (req.query.type) {
      if (!Object.prototype.hasOwnProperty.call(SETTING_PREFIXES, req.query.type)) {
        return res.status(400).json({ message: 'Invalid product setting type' });
      }
      Object.assign(filter, { settingType: req.query.type });
      delete filter.$or;
      if (['Term', 'Interest & Principal'].includes(req.query.type)
        && req.query.type !== includeAllBrandsType) {
        filter.brandId = req.brandId;
      }
    } else if (includeAllBrandsType) {
      filter.$or.push({ settingType: includeAllBrandsType });
    }
    if (req.query.modelId !== undefined) {
      if (req.query.type !== 'Color') {
        return res.status(400).json({ message: 'A Model can only be used to filter Color settings' });
      }
      if (!mongoose.isValidObjectId(req.query.modelId)) {
        return res.status(400).json({ message: 'Invalid Model ID' });
      }
      filter.modelId = req.query.modelId;
    }
    const search = readListSearch(req.query.search);
    if (search) {
      const directSearch = buildListSearch(search, [
        'settingId',
        'name',
        'status',
        'code',
        'description',
        'interestDescription',
        'principalDescription',
      ], ['orderNum', 'from', 'to', 'interestRate', 'principalInstallment']);
      const [matchingSettings, matchingBrands] = await Promise.all([
        ProductSetting.find(buildListSearch(search, ['settingId', 'name', 'code']))
          .select('_id').lean(),
        Brand.find(buildListSearch(search, ['brandId', 'code', 'name'])).select('_id').lean(),
      ]);
      const searchConditions = [
        ...directSearch.$or,
        ...['modelId', 'productTypeId', 'colorId', 'modelNumberId', 'productId', 'paymentMethodId', 'frequencyId']
          .map((field) => ({ [field]: { $in: matchingSettings.map(({ _id }) => _id) } })),
        { brandId: { $in: matchingBrands.map(({ _id }) => _id) } },
      ];
      filter.$and = [...(filter.$and || []), { $or: searchConditions }];
    }
    const pagination = parseListPagination(req.query);
    const result = await executeListQuery(
      populateReferences(ProductSetting.find(filter).select('-imageData').sort(getSettingsOrderSort(req.query.order))),
      ProductSetting,
      filter,
      pagination,
    );
    if (!pagination) return res.json({ settings: result.items });

    const counts = await ProductSetting.aggregate([
      { $match: summaryFilter },
      { $group: { _id: '$settingType', count: { $sum: 1 }, maxOrderNum: { $max: '$orderNum' } } },
    ]);
    return res.json({
      ...formatListResponse('settings', result),
      countsByType: Object.fromEntries(counts.map(({ _id, count }) => [_id, count])),
      maxOrderNum: await getMaxListOrderNumber(ProductSetting, { settingType: req.query.type }),
    });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product setting ID' });
    const setting = await populateReferences(ProductSetting.findOne({
      _id: req.params.id,
      $or: [
        { settingType: { $nin: ['Term', 'Interest & Principal'] } },
        { brandId: req.brandId },
      ],
    })).lean();
    if (!setting) return res.status(404).json({ message: 'Product setting was not found' });
    return res.json({ setting });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = await buildValues(req.body, '', req.brandId);
    const sequence = await nextSequenceValue(`productSetting:${values.settingType}`);
    const settingId = `${SETTING_PREFIXES[values.settingType]}-${String(sequence).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(
      ProductSetting,
      `product:${values.settingType}`,
      { settingType: values.settingType },
    );
    const setting = await ProductSetting.create({ ...values, settingId, orderNum });
    await setting.populate([
      ...REFERENCE_FIELDS.map((field) => ({ path: field, select: 'settingId settingType name code' })),
      { path: 'brandId', select: 'brandId name code' },
    ]);
    const result = setting.toObject();
    delete result.imageData;
    delete result.thumbnailData;
    return res.status(201).json({ setting: result });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This product setting ID already exists' });
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product setting ID' });
    const current = await ProductSetting.findOne({
      _id: req.params.id,
      $or: [
        { settingType: { $nin: ['Term', 'Interest & Principal'] } },
        { brandId: req.brandId },
      ],
    }).select('settingType');
    if (!current) return res.status(404).json({ message: 'Product setting was not found' });
    if (req.body?.settingType !== current.settingType) return res.status(400).json({ message: 'Product setting type cannot be changed' });
    const values = await buildValues(req.body, req.params.id, req.brandId);
    const update = { $set: values };
    if (current.settingType === 'Model Number') update.$unset = { modelId: '', colorId: '' };
    if (current.settingType === 'Capacity') update.$unset = { colorId: '', modelNumberId: '' };
    const setting = await ProductSetting.findOneAndUpdate(
      { _id: req.params.id, $or: [
        { settingType: { $nin: ['Term', 'Interest & Principal'] } },
        { brandId: req.brandId },
      ] },
      update,
      { new: true, runValidators: true },
    );
    await setting.populate([
      ...REFERENCE_FIELDS.map((field) => ({ path: field, select: 'settingId settingType name code' })),
      { path: 'brandId', select: 'brandId name code' },
    ]);
    const result = setting.toObject();
    delete result.imageData;
    delete result.thumbnailData;
    return res.json({ setting: result });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'This product setting ID already exists' });
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid product setting ID' });
    const setting = await ProductSetting.findOne({
      _id: req.params.id,
      $or: [
        { settingType: { $nin: ['Term', 'Interest & Principal'] } },
        { brandId: req.brandId },
      ],
    }).select('settingType');
    if (!setting) return res.status(404).json({ message: 'Product setting was not found' });
    const isUsed = await ProductSetting.exists({ _id: { $ne: setting._id }, $or: REFERENCE_FIELDS.map((field) => ({ [field]: setting._id })) });
    if (isUsed) return res.status(409).json({ message: 'Delete related settings before deleting this record' });
    await setting.deleteOne();
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
