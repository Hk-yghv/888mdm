import test from 'node:test';
import assert from 'node:assert/strict';
import { groupContractCustomersByDate } from './calendarContractCustomers.js';

test('groups unique contracted customers by disbursement date, including redeemed contracts', () => {
    const contracts = [
        {
            _id: 'contract-1',
            data: { customerId: 'customer-1', nameEn: 'Customer One' },
            disbursement: { date: '26-10-2026' },
        },
        {
            _id: 'contract-2',
            data: { customerId: 'customer-1', nameEn: 'Customer One' },
            disbursement: { date: '2026-10-26' },
        },
        {
            _id: 'contract-3',
            status: 'redeemed',
            data: { customerId: 'customer-2', nameEn: 'Customer Two' },
            disbursement: { date: '27-10-2026' },
        },
    ];

    const grouped = groupContractCustomersByDate(contracts, '2026-10-01', '2026-10-31');

    assert.deepEqual(grouped.get('2026-10-26').map(({ id }) => id), ['customer-1']);
    assert.deepEqual(grouped.get('2026-10-27').map(({ id }) => id), ['customer-2']);
});

test('ignores contracts without a disbursement date or outside the visible calendar range', () => {
    const contracts = [{
        _id: 'contract-1',
        data: { customerId: 'customer-1' },
        paymentSchedule: { rows: [{ payments: [{ status: 'Paid', date: '2026-10-10' }] }] },
    }, {
        _id: 'contract-2',
        data: { customerId: 'customer-2' },
        disbursement: { date: '30-09-2026' },
    }, {
        _id: 'contract-3',
        data: { customerId: 'customer-3' },
        disbursement: { date: 'not-a-date' },
    }];

    assert.equal(groupContractCustomersByDate(contracts, '2026-10-01', '2026-10-31').size, 0);
});
