const ACTIVATED_EDITABLE_DATA_FIELDS = [
  'nameEn',
  'nameKh',
  'gender',
  'dob',
  'phones',
  'idType',
  'idTypeId',
  'idNumber',
  'idCardValidFrom',
  'idCardExpiredDate',
  'relativePhones',
  'currentProvince',
  'currentDistrict',
  'currentCommune',
  'currentVillage',
  'currentStreet',
  'currentHouse',
  'permanentProvince',
  'permanentDistrict',
  'permanentCommune',
  'permanentVillage',
  'permanentStreet',
  'permanentHouse',
  'birthProvince',
  'birthDistrict',
  'birthCommune',
  'birthVillage',
  'birthStreet',
  'birthHouse',
  'deviceModel',
  'modelId',
  'color',
  'colorId',
  'version',
  'capacity',
  'modelNumber',
  'modelNumberId',
  'capacityId',
  'serialNumber',
  'imei',
  'marketPrice',
  'hotSale',
  'historyService',
];

function isValidRelativePhone(relative) {
  return typeof relative === 'string'
    || (relative && typeof relative === 'object' && !Array.isArray(relative)
      && ['name', 'phone', 'relationship'].every((key) => typeof relative[key] === 'string'));
}

function isValidHistoryService(entry) {
  return entry
    && typeof entry === 'object'
    && !Array.isArray(entry)
    && ['settingId', 'name', 'status', 'description'].every((key) => typeof entry[key] === 'string')
    && (entry.statusSettingId === undefined || typeof entry.statusSettingId === 'string')
    && (entry.legacy === undefined || typeof entry.legacy === 'boolean');
}

function invalidFieldError(field) {
  const error = new Error(`${field} has an invalid value`);
  error.status = 400;
  return error;
}

export function getActivatedContractEditFields(data) {
  const editableFields = ACTIVATED_EDITABLE_DATA_FIELDS
    .filter((field) => Object.prototype.hasOwnProperty.call(data, field));
  const values = {};

  for (const field of editableFields) {
    const value = data[field];
    const isValidValue = field === 'phones'
      ? Array.isArray(value) && value.every((phone) => typeof phone === 'string')
      : field === 'relativePhones'
        ? Array.isArray(value) && value.every(isValidRelativePhone)
        : field === 'historyService'
          ? Array.isArray(value) && value.every(isValidHistoryService)
          : typeof value === 'string';
    if (!isValidValue) throw invalidFieldError(field);

    values[`data.${field}`] = field === 'relativePhones'
      ? value.map((relative) => (
        typeof relative === 'string'
          ? relative.trim()
          : {
            name: relative.name.trim(),
            phone: relative.phone.trim(),
            relationship: relative.relationship.trim(),
          }
      ))
      : field === 'historyService'
        ? value.map((entry) => ({
          settingId: entry.settingId.trim(),
          ...(entry.statusSettingId ? { statusSettingId: entry.statusSettingId.trim() } : {}),
          name: entry.name.trim(),
          status: entry.status.trim(),
          description: entry.description.trim(),
          ...(entry.legacy ? { legacy: true } : {}),
        }))
        : Array.isArray(value)
          ? value.map((item) => item.trim())
          : value.trim();
  }

  return values;
}
