export function getContractSystemIdentifier(contract = {}) {
  const candidates = [
    contract.contractSys,
    contract.disbursement?.contractSys,
    contract.data?.contractSys,
  ];

  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined) continue;
    const identifier = String(candidate).trim();
    if (identifier) return identifier;
  }

  return '';
}
