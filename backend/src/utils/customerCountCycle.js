export function buildCustomerCountCycle(historyContracts) {
  const countByBrand = new Map();
  const cycleByBrandAndCustomer = new Map();
  const metadataByContractId = new Map();

  for (const contract of historyContracts) {
    if (contract.status !== 'activated') continue;

    const brand = String(contract.data?.brand || '').trim().toLowerCase();
    const customerId = String(contract.data?.customerId || '').trim().toLowerCase();
    if (!brand || !customerId) continue;

    const brandCustomers = countByBrand.get(brand) || new Map();
    if (!brandCustomers.has(customerId)) {
      brandCustomers.set(customerId, brandCustomers.size + 1);
    }
    countByBrand.set(brand, brandCustomers);

    const brandCustomerKey = `${brand}\0${customerId}`;
    const cycle = (cycleByBrandAndCustomer.get(brandCustomerKey) || 0) + 1;
    cycleByBrandAndCustomer.set(brandCustomerKey, cycle);
    metadataByContractId.set(String(contract._id), {
      customerCount: brandCustomers.get(customerId),
      cycle,
    });
  }

  return metadataByContractId;
}
