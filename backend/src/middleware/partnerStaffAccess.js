import { requireSettingsRead } from '../utils/settingsReadAccess.js';
import { DAILY_REPORT_FIELDS } from '../utils/dailyReport.js';

const DAILY_REPORT_PAGE = '/data_management/report_daily';
const STAFF_SYSTEM_PAGES = new Set([
  '/dashboard',
  '/report/paid-redeem-renew/list',
  '/report/stock-pawn/list',
  '/report/lost-unlost/list',
  '/report/customer-comment/list',
  '/report/customer-late/list',
  '/report/installment/list',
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

export function requirePartnerStaffDailyReportAction(req, res, next) {
  if (req.partnerStaffPage !== DAILY_REPORT_PAGE) {
    return res.status(403).json({ message: 'Read permission is required for this staff page' });
  }
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();

  const action = {
    POST: 'create',
    PUT: 'edit',
    DELETE: 'delete',
  }[req.method];
  if (!action) {
    res.set('Allow', 'GET, HEAD, OPTIONS, POST, PUT, DELETE');
    return res.status(405).json({ message: 'This Daily Report operation is not supported' });
  }

  const type = req.method === 'DELETE' ? req.query.type : req.body?.type;
  if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(DAILY_REPORT_FIELDS, type)) {
    return res.status(400).json({ message: 'A valid Daily Report type is required' });
  }

  const permissions = req.account?.permissions || {};
  const tabPermissions = permissions[`${DAILY_REPORT_PAGE}::tab:${type}`];
  const canPerformAction = req.isSuperAdmin
    || !Object.keys(permissions).length
    || (
      permissions[DAILY_REPORT_PAGE]?.read === true
      && tabPermissions?.read === true
      && tabPermissions?.[action] === true
    );
  if (!canPerformAction) {
    return res.status(403).json({ message: `${action} permission is required for this Daily Report` });
  }

  return next();
}

export function requirePartnerStaffCollectionRoot(req, res, next) {
  if (req.path === '/') return next();
  return res.status(404).json({ message: 'Not found' });
}

export function requirePartnerStaffEventRecordRead(req, res, next) {
  if (req.path === '/' || /^\/[^/]+$/.test(req.path)) return next();
  return res.status(404).json({ message: 'Not found' });
}
