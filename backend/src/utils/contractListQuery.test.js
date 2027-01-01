import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPendingUnenroleFilter,
  buildRedeemListFilter,
  buildRedeemedUnenroledFilter,
  parseContractListQuery,
} from './contractListQuery.js';

test('builds a bounded prefix-search query and page window', () => {
  const result = parseContractListQuery({
    paginate: 'true',
    page: '3',
    limit: '25',
    search: 'ID-10',
  });

  assert.equal(result.page, 3);
  assert.equal(result.limit, 25);
  assert.equal(result.skip, 50);
  assert.deepEqual(result.filter.$or[0], { contractNumber: /^ID-10/ });
  assert.deepEqual(result.filter.$or.at(-1), { 'data.serialNumber': /^ID-10/ });
});

test('validates Redeem list status filters', () => {
  const result = parseContractListQuery({
    paginate: 'true',
    redemptionStatus: 'Pending',
    redemptionType: 'Renew',
    deviceStatus: 'Enroled',
  }, {
    allowedRedemptionStatuses: ['Pending', 'Redeem', 'Renew'],
    allowedRedemptionTypes: ['Redeem', 'Renew'],
    allowedDeviceStatuses: ['Pending Unenrole', 'Enroled', 'Unenrole'],
  });

  assert.equal(result.redemptionStatus, 'Pending');
  assert.equal(result.redemptionType, 'Renew');
  assert.equal(result.deviceStatus, 'Enroled');
  assert.throws(() => parseContractListQuery({
    paginate: 'true',
    redemptionStatus: 'Unknown',
  }, {
    allowedRedemptionStatuses: ['Pending', 'Redeem', 'Renew'],
  }), /redemptionStatus is not supported/);
  assert.throws(() => parseContractListQuery({
    paginate: 'true',
    deviceStatus: 'Unknown',
  }, {
    allowedDeviceStatuses: ['Pending Unenrole', 'Enroled', 'Unenrole'],
  }), /deviceStatus is not supported/);
  assert.throws(() => parseContractListQuery({
    paginate: 'true',
    redemptionType: 'Unknown',
  }, {
    allowedRedemptionTypes: ['Redeem', 'Renew'],
  }), /redemptionType is not supported/);
});

test('builds Redeem and device status filters together', () => {
  assert.deepEqual(buildRedeemListFilter({
    redemptionStatus: 'Pending',
    deviceStatus: 'Enroled',
  }), {
    $and: [
      { status: 'pending_redeem' },
      { deviceStatus: 'Enroled' },
    ],
  });
  assert.deepEqual(buildRedeemListFilter({
    redemptionStatus: 'Renew',
    deviceStatus: 'Pending Unenrole',
  }), {
    $and: [
      { 'redemption.type': 'Renew' },
      { deviceStatus: 'Pending Unenrole' },
    ],
  });
  assert.deepEqual(buildRedeemListFilter({
    redemptionStatus: 'Pending',
    redemptionType: 'Renew',
  }), {
    $and: [
      { status: 'pending_redeem' },
      { 'redemption.type': 'Renew' },
    ],
  });
  assert.deepEqual(buildRedeemListFilter({ redemptionType: 'Redeem' }), {
    $and: [
      { 'redemption.type': { $ne: 'Renew' } },
    ],
  });
});

test('filters Pending Unenrole contracts by their contract or device status', () => {
  assert.deepEqual(buildPendingUnenroleFilter(), {
    $or: [
      { status: 'pending_unenrole' },
      { status: 'redeemed', deviceStatus: 'Pending Unenrole' },
    ],
  });
});

test('filters completed Unenrole contracts by device status', () => {
  assert.deepEqual(buildRedeemedUnenroledFilter(), {
    status: 'redeemed',
    deviceStatus: 'Unenrole',
  });
});

test('omits Redeem filters when both statuses are set to All', () => {
  assert.deepEqual(buildRedeemListFilter({
    redemptionStatus: '',
    deviceStatus: '',
  }), {});
});

test('includes complete Cambodia-local calendar days in date filters', () => {
  const result = parseContractListQuery({
    paginate: 'true',
    fromDate: '2026-03-20',
    toDate: '2026-03-21',
  });

  assert.equal(result.filter.createdAt.$gte.toISOString(), '2026-03-19T17:00:00.000Z');
  assert.equal(result.filter.createdAt.$lt.toISOString(), '2026-03-21T17:00:00.000Z');
});

test('filters Registration Date from day-first and year-first stored dates', () => {
  const result = parseContractListQuery({
    paginate: 'true',
    fromDate: '2026-03-20',
    toDate: '2026-03-21',
    dateField: 'registrationDate',
  }, { allowedDateFields: ['createdAt', 'registrationDate'] });

  const [startCondition, endCondition] = result.filter.$expr.$and;
  const dateExpression = startCondition.$gte[0];
  assert.equal(dateExpression.$switch.branches[1].then.$dateFromString.format, '%d-%m-%Y');
  assert.equal(dateExpression.$switch.branches[2].then.$dateFromString.format, '%Y-%m-%d');
  assert.equal(startCondition.$gte[1].toISOString(), '2026-03-19T17:00:00.000Z');
  assert.equal(endCondition.$lt[1].toISOString(), '2026-03-21T17:00:00.000Z');
});

test('rejects invalid pagination and date ranges', () => {
  assert.throws(() => parseContractListQuery({ paginate: 'true', page: '0' }), /page must be between/);
  assert.throws(() => parseContractListQuery({ paginate: 'true', limit: '501' }), /limit must be between/);
  assert.throws(() => parseContractListQuery({
    paginate: 'true',
    fromDate: '2026-03-22',
    toDate: '2026-03-21',
  }), /fromDate must be on or before toDate/);
  assert.throws(() => parseContractListQuery({
    paginate: 'true',
    dateField: 'registrationDate',
  }), /dateField is not supported/);
});

test('keeps existing full-list callers unchanged unless pagination is requested', () => {
  assert.equal(parseContractListQuery({ stage: 'all' }), null);
});
