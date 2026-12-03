export function canManageBrand(req, brandId) {
  return Boolean(req.isSuperAdmin) || String(brandId) === String(req.brandId);
}
