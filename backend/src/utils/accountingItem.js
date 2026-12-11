function validationError(message) {
  const error = new Error(message);
  error.status = 400;
  return error;
}

function readName(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    throw validationError(`${label} is required`);
  }
  const name = value.trim();
  if (name.length > 120) throw validationError(`${label} must be 120 characters or fewer`);
  return name;
}

export function normalizeAccountingItem(body = {}) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('Accounting Item details must be an object');
  }
  return {
    nameEn: readName(body.nameEn, 'English name'),
    nameKh: readName(body.nameKh, 'Khmer name'),
  };
}
