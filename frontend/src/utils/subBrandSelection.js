export function getSubBrandSelectionKey(accountId, brandId) {
  return `activeSubBrandSelection:${accountId}:${brandId}`;
}

export function resolveSubBrandSelection(savedSelection, subBrandIds) {
  if (savedSelection === 'all' && subBrandIds.length) return 'all';
  return subBrandIds.includes(savedSelection) ? savedSelection : subBrandIds[0] || '';
}
