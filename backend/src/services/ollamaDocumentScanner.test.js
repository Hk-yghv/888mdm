import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeOllamaScanResult,
  resolveAddressFromSearch,
  scanDocumentImages,
  validateScanImages,
} from './ollamaDocumentScanner.js';

test('validates image types, count, and decoded size before sending them to Ollama', () => {
  assert.deepEqual(
    validateScanImages([{ mimeType: 'image/jpeg', data: Buffer.from('photo').toString('base64') }]),
    [{ mimeType: 'image/jpeg', data: Buffer.from('photo').toString('base64') }],
  );
  assert.throws(() => validateScanImages([]), /Upload between/);
  assert.throws(() => validateScanImages([{ mimeType: 'image/svg+xml', data: 'PHN2Zz4=' }]), /Use JPEG/);
  assert.throws(() => validateScanImages([{ mimeType: 'image/jpeg', data: '***' }]), /Use JPEG/);
  assert.throws(() => validateScanImages([{ mimeType: 'image/jpeg', data: 'AAAA=' }]), /Use JPEG/);
});

test('normalizes only recognized fields and uses the trailing model-number segment', () => {
  assert.deepEqual(normalizeOllamaScanResult({
    nameEn: ' HONG SODA ',
    gender: 'female',
    dob: '1998-02-06',
    modelNumber: 'MYW53LL/A',
    unknown: 'discarded',
    idNumber: 123,
  }), {
    nameEn: 'HONG SODA',
    nameKh: '',
    gender: 'Female',
    dob: '1998-02-06',
    idType: '',
    idNumber: '',
    idCardValidFrom: '',
    idCardExpiredDate: '',
    birthProvince: '',
    birthDistrict: '',
    birthCommune: '',
    birthVillage: '',
    permanentProvince: '',
    permanentDistrict: '',
    permanentCommune: '',
    permanentVillage: '',
    currentProvince: '',
    currentDistrict: '',
    currentCommune: '',
    currentVillage: '',
    deviceModel: '',
    modelNumber: 'A',
    version: '',
    serialNumber: '',
    capacity: '',
  });
});

test('sends every selected image to the local Ollama vision endpoint', async () => {
  let request;
  const fields = await scanDocumentImages([
    { mimeType: 'image/jpeg', data: 'Zmlyc3Q=' },
    { mimeType: 'image/png', data: 'c2Vjb25k' },
  ], {
    baseUrl: 'http://ollama.internal:11434/',
    model: 'vision-test',
    fetchImpl: async (url, options) => {
      request = { url, options, body: JSON.parse(options.body) };
      return {
        ok: true,
        json: async () => ({
          message: { content: JSON.stringify({ nameEn: 'HONG SODA', serialNumber: 'D3R4VHJC7' }) },
        }),
      };
    },
  });

  assert.equal(request.url, 'http://ollama.internal:11434/api/chat');
  assert.equal(request.body.model, 'vision-test');
  assert.deepEqual(request.body.messages[0].images, ['Zmlyc3Q=', 'c2Vjb25k']);
  assert.equal(fields.nameEn, 'HONG SODA');
  assert.equal(fields.serialNumber, 'D3R4VHJC7');
});

test('asks local Ollama to resolve only the supplied address using search evidence', async () => {
  let requestBody;
  const address = await resolveAddressFromSearch(
    { village: 'Old Village', commune: 'Old Commune' },
    [{ title: 'Current Commune', snippet: 'Village now belongs to Current Commune', url: 'https://example.gov.kh' }],
    {
      fetchImpl: async (_url, options) => {
        requestBody = JSON.parse(options.body);
        return {
          ok: true,
          json: async () => ({
            message: { content: JSON.stringify({ province: 'Province', commune: 'Current Commune', village: 'Village' }) },
          }),
        };
      },
    },
  );

  assert.equal(requestBody.messages[0].images, undefined);
  assert.match(requestBody.messages[0].content, /Old Village/);
  assert.equal(address.commune, 'Current Commune');
  assert.equal(address.village, 'Village');
  assert.equal(address.unknown, undefined);
});

test('rejects dates that are not valid calendar dates', () => {
  assert.equal(normalizeOllamaScanResult({ dob: '2026-02-30' }).dob, '');
  assert.equal(normalizeOllamaScanResult({ dob: '2026-02-28' }).dob, '2026-02-28');
});
