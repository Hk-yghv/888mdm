import { requireSettingsRead } from '../utils/settingsReadAccess.js';

const STAFF_SYSTEM_PAGES = new Set([
  '/dashboard',
  '/report/paid-redeem-renew/list',
  '/report/stock-pawn/list',
  '/report/lost-unlost/list',
  '/report/customer-comment/list',
  '/data_management/event_management',
  '/data_management/report_daily',
  '/team/organizational-chart/list',
  '/settings/cambodia_geographical_list/list',
  '/settings/product_device/list',
  '/settings/check_color/list',
  '/calculate/schedule',
]);

export function requirePartnerStaffPageRead(req, res, next) {
  const page = req.get('x-partner-staff-page');
  if (!STAFF_SYSTEM_PAGES.has(page)) {
    return res.status(403).json({ message: 'Select an authorized staff page' });
  }

  const permissions = req.account?.permissions || {};
  if (req.isSuperAdmin || !Object.keys(permissions).length || permissions[page]?.read === true) {
    req.partnerStaffPage = page;
    return next();
  }
  if (page === '/settings/check_color/list' && !Object.prototype.hasOwnProperty.call(permissions, page)) {
    try {
      requireSettingsRead(req, '/settings/product_device/list', 'color');
    } catch {
      return res.status(403).json({ message: 'Read permission is required for this staff page' });
    }
    req.partnerStaffPage = page;
    return next();
  }
  return res.status(403).json({ message: 'Read permission is required for this staff page' });
}

export function requirePartnerStaffReadOnly(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  res.set('Allow', 'GET, HEAD, OPTIONS');
  return res.status(405).json({ message: 'Partner_staff API is read-only' });
}

export function requirePartnerStaffCollectionRoot(req, res, next) {
  if (req.path === '/') return next();
  return res.status(404).json({ message: 'Not found' });
}

export function requirePartnerStaffEventRecordRead(req, res, next) {
  if (req.path === '/' || /^\/[^/]+$/.test(req.path)) return next();
  return res.status(404).json({ message: 'Not found' });
}
