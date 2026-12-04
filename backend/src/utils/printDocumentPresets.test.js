import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizePrintDocumentPreset } from './printDocumentPresets.js';

test('normalizes a named preset and its selected PDF copy counts', () => {
  assert.deepEqual(normalizePrintDocumentPreset({
    title: '  Customer Pack  ',
    documents: [{ fileName: 'contract.pdf', copies: '2' }],
  }), {
    title: 'Customer Pack',
    normalizedTitle: 'customer pack',
    documents: [{ fileName: 'contract.pdf', copies: 2 }],
  });
});

test('rejects duplicate PDFs and unsafe paths', () => {
  assert.throws(() => normalizePrintDocumentPreset({
    title: 'Pack',
    documents: [
      { fileName: 'contract.pdf', copies: 1 },
      { fileName: 'contract.pdf', copies: 2 },
    ],
  }), { status: 400, message: 'PDF "contract.pdf" was selected more than once' });

  assert.throws(() => normalizePrintDocumentPreset({
    title: 'Pack',
    documents: [{ fileName: '../contract.pdf', copies: 1 }],
  }), { status: 400, message: 'Invalid PDF file name: ../contract.pdf' });
});

test('rejects missing selection and out-of-range copy counts', () => {
  assert.throws(() => normalizePrintDocumentPreset({ title: 'Pack', documents: [] }), {
    status: 400,
    message: 'Select between 1 and 100 PDF documents',
  });
  assert.throws(() => normalizePrintDocumentPreset({
    title: 'Pack',
    documents: [{ fileName: 'contract.pdf', copies: 51 }],
  }), { status: 400, message: 'Copies for "contract.pdf" must be between 1 and 50' });
});
