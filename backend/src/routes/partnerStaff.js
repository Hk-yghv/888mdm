import { Router } from 'express';
import accountingTransactionsRouter from './accountingTransactions.js';
import authRouter from './auth.js';
import contractsRouter from './contracts.js';
import namesRouter from './names.js';
import targetsRouter from './targets.js';
import { requireAccountAuth, requireSubBrandContext } from '../middleware/accountAuth.js';
import {
  requirePartnerStaffCollectionRoot,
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

export default router;
