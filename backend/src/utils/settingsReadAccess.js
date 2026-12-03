function accessError() {
  const error = new Error('Read permission is required to view Settings data across Brands');
  error.status = 403;
  return error;
}

export function requireSettingsRead(req, route, tabId) {
  if (req.isSuperAdmin) return;

  const permissions = req.account?.permissions || {};
  if (!Object.keys(permissions).length) return;
  if (permissions[route]?.read !== true) throw accessError();

  if (tabId !== undefined) {
    const tabPrefix = `${route}::tab:`;
    const hasConfiguredTabs = Object.keys(permissions).some((key) => key.startsWith(tabPrefix));
    if (hasConfiguredTabs && permissions[`${tabPrefix}${tabId}`]?.read !== true) {
      throw accessError();
    }
  }
}

export function includesAllBrands(req, route, tabId) {
  if (req.query.includeAllBrands !== 'true') return false;
  requireSettingsRead(req, route, tabId);
  return true;
}
