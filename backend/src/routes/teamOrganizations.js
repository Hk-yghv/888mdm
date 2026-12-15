import { Router } from 'express';
import mongoose from 'mongoose';
import Brand from '../models/Brand.js';
import TeamMember from '../models/TeamMember.js';
import TeamOrganization from '../models/TeamOrganization.js';
import { dailyEntryConnection } from '../db/connections.js';
import { wouldCreateHierarchyCycle } from '../utils/teamOrganizationHierarchy.js';

const router = Router();
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_DATA_URI_PATTERN = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;

function requireDailyEntryDatabase() {
  if (dailyEntryConnection.readyState !== 1) {
    throw requestError('Configure MONGODB_URI_DAILY_ENTRY to use Organizational Chart', 503);
  }
}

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

function buildValues(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw requestError('Organizational Chart details must be an object');
  }
  if (!mongoose.isValidObjectId(body.teamMemberId)) throw requestError('Select a valid Team Member');
  if (body.parentId && !mongoose.isValidObjectId(body.parentId)) {
    throw requestError('Select a valid parent role');
  }
  return {
    teamMemberId: body.teamMemberId,
    parentId: body.parentId || null,
    position: readText(body.position, 'Position', 120, true),
    imageData: readImageData(body.imageData),
  };
}

async function validateReferences(values, brandId, nodeId = null) {
  const member = await TeamMember.findOne({ _id: values.teamMemberId, brandId }).select('_id');
  if (!member) throw requestError('Selected Team Member was not found');

  if (values.parentId) {
    if (nodeId && String(values.parentId) === String(nodeId)) {
      throw requestError('A role cannot be its own parent');
    }
    const parent = await TeamOrganization.findOne({
      _id: values.parentId,
      brandId,
    }).select('_id');
    if (!parent) throw requestError('Selected parent role was not found');
  }
}

async function validateHierarchy(values, brandId, nodeId) {
  if (!values.parentId) return;
  const rows = await TeamOrganization.find({ brandId }).select('_id parentId').lean();
  if (wouldCreateHierarchyCycle(rows, nodeId, values.parentId)) {
    throw requestError('A role cannot be its own parent or create a hierarchy cycle');
  }
}

const populateOrganization = (query) => query
  .populate({ path: 'teamMemberId', model: TeamMember, select: 'memberId name position' })
  .populate({ path: 'brandId', model: Brand, select: 'brandId code name' });

router.get('/', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    const organizations = await populateOrganization(
      TeamOrganization.find({ brandId: req.brandId }).sort({ createdAt: 1, _id: 1 }),
    ).lean();
    return res.json({ organizations });
  } catch (error) {
    return next(error);
  }
});

router.post('/', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    const values = buildValues(req.body);
    await validateReferences(values, req.brandId);
    await validateHierarchy(values, req.brandId);
    const created = await TeamOrganization.create({ ...values, brandId: req.brandId });
    const organization = await populateOrganization(TeamOrganization.findById(created._id));
    return res.status(201).json({ organization });
  } catch (error) {
    return next(error);
  }
});

router.put('/:id', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Organizational Chart ID');
    const values = buildValues(req.body);
    await validateReferences(values, req.brandId, req.params.id);
    await validateHierarchy(values, req.brandId, req.params.id);
    const organization = await populateOrganization(
      TeamOrganization.findOneAndUpdate(
        { _id: req.params.id, brandId: req.brandId },
        { $set: values },
        { new: true, runValidators: true },
      ),
    );
    if (!organization) return res.status(404).json({ message: 'Organizational Chart role was not found' });
    return res.json({ organization });
  } catch (error) {
    return next(error);
  }
});

router.delete('/:id', async (req, res, next) => {
  try {
    requireDailyEntryDatabase();
    if (!mongoose.isValidObjectId(req.params.id)) throw requestError('Invalid Organizational Chart ID');
    if (await TeamOrganization.exists({ parentId: req.params.id, brandId: req.brandId })) {
      throw requestError('Move or delete child roles before deleting this role', 409);
    }
    const organization = await TeamOrganization.findOneAndDelete({
      _id: req.params.id,
      brandId: req.brandId,
    });
    if (!organization) return res.status(404).json({ message: 'Organizational Chart role was not found' });
    return res.json({ success: true });
  } catch (error) {
    return next(error);
  }
});

export default router;
