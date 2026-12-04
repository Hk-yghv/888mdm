import assert from 'node:assert/strict';
import test from 'node:test';
import { formatImei, isValidImei } from './imei.js';

test('formats IMEI digits as 2-6-6-1 groups', () => {
    assert.equal(formatImei('123456789012345'), '12 345678 901234 5');
    assert.equal(formatImei('12 345678 901234 5'), '12 345678 901234 5');
});

test('limits IMEI input to 15 digits and requires the complete format', () => {
    assert.equal(formatImei('12345678901234599'), '12 345678 901234 5');
    assert.equal(isValidImei('12 345678 901234 5'), true);
    assert.equal(isValidImei('1 234567 890123 45'), false);
    assert.equal(isValidImei('12 345678 901234'), false);
});
