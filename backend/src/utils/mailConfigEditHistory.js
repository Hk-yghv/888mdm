const EDITABLE_FIELDS = [
  ['name', 'Name'],
  ['orderNum', 'Order num'],
  ['account', 'Account'],
  ['phoneNumberLimit', 'Phone number slots'],
  ['phoneNumbers', 'Phone numbers'],
  ['description', 'Description'],
];

const SECRET_FIELDS = [
  ['oldPassword', 'oldPasswordEncrypted', 'Old Password'],
  ['newPassword', 'newPasswordEncrypted', 'New Password'],
  ['twoFactor', 'twoFactorEncrypted', 'Two Factor'],
  ['pin', 'pinEncrypted', 'Pin'],
];

function comparable(value) {
  return JSON.stringify(value);
}

export function getMailConfigEditChanges(existing, body, values) {
  const changes = [];
  for (const [key, label] of EDITABLE_FIELDS) {
    if (values[key] === undefined) continue;
    const before = key === 'phoneNumbers'
      ? Array.from(existing[key] || [])
      : existing[key] ?? (key === 'phoneNumberLimit' ? 1 : '');
    const after = values[key];
    if (comparable(before) !== comparable(after)) {
      changes.push({ field: label, before, after });
    }
  }

  for (const [bodyKey, modelKey, label] of SECRET_FIELDS) {
    const clearKey = `clear${bodyKey[0].toUpperCase()}${bodyKey.slice(1)}`;
    const wasConfigured = Boolean(existing[modelKey]);
    if (body[clearKey] === true && wasConfigured) {
      changes.push({ field: label, before: 'Configured', after: 'Cleared' });
      continue;
    }

    if (typeof body[bodyKey] === 'string' && body[bodyKey].trim()) {
      changes.push({
        field: label,
        before: wasConfigured ? 'Configured' : 'Not configured',
        after: wasConfigured ? 'Updated' : 'Configured',
      });
    }
  }

  return changes;
}
