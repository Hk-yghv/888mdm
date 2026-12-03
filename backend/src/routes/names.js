import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import NameSetting from '../models/NameSetting.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { includesAllBrands } from '../utils/settingsReadAccess.js';

const router = Router();

function invalidRequest(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function requiredText(value, label, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw invalidRequest(`${label} is required`);
  if (text.length > maxLength) throw invalidRequest(`${label} must be ${maxLength} characters or fewer`);
  return text;
}

function optionalText(value, maxLength) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length > maxLength) throw invalidRequest(`Text must be ${maxLength} characters or fewer`);
  return text;
}

function buildNameSetting(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalidRequest('Name details must be an object');
  if (!mongoose.isValidObjectId(body.brandId)) throw invalidRequest('Select a valid Brand');
  const name = requiredText(body.name, 'Name', 120);
  const secureName = optionalText(body.secureName, 120);
  const position = optionalText(body.position, 120);
  const description = optionalText(body.description, 1000);
  const displayMode = body.displayMode === 'secure' ? 'secure' : 'normal';
  return { brandId: body.brandId, name, secureName, position, description, displayMode };
}

function withDisplayName(setting) {
  const value = setting.toObject ? setting.toObject() : { ...setting };
  value.displayName = value.displayMode === 'secure' && value.secureName ? value.secureName : value.name;
  return value;
}

router.get('/', async (req, res, next) => {
  try {
    const showAllBrands = includesAllBrands(req, '/settings/name/list');
    const settings = await NameSetting.find(showAllBrands ? {} : { brandId: req.brandId })
      .populate('brandId', 'brandId code name')
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ names: settings.map((setting) => ({
      ...setting,
      displayName: setting.displayMode === 'secure' && setting.secureName ? setting.secureName : setting.name,
    })) });
  } catch (error) {
    return next(error);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const setting = await NameSetting.findOne({ _id: req.params.id, brandId: req.brandId }).populate('brandId', 'brandId code name').lean();
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    return res.json({ name: { ...setting, displayName: setting.displayMode === 'secure' && setting.secureName ? setting.secureName : setting.name } });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const values = buildNameSetting(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Names can only be created in your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) return res.status(400).json({ message: 'Selected Brand was not found' });
    const nameId = `NM-${String(await nextSequenceValue('nameId')).padStart(8, '0')}`;
    const setting = await NameSetting.create({ ...values, nameId });
    await setting.populate('brandId', 'brandId code name');
    return res.status(201).json({ name: withDisplayName(setting) });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'A Name with this ID already exists' });
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const values = buildNameSetting(req.body);
    if (String(values.brandId) !== req.brandId) return res.status(403).json({ message: 'Names can only be assigned to your Brand' });
    if (!await Brand.exists({ _id: values.brandId })) return res.status(400).json({ message: 'Selected Brand was not found' });
    const setting = await NameSetting.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    )
      .populate('brandId', 'brandId code name');
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    return res.json({ name: withDisplayName(setting) });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid Name ID' });
    const setting = await NameSetting.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!setting) return res.status(404).json({ message: 'Name was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
