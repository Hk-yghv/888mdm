import assert from 'node:assert/strict';
import test from 'node:test';
import { getMailConfigDeviceHistory, getMailConfigDeviceSummary } from './mailConfigDevices.js';

const mailConfig = { id: 'config-1' };

test('counts each matching serial and IMEI pair once and treats Enroled and Pending Unenrole as active', () => {
  const contracts = [
    { _id: 'a', mailConfig, deviceStatus: 'Enroled', data: { serialNumber: 'S1', imei: 'I1' } },
    { _id: 'b', mailConfig, deviceStatus: 'Unenrole', data: { serialNumber: 'S1', imei: 'I1' } },
    { _id: 'c', mailConfig, deviceStatus: 'Pending Unenrole', data: { serialNumber: 'S2', imei: 'I2' } },
  ];

  assert.deepEqual(getMailConfigDeviceSummary('config-1', contracts), {
    attachedDeviceCount: 2,
    activeDeviceCount: 2,
    historicalDeviceCount: 2,
    status: 'Active',
  });
});

test('keeps historical device counts after unlinking and changes status to None when no linked device is active', () => {
  const contracts = [
    {
      _id: 'a',
      deviceStatus: 'Unenrole',
      data: { serialNumber: 'S1', imei: 'I1' },
      mailConfigHistory: [{ configId: 'config-1', linkedAt: '2026-01-01T00:00:00.000Z' }],
    },
  ];

  assert.deepEqual(getMailConfigDeviceSummary('config-1', contracts), {
    attachedDeviceCount: 0,
    activeDeviceCount: 0,
    historicalDeviceCount: 1,
    status: 'None',
  });
  assert.equal(getMailConfigDeviceHistory('config-1', contracts)[0].isAttached, false);
});

test('retains linked device identity if the contract device identifiers later change', () => {
  const contracts = [{
    _id: 'a',
    mailConfig: { ...mailConfig, linkedAt: '2026-02-01T00:00:00.000Z' },
    deviceStatus: 'Enroled',
    data: { serialNumber: 'S2', imei: 'I2' },
    mailConfigHistory: [{
      configId: 'config-1',
      serialNumber: 'S1',
      imei: 'I1',
      deviceStatus: 'Enroled',
      linkedAt: '2026-01-01T00:00:00.000Z',
    }],
  }];

  assert.deepEqual(getMailConfigDeviceSummary('config-1', contracts), {
    attachedDeviceCount: 1,
    activeDeviceCount: 1,
    historicalDeviceCount: 2,
    status: 'Active',
  });
  assert.deepEqual(
    getMailConfigDeviceHistory('config-1', contracts).map(({ serialNumber, isAttached }) => [serialNumber, isAttached]),
    [['S2', true], ['S1', false]],
  );
});
