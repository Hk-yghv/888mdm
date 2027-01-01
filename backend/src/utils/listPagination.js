export const MAX_LIST_PAGE_SIZE = 500;

export function parseListPagination(query = {}) {
  if (query.paginate !== 'true') return null;

  const page = Number(query.page);
  const limit = Number(query.limit);
  if (!Number.isSafeInteger(page) || page < 1) {
    const error = new Error('Page must be a positive whole number');
    error.status = 400;
    throw error;
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > MAX_LIST_PAGE_SIZE) {
    const error = new Error(`Page size must be a whole number from 1 to ${MAX_LIST_PAGE_SIZE}`);
    error.status = 400;
    throw error;
  }
  const skip = (page - 1) * limit;
  if (!Number.isSafeInteger(skip)) {
    const error = new Error('Page is too large');
    error.status = 400;
    throw error;
  }
  return { page, limit, skip };
}

export async function executeListQuery(query, model, filter, pagination) {
  if (!pagination) {
    return { items: await query.lean().exec(), pagination: null };
  }
  const [items, totalCount] = await Promise.all([
    query.skip(pagination.skip).limit(pagination.limit).lean().exec(),
    model.countDocuments(filter),
  ]);
  return {
    items,
    pagination: { page: pagination.page, limit: pagination.limit, totalCount },
  };
}

export async function getMaxListOrderNumber(model, filter = {}) {
  const record = await model.findOne({ ...filter, orderNum: { $type: 'number' } })
    .sort({ orderNum: -1, _id: -1 })
    .select('orderNum')
    .lean()
    .exec();
  return Number.isSafeInteger(record?.orderNum) && record.orderNum > 0 ? record.orderNum : 0;
}

export function formatListResponse(field, result) {
  return {
    [field]: result.items,
    ...(result.pagination || {}),
  };
}

export function readListSearch(search) {
  if (search === undefined) return '';
  if (typeof search !== 'string') {
    const error = new Error('Search must be text');
    error.status = 400;
    throw error;
  }
  const value = search.trim();
  if (value.length > 200) {
    const error = new Error('Search must be 200 characters or fewer');
    error.status = 400;
    throw error;
  }
  return value;
}

export function buildListSearch(search, fields, stringifyFields = []) {
  const value = readListSearch(search);
  if (!value) return null;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const expression = new RegExp(escaped, 'i');
  return {
    $or: [
      ...fields.map((field) => ({ [field]: expression })),
      ...stringifyFields.map((field) => ({
        $expr: {
          $regexMatch: {
            input: { $convert: { input: `$${field}`, to: 'string', onError: '', onNull: '' } },
            regex: escaped,
            options: 'i',
          },
        },
      })),
    ],
  };
}
