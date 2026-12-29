import test from 'node:test';
import assert from 'node:assert/strict';
import { getActivatedContractEditFields } from './activatedContractEdit.js';

test('accepts and saves empty Activated History Service arrays', () => {
  assert.deepEqual(getActivatedContractEditFields({
    historyService: [],
    deviceModel: 'Model A',
    marketPrice: '1200',
    hotSale: '1050',
  }), {
    'data.historyService': [],
    'data.deviceModel': 'Model A',
    'data.marketPrice': '1200',
    'data.hotSale': '1050',
  });
});

test('trims and preserves selected Activated History Service details', () => {
  assert.deepEqual(getActivatedContractEditFields({
    historyService: [{
      settingId: ' service-1 ',
      statusSettingId: ' status-1 ',
      name: ' Screen Repair ',
      status: ' Replaced ',
      description: ' Customer note ',
      legacy: true,
    }],
  }), {
    'data.historyService': [{
      settingId: 'service-1',
      statusSettingId: 'status-1',
      name: 'Screen Repair',
      status: 'Replaced',
      description: 'Customer note',
      legacy: true,
    }],
  });
});

test('rejects malformed Activated History Service entries', () => {
  assert.throws(
    () => getActivatedContractEditFields({ historyService: [{ name: 'Incomplete' }] }),
    { status: 400, message: 'historyService has an invalid value' },
  );
});
