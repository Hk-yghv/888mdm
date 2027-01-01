const SEARCH_URL = 'https://www.bing.com/search';
const ADDRESS_FIELDS = ['province', 'district', 'commune', 'village'];

function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function decodeHtml(value) {
  return String(value || '').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|lt|gt|nbsp|#39);/gi, (match, entity) => {
    if (entity[0] === '#') {
      const isHex = entity[1]?.toLowerCase() === 'x';
      const codePoint = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
      return Number.isInteger(codePoint)
        && codePoint >= 0
        && codePoint <= 0x10ffff
        && !(codePoint >= 0xd800 && codePoint <= 0xdfff)
        ? String.fromCodePoint(codePoint)
        : match;
    }
    return {
      amp: '&',
      quot: '"',
      lt: '<',
      gt: '>',
      nbsp: ' ',
      '#39': "'",
    }[entity.toLowerCase()] || match;
  });
}

function stripHtml(value) {
  return decodeHtml(String(value || '')
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

function getDestinationUrl(href) {
  const decodedHref = decodeHtml(href);
  try {
    const url = new URL(decodedHref, SEARCH_URL);
    if (url.hostname.endsWith('bing.com')) {
      const redirect = url.searchParams.get('u') || '';
      if (redirect.startsWith('a1')) {
        const destination = Buffer.from(redirect.slice(2), 'base64url').toString('utf8');
        const destinationUrl = new URL(destination);
        return ['http:', 'https:'].includes(destinationUrl.protocol) ? destinationUrl.href : '';
      }
    }
    return ['http:', 'https:'].includes(url.protocol) && !url.hostname.endsWith('bing.com')
      ? url.href
      : '';
  } catch {
    return '';
  }
}

export function parseBingAddressResults(html) {
  const results = [];
  const blocks = String(html || '').matchAll(
    /<li\b[^>]*class=["'][^"']*\bb_algo\b[^"']*["'][^>]*>([\s\S]*?)<\/li>/gi,
  );
  for (const [, block] of blocks) {
    const heading = block.match(/<h2\b[^>]*>\s*<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!heading) continue;
    const url = getDestinationUrl(heading[1]);
    const title = stripHtml(heading[2]);
    const snippet = stripHtml(block.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1]);
    if (!url || !title || results.some((result) => result.url === url)) continue;
    results.push({ title: title.slice(0, 240), snippet: snippet.slice(0, 600), url });
    if (results.length === 5) break;
  }
  return results;
}

function normalizeAddress(address) {
  if (!address || typeof address !== 'object' || Array.isArray(address)) {
    throw createError('A scanned address is required for online verification', 400);
  }
  const normalized = Object.fromEntries(ADDRESS_FIELDS.map((field) => {
    const value = typeof address[field] === 'string' ? address[field].trim() : '';
    if (value.length > 120) {
      throw createError('Address names must be 120 characters or fewer', 400);
    }
    return [field, value];
  }));
  if (!normalized.village && !normalized.commune) {
    throw createError('A village or commune name is required for online address verification', 400);
  }
  return normalized;
}

function createSearchQuery(address, searchLevel) {
  return [
    `"${address[searchLevel].replace(/"/g, '')}"`,
    ...(searchLevel === 'village' ? [address.commune] : []),
    address.district,
    address.province,
    'Cambodia',
  ].filter(Boolean).join(' ');
}

function normalizeSearchText(value) {
  return String(value || '').toLocaleLowerCase().replace(/[\s.,'"-]+/g, '');
}

function keepRelevantResults(results, name) {
  const normalizedName = normalizeSearchText(name);
  if (!normalizedName) return [];
  return results.filter((result) => (
    normalizeSearchText(`${result.title} ${result.snippet} ${result.url}`).includes(normalizedName)
  ));
}

async function fetchBingResults(query, fetchImpl) {
  const searchUrl = new URL(SEARCH_URL);
  searchUrl.searchParams.set('q', query);
  searchUrl.searchParams.set('setlang', 'en-US');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetchImpl(searchUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; ApplicantAddressLookup/1.0)' },
      signal: controller.signal,
    });
    if (!response.ok) {
      throw createError(`Bing address search returned HTTP ${response.status}`, 502);
    }
    let html;
    try {
      html = await response.text();
    } catch {
      throw createError('Could not read Bing address search results', 502);
    }
    return parseBingAddressResults(html);
  } catch (error) {
    if (error.status) throw error;
    if (error.name === 'AbortError') {
      throw createError('Bing address search timed out; review the address manually', 504);
    }
    throw createError('Could not connect to Bing address search; review the address manually', 502);
  } finally {
    clearTimeout(timeout);
  }
}

export async function searchCambodiaAddress(address, { fetchImpl = fetch } = {}) {
  const normalizedAddress = normalizeAddress(address);
  const firstSearchLevel = normalizedAddress.village ? 'village' : 'commune';
  let results = keepRelevantResults(
    await fetchBingResults(createSearchQuery(normalizedAddress, firstSearchLevel), fetchImpl),
    normalizedAddress[firstSearchLevel],
  );
  let searchedBy = firstSearchLevel;

  if (!results.length && firstSearchLevel === 'village' && normalizedAddress.commune) {
    searchedBy = 'commune';
    results = keepRelevantResults(
      await fetchBingResults(createSearchQuery(normalizedAddress, searchedBy), fetchImpl),
      normalizedAddress[searchedBy],
    );
  }

  return { address: normalizedAddress, results, searchedBy };
}
