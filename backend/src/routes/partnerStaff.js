import { Router } from 'express';
import accountingTransactionsRouter from './accountingTransactions.js';
import authRouter from './auth.js';
import contractsRouter from './contracts.js';
import dailyReportsRouter from './dailyReports.js';
import eventRecordsRouter from './eventRecords.js';
import namesRouter from './names.js';
import targetsRouter from './targets.js';
import teamMembersRouter from './teamMembers.js';
import teamOrganizationsRouter from './teamOrganizations.js';
import { requireAccountAuth, requireSubBrandContext } from '../middleware/accountAuth.js';
import {
  requirePartnerStaffCollectionRoot,
  requirePartnerStaffEventRecordRead,
  requirePartnerStaffPageRead,
  requirePartnerStaffReadOnly,
} from '../middleware/partnerStaffAccess.js';
import { responseCache } from '../middleware/responseCache.js';

const router = Router();

router.use('/auth', authRouter);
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
  requirePartnerStaffReadOnly,
  requirePartnerStaffCollectionRoot,
  responseCache,
  dailyReportsRouter,
);

export default router;
