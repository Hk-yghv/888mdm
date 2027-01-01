import { Router } from 'express';
import {
  resolveAddressFromSearch,
  scanDocumentImages,
  validateScanImages,
} from '../services/ollamaDocumentScanner.js';
import { searchCambodiaAddress } from '../services/cambodiaAddressSearch.js';

const router = Router();
const APPLICANT_CREATE_ROUTE = '/contract/applicant/applicant_create';

export function requireApplicantScanPermission(req, res, next) {
  const permissions = req.account?.permissions || {};
  if (
    req.isSuperAdmin
    || !Object.keys(permissions).length
    || (permissions[APPLICANT_CREATE_ROUTE]?.read === true
      && permissions[APPLICANT_CREATE_ROUTE]?.create === true)
  ) {
    return next();
  }
  return res.status(403).json({ message: 'Applicant create permission is required to scan documents' });
}

router.post('/extract', async (req, res, next) => {
  try {
    const images = validateScanImages(req.body?.images);
    const fields = await scanDocumentImages(images);
    return res.json({ fields });
  } catch (error) {
    return next(error);
  }
});

router.post('/resolve-address', async (req, res, next) => {
  try {
    const search = await searchCambodiaAddress(req.body?.address);
    if (!search.results.length) {
      return res.json({
        address: {},
        results: [],
        searchedBy: search.searchedBy,
      });
    }
    const address = await resolveAddressFromSearch(search.address, search.results);
    return res.json({
      address,
      results: search.results,
      searchedBy: search.searchedBy,
    });
  } catch (error) {
    return next(error);
  }
});

export default router;
