import { Router } from 'express';
import mongoose from 'mongoose';
import PrintDocumentPreset from '../models/PrintDocumentPreset.js';
import { nextSequenceValue } from '../utils/sequence.js';
import { getSettingsOrderSort, nextSettingsOrderNumber, readSettingsOrderNumber } from '../utils/settingsOrder.js';
import { normalizePrintDocumentPreset } from '../utils/printDocumentPresets.js';

const router = Router();
const SETTINGS_ROUTE = '/settings/print_document/list';

function requireWritePermission(req, action, res) {
  if (req.isSuperAdmin) return true;
  const permissions = req.account?.permissions || {};
  if (!Object.keys(permissions).length) return true;
  if (permissions[SETTINGS_ROUTE]?.read === true && permissions[SETTINGS_ROUTE]?.[action] === true) {
    return true;
  }
  res.status(403).json({ message: `Print preset ${action} permission is required` });
  return false;
}

function requireBrand(req, res) {
  if (req.brandId) return true;
  res.status(409).json({ message: 'Select a Brand before managing print presets' });
  return false;
}

router.get('/', async (req, res, next) => {
  try {
    if (!requireBrand(req, res)) return;
    const presets = await PrintDocumentPreset.find({ brandId: req.brandId })
      .select('presetId orderNum title documents createdAt updatedAt')
      .sort(getSettingsOrderSort(req.query.order))
      .lean();
    return res.json({ presets });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    if (!requireWritePermission(req, 'create', res) || !requireBrand(req, res)) return;
    const values = normalizePrintDocumentPreset(req.body);
    if (await PrintDocumentPreset.exists({ brandId: req.brandId, normalizedTitle: values.normalizedTitle })) {
      return res.status(409).json({ message: 'A print preset with this name already exists for the selected Brand' });
    }
    const sequence = await nextSequenceValue('printDocumentPreset');
    const presetId = `PDF-${String(sequence).padStart(8, '0')}`;
    const orderNum = await nextSettingsOrderNumber(
      PrintDocumentPreset,
      `printPreset:${req.brandId}`,
      { brandId: req.brandId },
    );
    const preset = await PrintDocumentPreset.create({
      ...values,
      presetId,
      brandId: req.brandId,
      orderNum,
    });
    return res.status(201).json({ preset });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'A print preset with this name already exists for the selected Brand' });
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    if (!requireWritePermission(req, 'edit', res) || !requireBrand(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid print preset ID' });
    const values = normalizePrintDocumentPreset(req.body);
    if (req.body?.orderNum !== undefined) values.orderNum = readSettingsOrderNumber(req.body.orderNum);
    const existing = await PrintDocumentPreset.findOne({ _id: req.params.id, brandId: req.brandId }).select('_id').lean();
    if (!existing) return res.status(404).json({ message: 'Print preset was not found' });
    if (await PrintDocumentPreset.exists({
      _id: { $ne: existing._id },
      brandId: req.brandId,
      normalizedTitle: values.normalizedTitle,
    })) {
      return res.status(409).json({ message: 'A print preset with this name already exists for the selected Brand' });
    }
    const preset = await PrintDocumentPreset.findOneAndUpdate(
      { _id: req.params.id, brandId: req.brandId },
      { $set: values },
      { new: true, runValidators: true },
    );
    if (!preset) return res.status(404).json({ message: 'Print preset was not found' });
    return res.json({ preset });
  } catch (error) {
    if (error?.code === 11000) return res.status(409).json({ message: 'A print preset with this name already exists for the selected Brand' });
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    if (!requireWritePermission(req, 'delete', res) || !requireBrand(req, res)) return;
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid print preset ID' });
    const preset = await PrintDocumentPreset.findOneAndDelete({ _id: req.params.id, brandId: req.brandId });
    if (!preset) return res.status(404).json({ message: 'Print preset was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
