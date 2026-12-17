import Contract from '../models/Contract.js';
import { runWithTenantContext } from '../middleware/tenantContext.js';

const redemptionStatuses = ['pending_unenrole', 'redeemed'];
const redemptionTypes = ['Redeem', 'Renew', 'redeem', 'renew'];

export const CUSTOMER_PORTAL_ELIGIBLE_CONTRACT_FILTER = {
  $or: [
    { status: 'activated' },
    {
      status: { $in: redemptionStatuses },
      $or: [
        { 'redemption.type': { $in: redemptionTypes } },
        { 'redemption.status': { $in: redemptionTypes } },
      ],
    },
  ],
};

export function isEligibleCustomerPortalContract(contract) {
  if (contract?.status === 'activated') return true;
  return redemptionStatuses.includes(contract?.status)
    && redemptionTypes.includes(contract?.redemption?.type || contract?.redemption?.status);
}

export function getCustomerPortalTenantContext({ brandId, subBrandIds }) {
  const availableSubBrandIds = [...new Set((subBrandIds || []).map(String))];
  return {
    brandId: String(brandId),
    subBrandId: availableSubBrandIds[0] || '',
    availableSubBrandIds,
    allSubBrands: true,
    isSuperAdmin: false,
  };
}

export async function findEligibleCustomerContracts(customerId, scope) {
  const filter = {
    'data.customerId': customerId,
    ...CUSTOMER_PORTAL_ELIGIBLE_CONTRACT_FILTER,
  };
  const query = () => Contract.find(filter)
    .select('_id status contractNumber redemption data.customerId data.nameEn data.nameKh data.product data.deviceModel data.phones data.phone data.telephone data.telegramUid data.telegramPhone data.brandId data.subBrandId')
    .sort({ updatedAt: -1, _id: -1 })
    .lean()
    .exec();
  return scope
    ? runWithTenantContext(getCustomerPortalTenantContext(scope), query)
    : query();
}

export function getContractPhoneNumbers(contract) {
  const data = contract?.data || {};
  const values = [data.phones, data.phone, data.telephone].flatMap((value) => (
    Array.isArray(value) ? value : [value]
  ));
  return values
    .map((value) => (value && typeof value === 'object' ? value.phone : value))
    .filter((value) => typeof value === 'string' && value.trim())
    .map((value) => value.trim());
}

export function normalizeCustomerPhone(value) {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.startsWith('855')) return `0${digits.slice(3)}`;
  return digits;
}

export function matchesCustomerPortalTelegramLink(contract, telegramUserId, phone) {
  const data = contract?.data || {};
  const normalizedPhone = normalizeCustomerPhone(phone);
  return Boolean(normalizedPhone)
    && String(data.telegramUid || '') === String(telegramUserId)
    && normalizeCustomerPhone(data.telegramPhone) === normalizedPhone
    && getContractPhoneNumbers(contract)
      .some((contractPhone) => normalizeCustomerPhone(contractPhone) === normalizedPhone);
}

export function summarizeEligibleCustomer(contracts, customerId) {
  const contract = contracts[0];
  return {
    customerId,
    name: contract?.data?.nameKh || contract?.data?.nameEn || '',
    nameEn: contract?.data?.nameEn || '',
    nameKh: contract?.data?.nameKh || '',
    contractNumber: contract?.contractNumber || '',
    product: contract?.data?.product || '',
    deviceModel: contract?.data?.deviceModel || '',
    status: contract?.status || '',
    redemptionType: contract?.redemption?.type || contract?.redemption?.status || '',
    phoneHint: getContractPhoneNumbers(contract).map((phone) => phone.slice(-4)).find(Boolean) || '',
  };
}
