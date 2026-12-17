import { Router } from 'express';
import mongoose from 'mongoose';
import accountingTransactionsRouter from './accountingTransactions.js';
import authRouter from './auth.js';
import contractsRouter from './contracts.js';
import dailyReportsRouter from './dailyReports.js';
import eventRecordsRouter from './eventRecords.js';
import namesRouter from './names.js';
import targetsRouter from './targets.js';
import teamMembersRouter from './teamMembers.js';
import teamOrganizationsRouter from './teamOrganizations.js';
import ProductSetting from '../models/ProductSetting.js';
import { requireAccountAuth, requireSubBrandContext } from '../middleware/accountAuth.js';
import {
  requirePartnerStaffCollectionRoot,
  requirePartnerStaffDailyReportAction,
  requirePartnerStaffEventRecordRead,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
} from '../middleware/partnerStaffAccess.js';
import { responseCache } from '../middleware/responseCache.js';
import { requireSettingsRead } from '../utils/settingsReadAccess.js';

const router = Router();

function requirePartnerStaffCheckColorRead(req, res, next) {
  if (req.partnerStaffPage === '/settings/check_color/list') return next();
  try {
    requireSettingsRead(req, '/settings/product_device/list', 'color');
    return next();
  } catch (error) {
    return next(error);
  }
}

router.use('/auth', authRouter);
router.use(
  '/product-settings',
  requireAccountAuth,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
);
router.get(
  '/product-settings',
  requirePartnerStaffCheckColorRead,
  async (req, res, next) => {
    try {
      if (req.query.type === 'Model') {
        const models = await ProductSetting.find({
          settingType: 'Model',
          $or: [{ name: /iphone/i }, { settingId: /iphone/i }],
        })
          .select('settingId name')
          .sort({ name: 1 })
          .lean()
          .exec();
        return res.json({ settings: models });
      }
      if (req.query.type !== 'Color') {
        return res.status(400).json({ message: 'Only Color settings are available in Staff System' });
      }
      if (!req.query.modelId) {
        return res.status(400).json({ message: 'Select a Model before loading Color settings' });
      }
      if (!mongoose.isValidObjectId(req.query.modelId)) {
        return res.status(400).json({ message: 'Invalid Model ID' });
      }
      const settings = await ProductSetting.find({
        settingType: 'Color',
        modelId: req.query.modelId,
      })
        .select('-imageData')
        .populate('modelId', 'settingId settingType name')
        .sort({ createdAt: -1 })
        .lean()
        .exec();
      return res.json({ settings });
    } catch (error) {
      return next(error);
    }
  },
);
router.get(
  '/product-settings/:id',
  requirePartnerStaffCheckColorRead,
  async (req, res, next) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return res.status(400).json({ message: 'Invalid product setting ID' });
      }
      const setting = await ProductSetting.findOne({
        _id: req.params.id,
        settingType: 'Color',
      })
        .populate('modelId', 'settingId settingType name')
        .lean()
        .exec();
      if (!setting) return res.status(404).json({ message: 'Color setting was not found' });
      return res.json({ setting });
    } catch (error) {
      return next(error);
    }
  },
);
router.use(
  '/contracts',
  requireAccountAuth,
  requireSubBrandContext,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  responseCache,
  contractsRouter,
);
router.use(
  '/names',
  requireAccountAuth,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  namesRouter,
);
router.use(
  '/accounting/transactions',
  requireAccountAuth,
  requireSubBrandContext,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  accountingTransactionsRouter,
);
router.use(
  '/targets',
  requireAccountAuth,
  requireSubBrandContext,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  targetsRouter,
);
router.use(
  '/team-members',
  requireAccountAuth,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  teamMembersRouter,
);
router.use(
  '/team-organizations',
  requireAccountAuth,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  teamOrganizationsRouter,
);
router.use(
  '/event-records',
  requireAccountAuth,
  requireSubBrandContext,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
  requirePartnerStaffEventRecordRead,
  responseCache,
  eventRecordsRouter,
);
router.use(
  '/daily-reports',
  requireAccountAuth,
  requireSubBrandContext,
  requirePartnerStaffPageRead,
  requirePartnerStaffDailyReportAction,
  responseCache,
  dailyReportsRouter,
);

export default router;
