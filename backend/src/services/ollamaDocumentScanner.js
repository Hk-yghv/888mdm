const MAX_IMAGE_COUNT = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const FIELD_KEYS = [
  'nameEn',
  'nameKh',
  'gender',
  'dob',
  'idType',
  'idNumber',
  'idCardValidFrom',
  'idCardExpiredDate',
  'birthProvince',
  'birthDistrict',
  'birthCommune',
  'birthVillage',
  'permanentProvince',
  'permanentDistrict',
  'permanentCommune',
  'permanentVillage',
  'currentProvince',
  'currentDistrict',
  'currentCommune',
  'currentVillage',
  'deviceModel',
  'modelNumber',
  'version',
  'serialNumber',
  'capacity',
];

function createError(message, status) {
  const error = new Error(message);
  error.status = status;
  return error;
}

export function validateScanImages(images) {
  if (!Array.isArray(images) || images.length === 0 || images.length > MAX_IMAGE_COUNT) {
    throw createError(`Upload between 1 and ${MAX_IMAGE_COUNT} images`, 400);
  }

  return images.map((image) => {
    if (!image || typeof image !== 'object' || Array.isArray(image)) {
      throw createError('Each uploaded image must include a MIME type and base64 data', 400);
    }
    const mimeType = String(image.mimeType || '').toLowerCase();
    const data = String(image.data || '');
    const decoded = Buffer.from(data, 'base64');
    const canonicalBase64 = decoded.toString('base64');
    if (!ALLOWED_IMAGE_TYPES.has(mimeType)
      || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)
      || (data !== canonicalBase64 && data !== canonicalBase64.replace(/=+$/, ''))) {
      throw createError('Use JPEG, PNG, or WebP images', 400);
    }
    const imageBytes = decoded.length;
    if (!imageBytes || imageBytes > MAX_IMAGE_BYTES) {
      throw createError('Each image must be smaller than 4 MB', 413);
    }
    return { mimeType, data };
  });
}

function getString(value, maxLength = 200) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function getDate(value) {
  const date = getString(value, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const parsed = new Date(`${date}T00:00:00.000Z`);
  return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === date ? date : '';
}

export function normalizeOllamaScanResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw createError('Ollama returned an invalid extraction result', 502);
  }

  const fields = {};
  FIELD_KEYS.forEach((key) => {
    const maxLength = key === 'nameKh' ? 200 : 120;
    fields[key] = ['dob', 'idCardValidFrom', 'idCardExpiredDate'].includes(key)
      ? getDate(value[key])
      : getString(value[key], maxLength);
  });

  const gender = fields.gender.toLowerCase();
  fields.gender = ['male', 'female', 'other'].includes(gender)
    ? gender[0].toUpperCase() + gender.slice(1)
    : '';
  const modelNumberParts = fields.modelNumber.split('/');
  fields.modelNumber = modelNumberParts[modelNumberParts.length - 1].trim() || fields.modelNumber;
  return fields;
}

function parseModelContent(content) {
  if (typeof content !== 'string') {
    throw createError('Ollama returned an empty extraction result', 502);
  }
  const json = content.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    return JSON.parse(json);
  } catch {
    throw createError('Ollama returned unreadable JSON; try a clearer image', 502);
  }
}

async function requestOllamaJson(prompt, images, {
  fetchImpl = fetch,
  baseUrl = process.env.OLLAMA_BASE_URL || 'http://127.0.0.1:11434',
  model = process.env.OLLAMA_VISION_MODEL || 'qwen2.5vl:3b',
} = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 120_000);
  try {
    const response = await fetchImpl(`${baseUrl.replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        stream: false,
        format: 'json',
        options: { temperature: 0 },
        messages: [{
          role: 'user',
          content: prompt,
          ...(images.length ? { images: images.map(({ data }) => data) } : {}),
        }],
      }),
    });

    if (!response.ok) {
      throw createError(
        `Ollama returned HTTP ${response.status}. Check that the configured vision model is installed.`,
        502,
      );
    }

    let result;
    try {
      result = await response.json();
    } catch {
      throw createError('Ollama returned an invalid response; try again or check the Ollama logs', 502);
    }
    return parseModelContent(result?.message?.content);
  } catch (error) {
    if (error.status) throw error;
    if (error.name === 'AbortError') {
      throw createError('Ollama took too long to scan these images; try fewer or smaller images', 504);
    }
    throw createError('Could not connect to Ollama. Check OLLAMA_BASE_URL and that Ollama is running.', 503);
  } finally {
    clearTimeout(timeout);
  }
}

export async function scanDocumentImages(images, options = {}) {
  const prompt = [
    'Read the attached images. They may show a Cambodian national ID card, a phone About screen, or both.',
    'Return one JSON object containing exactly these string keys:',
    FIELD_KEYS.join(', '),
    'Extract only text visibly present in the images. Use an empty string when a value is absent, ambiguous, or unreadable. Never guess.',
    'For dates use YYYY-MM-DD. Use Male, Female, or Other for gender.',
    'For a national-ID MRZ YYMMDD birth date, use 19YY; for a card-validity date use 20YY unless clearly contradicted by printed text.',
    'For Cambodian addresses, extract only the printed administrative names at each level (province, district, commune, village), preserving the language shown.',
    'Map registered address to permanent* fields, place of birth to birth* fields, and a separately labeled current address to current* fields.',
    'For deviceModel use the marketing model name. For modelNumber use only the segment after the final slash when a slash is printed; otherwise use the full displayed model number.',
    'Return JSON only.',
  ].join(' ');

  return normalizeOllamaScanResult(await requestOllamaJson(prompt, images, options));
}

export async function resolveAddressFromSearch(address, searchResults, options = {}) {
  const prompt = [
    'Identify the current Cambodian administrative address corresponding to the supplied older printed address.',
    'Use only the search result evidence provided below. Return a JSON object with exactly these string keys: province, district, commune, village.',
    'Use names only when supported by the evidence; use an empty string when uncertain. Do not invent or infer a place name.',
    `Older address: ${JSON.stringify(address)}`,
    `Bing search result evidence: ${JSON.stringify(searchResults.map(({ title, snippet, url }) => ({ title, snippet, url })))}`,
    'Return JSON only.',
  ].join('\n');
  const result = await requestOllamaJson(prompt, [], options);
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw createError('Ollama returned an invalid address suggestion', 502);
  }
  return Object.fromEntries(['province', 'district', 'commune', 'village'].map((key) => (
    [key, getString(result[key], 120)]
  )));
}
