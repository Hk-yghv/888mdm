const CONTRACT_TYPES = new Set(['purchase', 'rental']);
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ADDRESS_FIELDS = [
  'currentHouse',
  'currentStreet',
  'currentVillage',
  'currentCommune',
  'currentDistrict',
  'currentProvince',
];

function requiredText(value, label, maxLength) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${label} is required`);
  }
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer`);
  }
  return normalized;
}

function optionalText(value, label, maxLength) {
  if (value === undefined || value === null || value === '') return '';
  if (typeof value !== 'string') throw new Error(`${label} must be text`);
  const normalized = value.trim();
  if (normalized.length > maxLength) {
    throw new Error(`${label} must be ${maxLength} characters or fewer`);
  }
  return normalized;
}

function requiredDate(value, label) {
  if (typeof value !== 'string' || !DATE_PATTERN.test(value)) {
    throw new Error(`${label} must be a valid date`);
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year
    || date.getUTCMonth() !== month - 1
    || date.getUTCDate() !== day
  ) {
    throw new Error(`${label} must be a valid date`);
  }
  return value;
}

function requiredAmount(value, label) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 999999999) {
    throw new Error(`${label} must be greater than zero`);
  }
  return Math.round((parsed + Number.EPSILON) * 100) / 100;
}

export function normalizeCustomerContractDocument(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Customer Contract data is required');
  }
  if (!CONTRACT_TYPES.has(input.contractType)) {
    throw new Error('Select a valid contract type');
  }

  const normalized = {
    contractType: input.contractType,
    customerNameKh: requiredText(input.customerNameKh, 'Khmer customer name', 160),
    dateOfBirth: requiredDate(input.dateOfBirth, 'Date of birth'),
    idNumber: requiredText(input.idNumber, 'Identity number', 80),
    idIssueDate: requiredDate(input.idIssueDate, 'Identity issue date'),
    signedDate: requiredDate(input.signedDate, 'Contract date'),
    phoneBrand: requiredText(input.phoneBrand, 'Phone brand', 100),
    deviceModel: requiredText(input.deviceModel, 'Phone model', 120),
    color: requiredText(input.color, 'Phone color', 80),
    imeiSerial: requiredText(input.imeiSerial, 'IMEI/Serial number', 120),
    amount: requiredAmount(input.amount, input.contractType === 'rental' ? 'Monthly rent' : 'Amount'),
    amountInWords: optionalText(input.amountInWords, 'Amount in words', 240),
    rentalTerm: '',
    dailyLatePenalty: 0,
    defaultPeriod: '',
  };

  ADDRESS_FIELDS.forEach((field) => {
    normalized[field] = optionalText(input[field], field, 120);
  });
  if (!normalized.currentVillage || !normalized.currentCommune
    || !normalized.currentDistrict || !normalized.currentProvince) {
    throw new Error('Village, commune, district, and province are required');
  }

  if (input.contractType === 'rental') {
    normalized.rentalTerm = requiredText(input.rentalTerm, 'Rental term', 80);
    normalized.dailyLatePenalty = requiredAmount(input.dailyLatePenalty, 'Daily late penalty');
    normalized.defaultPeriod = optionalText(input.defaultPeriod, 'Non-payment period', 80);
  }

  return normalized;
}

