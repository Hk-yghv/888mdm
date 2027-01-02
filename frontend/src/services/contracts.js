import { listNames } from './names';
import { updateConfiguredNameDisplays } from '../utils/nameDisplay';
import { apiRequest, apiRequestBlob } from './apiClient';

async function request(path, options = {}) {
  return apiRequest(path, options);
}

export async function getContractTodayCounts() {
  const payload = await request('/contracts/today-counts');
  const allowedKeys = new Set([
    'applicant',
    'approval',
    'activate',
    'redeem',
    'reject',
    'terminate',
    'comment',
  ]);
  if (
    !payload
    || typeof payload !== 'object'
    || !payload.counts
    || typeof payload.counts !== 'object'
    || Array.isArray(payload.counts)
  ) {
    throw new Error('The server returned invalid Contract menu counts');
  }

  return Object.fromEntries(Object.entries(payload.counts).map(([key, count]) => {
    if (!allowedKeys.has(key) || !Number.isSafeInteger(count) || count < 0) {
      throw new Error('The server returned invalid Contract menu counts');
    }
    return [key, count];
  }));
}

export async function listContracts(stage, { includeAllSubBrands = false } = {}) {
  const params = new URLSearchParams({ stage });
  if (includeAllSubBrands) params.set('allSubBrands', 'true');
  const [payload, names] = await Promise.all([
    request(`/contracts?${params}`),
    listNames(),
  ]);
  return updateConfiguredNameDisplays(payload.contracts, names);
}

export async function listContractsPage(stage, {
  includeAllSubBrands = false,
  page = 1,
  limit = 10,
  search = '',
  fromDate = '',
  toDate = '',
  dateField = '',
  redemptionStatus = '',
  redemptionType = '',
  deviceStatus = '',
} = {}) {
  const params = new URLSearchParams({
    stage,
    paginate: 'true',
    page: String(page),
    limit: String(limit),
  });
  if (includeAllSubBrands) params.set('allSubBrands', 'true');
  if (search) params.set('search', search);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  if (dateField) params.set('dateField', dateField);
  if (redemptionStatus) params.set('redemptionStatus', redemptionStatus);
  if (redemptionType) params.set('redemptionType', redemptionType);
  if (deviceStatus) params.set('deviceStatus', deviceStatus);

  const [payload, names] = await Promise.all([
    request(`/contracts?${params}`),
    listNames(),
  ]);
  if (
    !Array.isArray(payload.contracts)
    || !Number.isSafeInteger(payload.totalCount)
    || payload.totalCount < 0
    || payload.page !== page
    || payload.limit !== limit
    || typeof payload.cursor !== 'string'
    || !Number.isFinite(Date.parse(payload.cursor))
  ) {
    throw new Error('The server returned an invalid paginated contract list');
  }
  return {
    contracts: updateConfiguredNameDisplays(payload.contracts, names),
    totalCount: payload.totalCount,
    cursor: payload.cursor,
  };
}

export async function listContractChanges(stage, {
  cursor,
  includeAllSubBrands = false,
  page = 1,
  limit = 10,
  search = '',
  fromDate = '',
  toDate = '',
  dateField = '',
  redemptionStatus = '',
  redemptionType = '',
  deviceStatus = '',
} = {}) {
  if (!cursor || !Number.isFinite(Date.parse(cursor))) {
    throw new Error('A valid contract update cursor is required');
  }
  const params = new URLSearchParams({
    stage,
    paginate: 'true',
    changesSince: cursor,
    page: String(page),
    limit: String(limit),
  });
  if (includeAllSubBrands) params.set('allSubBrands', 'true');
  if (search) params.set('search', search);
  if (fromDate) params.set('fromDate', fromDate);
  if (toDate) params.set('toDate', toDate);
  if (dateField) params.set('dateField', dateField);
  if (redemptionStatus) params.set('redemptionStatus', redemptionStatus);
  if (redemptionType) params.set('redemptionType', redemptionType);
  if (deviceStatus) params.set('deviceStatus', deviceStatus);

  const [payload, names] = await Promise.all([
    request(`/contracts?${params}`),
    listNames(),
  ]);
  if (
    !Array.isArray(payload.contracts)
    || !Array.isArray(payload.removedIds)
    || !Number.isSafeInteger(payload.totalCount)
    || payload.totalCount < 0
    || payload.page !== page
    || payload.limit !== limit
    || typeof payload.cursor !== 'string'
    || !Number.isFinite(Date.parse(payload.cursor))
  ) {
    throw new Error('The server returned an invalid contract update list');
  }
  return {
    contracts: updateConfiguredNameDisplays(payload.contracts, names),
    removedIds: payload.removedIds.map(String),
    totalCount: payload.totalCount,
    cursor: payload.cursor,
  };
}

export async function searchCustomers(search = '') {
  const params = new URLSearchParams({ search });
  const payload = await request(`/contracts/customers?${params}`);
  return payload.customers;
}

export async function scanApplicantDocuments(images) {
  const payload = await request('/scan/extract', {
    method: 'POST',
    body: JSON.stringify({ images }),
  });
  if (!payload.fields || typeof payload.fields !== 'object' || Array.isArray(payload.fields)) {
    throw new Error('The server returned invalid document scan results');
  }
  return payload.fields;
}

export async function resolveApplicantAddress(address) {
  const payload = await request('/scan/resolve-address', {
    method: 'POST',
    body: JSON.stringify({ address }),
  });
  if (
    !payload.address
    || typeof payload.address !== 'object'
    || Array.isArray(payload.address)
    || !Array.isArray(payload.results)
  ) {
    throw new Error('The server returned invalid address search results');
  }
  return payload;
}

export async function listPhoneDirectoryCustomers() {
  const payload = await request('/contracts/customers?all=true');
  if (!Array.isArray(payload.customers)) {
    throw new Error('The server returned an invalid customer phone directory');
  }
  return payload.customers;
}

export async function getCustomerDetails(customerId) {
  if (!customerId) throw new Error('A Customer ID is required');
  const payload = await request(`/contracts/customer/${encodeURIComponent(customerId)}`);
  if (!Array.isArray(payload.contracts) || !payload.contracts.length) {
    throw new Error("The server did not return this customer's contract history");
  }
  return payload;
}

export async function getLastCustomerIdNumber() {
  const payload = await request('/contracts/customer-id/last-number');
  if (!Number.isSafeInteger(payload.lastNumber) || payload.lastNumber < 0) {
    throw new Error('The server did not return a valid Customer ID number');
  }
  return payload.lastNumber;
}

export async function getNextDvReceiptNumber(contractId, date) {
  if (!contractId) throw new Error('A contract is required to generate a DV.Receipt number');
  if (!date) throw new Error('A Payment Date is required to generate a DV.Receipt number');
  const params = new URLSearchParams({ contractId, date });
  const payload = await request(`/contracts/dv-receipt/next?${params}`);
  if (typeof payload.dvReceipt !== 'string' || !/^[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*-\d+$/.test(payload.dvReceipt)) {
    throw new Error('The server did not return a valid DV.Receipt number');
  }
  return payload.dvReceipt;
}

export async function getNextOrReceiptNumber(contractId, date) {
  if (!contractId) throw new Error('A contract is required to generate an OR.Receipt number');
  if (!date) throw new Error('A Payment Date is required to generate an OR.Receipt number');
  const params = new URLSearchParams({ contractId, date });
  const payload = await request(`/contracts/or-receipt/next?${params}`);
  if (typeof payload.orReceipt !== 'string' || !/^[A-Za-z0-9]+(?:[.-][A-Za-z0-9]+)*-\d+$/.test(payload.orReceipt)) {
    throw new Error('The server did not return a valid OR.Receipt number');
  }
  return payload.orReceipt;
}

export async function submitInstallmentPayment(contractId, month, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/payment`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function addInstallmentMoreCharge(contractId, month, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/more`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function submitInstallmentPenalty(contractId, month, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/penalty`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function submitInstallmentPayoff(contractId, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/payoff`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function checkInstallmentPayment(contractId, month, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/payment/check`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function rejectInstallmentPayment(contractId, month, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/payment/reject`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function checkRedeemMorePayment(contractId, paymentId, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/redeem-more/${encodeURIComponent(paymentId)}/check`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function rejectRedeemMorePayment(contractId, paymentId, details) {
  return request(`/contracts/${encodeURIComponent(contractId)}/redeem-more/${encodeURIComponent(paymentId)}/reject`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function waiveInstallmentPenalty(contractId, month, days) {
  return request(`/contracts/${encodeURIComponent(contractId)}/installments/${encodeURIComponent(month)}/waive-penalty`, {
    method: 'PATCH',
    body: JSON.stringify({ days }),
  });
}

export async function createContract({
  action,
  data,
  createBy,
  executedBy,
  registrationsBy,
  date,
  time,
  generatedCustomerId,
  autoSave,
}) {
  return request('/contracts', {
    method: 'POST',
    body: JSON.stringify({ action, data, createBy, executedBy, registrationsBy, date, time, generatedCustomerId, autoSave }),
  });
}

export async function getContractById(id, options = {}) {
  const { signal } = options;
  return request(`/contracts/${encodeURIComponent(id)}`, { signal });
}

export async function updateContract(id, { data, createBy }) {
  return request(`/contracts/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    body: JSON.stringify({ data, createBy }),
  });
}

export async function applyContractAction(id, details) {
  return request(`/contracts/${encodeURIComponent(id)}/actions`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function updateContractLinks(id, details) {
  return request(`/contracts/${encodeURIComponent(id)}/links`, {
    method: 'PATCH',
    body: JSON.stringify(details),
  });
}

export async function updateHistoryPaymentImage(id, details) {
  return request(`/contracts/${encodeURIComponent(id)}/history-image/upload`, {
    method: 'POST',
    body: JSON.stringify(details),
  });
}

export async function deleteHistoryPaymentImage(id, details) {
  return request(`/contracts/${encodeURIComponent(id)}/history-image`, {
    method: 'DELETE',
    body: JSON.stringify(details),
  });
}

export async function getHistoryPaymentImage(id, imageId) {
  return apiRequestBlob(`/contracts/${encodeURIComponent(id)}/history-image/${encodeURIComponent(imageId)}`);
}
