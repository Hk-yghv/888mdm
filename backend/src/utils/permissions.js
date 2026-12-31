const permissionActions = new Set([
  'read', 'create', 'edit', 'delete', 'approve', 'reject', 'activate', 'block',
  'history', 'permissions', 'print', 'export', 'calculate', 'comment', 'portal_qr',
  'submit', 'cancel', 'enrole', 'failed', 'payment', 'terminate', 'link',
  'payment_schedule', 'confirm_redeem', 'reject_redeem', 'confirm_unenrole',
  'edit_contract_sys',
  'show_history', 'repayment', 'penalty', 'view_facebook_uid',
  'view_telegram_uid', 'view_url_file', 'view_udid_device', 'edit_udid_device',
  'view_mail_config', 'edit_mail_config', 'view_secrets',
]);

function requestError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

export function validatePermissions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw requestError('Permissions must be an object');
  }
  const entries = Object.entries(value);
  if (entries.length > 200) throw requestError('No more than 200 page or tab permissions can be configured');
  return Object.fromEntries(entries.map(([route, actions]) => {
    if (!route.startsWith('/') || route.length > 200 || !actions || typeof actions !== 'object' || Array.isArray(actions)) {
      throw requestError('Each permission must be a route or tab path and an action object');
    }
    const normalized = {};
    for (const [action, allowed] of Object.entries(actions)) {
      if (!permissionActions.has(action)) throw requestError(`Unsupported permission action: ${action}`);
      if (typeof allowed !== 'boolean') throw requestError(`${action} permission must be true or false`);
      normalized[action] = allowed;
    }
    if (Object.entries(normalized).some(([action, allowed]) => action !== 'read' && allowed) && normalized.read !== true) {
      throw requestError('Route actions require Read permission');
    }
    return [route, normalized];
  }));
}
