export function wouldCreateHierarchyCycle(rows, nodeId, parentId) {
  if (!parentId) return false;
  const parentById = new Map(rows.map((row) => [String(row._id), row.parentId ? String(row.parentId) : null]));
  let currentId = String(parentId);
  const visited = new Set();

  while (currentId) {
    if (currentId === String(nodeId) || visited.has(currentId)) return true;
    visited.add(currentId);
    currentId = parentById.get(currentId) || null;
  }
  return false;
}
