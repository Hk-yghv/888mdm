export function normalizeContractDateToIso(value) {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const trimmed = String(value).trim();
  if (!trimmed) return '';

  const isoMatch = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|T|\s)/.exec(trimmed);
  if (isoMatch) {
    const [, year, month, day] = isoMatch;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  const dmyMatch = /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})(?:$|\s)/.exec(trimmed);
  if (dmyMatch) {
    const [, day, month, year] = dmyMatch;
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
  }

  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString().slice(0, 10);
  }

  return '';
}

export function englishColorName(value) {
  return String(value || '')
    .replace(/[\u1780-\u17FF]+/g, ' ')
    .replace(/[\s/|,;:()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripIPhonePrefix(value) {
  return String(value || '').replace(/^iPhone\s+/i, '').trim();
}

function extractMonthsCount(data) {
  const numericPeriods = Number.parseInt(data?.termPeriods, 10);
  if (Number.isFinite(numericPeriods) && numericPeriods > 0) {
    return String(numericPeriods);
  }
  const match = /\d+/.exec(String(data?.term || ''));
  return match ? match[0] : '';
}

/**
 * Normalizes a main workflow Contract record into the shape consumed by CustomerContractView.
 */
export function mapContractToCustomerContractView(contract) {
  if (!contract || typeof contract !== 'object') return null;

  if (!contract.data && (
    contract.customerNameKh !== undefined
    || contract.imeiSerial !== undefined
    || contract.serialNumber !== undefined
  )) {
    return {
      ...contract,
      deviceModel: stripIPhonePrefix(contract.deviceModel),
      color: englishColorName(contract.color),
      serialNumber: contract.serialNumber || contract.imeiSerial || '',
      permanentHouse: contract.permanentHouse || contract.currentHouse || '',
      permanentStreet: contract.permanentStreet || contract.currentStreet || '',
      permanentVillage: contract.permanentVillage || contract.currentVillage || '',
      permanentCommune: contract.permanentCommune || contract.currentCommune || '',
      permanentDistrict: contract.permanentDistrict || contract.currentDistrict || '',
      permanentProvince: contract.permanentProvince || contract.currentProvince || '',
    };
  }

  const data = contract.data || {};
  return {
    _id: contract._id,
    contractNumber: contract.contractNumber || '',
    customerNameKh: data.nameKh || data.nameEn || '',
    dateOfBirth: normalizeDateToIso(data.dob),
    idNumber: data.idNumber || '',
    idIssueDate: normalizeDateToIso(data.idCardValidFrom),
    signedDate: normalizeDateToIso(
      contract.approval?.date || contract.registrationDate || contract.createdAt,
    ),
    permanentHouse: data.permanentHouse || '',
    permanentStreet: data.permanentStreet || '',
    permanentVillage: data.permanentVillage || '',
    permanentCommune: data.permanentCommune || '',
    permanentDistrict: data.permanentDistrict || '',
    permanentProvince: data.permanentProvince || '',
    currentHouse: data.currentHouse || '',
    currentStreet: data.currentStreet || '',
    currentVillage: data.currentVillage || '',
    currentCommune: data.currentCommune || '',
    currentDistrict: data.currentDistrict || '',
    currentProvince: data.currentProvince || '',
    phoneBrand: data.brand || data.product || '',
    deviceModel: stripIPhonePrefix(data.deviceModel),
    color: englishColorName(data.color),
    serialNumber: data.serialNumber || '',
    amount: data.pawnPrice ?? '',
    rentalTerm: extractMonthsCount(data) || data.term || '',
    interestRate: data.interestRate ?? '',
    dailyLatePenalty: contract.dailyPenaltyAmount ?? '',
    marketPrice: data.marketPrice ?? '',
    hotSale: data.hotSale ?? '',
    isMainContract: true,
  };
}

function normalizeDateToIso(value) {
  return normalizeContractDateToIso(value);
}
