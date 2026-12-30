import test from 'node:test';
import assert from 'node:assert/strict';
import { getContractSystemIdentifier } from './contractSystemIdentifier.js';

test('gets Contract Sys from the available contract field and ignores blank values', () => {
  assert.equal(getContractSystemIdentifier({
    contractSys: '  ',
    disbursement: { contractSys: ' DS-123 ' },
    data: { contractSys: 'DATA-123' },
  }), 'DS-123');
  assert.equal(getContractSystemIdentifier({ data: { contractSys: 'DATA-123' } }), 'DATA-123');
  assert.equal(getContractSystemIdentifier({}), '');
});
