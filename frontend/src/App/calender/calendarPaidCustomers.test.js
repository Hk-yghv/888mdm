import test from 'node:test';
import assert from 'node:assert/strict';
import { groupPaidCustomersByDate } from './calendarPaidCustomers.js';

test('groups unique customers by successful checked-payment date', () => {
    const contracts = [
        {
            _id: 'contract-1',
            data: { customerId: 'customer-1', nameEn: 'Customer One' },
            paymentSchedule: {
                rows: [{
                    payments: [
                        { status: 'Paid', date: '25-10-2026', checkedDate: '26-10-2026' },
                        { status: 'Paid off', date: '26-10-2026', checkedDate: '26-10-2026' },
                        { status: 'Pending Paid', date: '26-10-2026' },
                    ],
                }],
            },
        },
        {
            _id: 'contract-2',
            data: { customerId: 'customer-1', nameEn: 'Customer One' },
            paymentSchedule: {
                rows: [{ payments: [{ status: 'Paid', date: '26-10-2026' }] }],
            },
        },
        {
            _id: 'contract-3',
            status: 'redeemed',
            data: { customerId: 'customer-2', nameEn: 'Customer Two' },
            paymentSchedule: {
                rows: [{ payments: [{ status: 'Paid', date: '2026-10-26' }] }],
            },
        },
    ];

    const grouped = groupPaidCustomersByDate(contracts, '2026-10-01', '2026-10-31');

    assert.deepEqual(grouped.get('2026-10-26').map(({ id }) => id), ['customer-1', 'customer-2']);
    assert.equal(grouped.has('2026-10-25'), false);
});

test('ignores payments outside the visible calendar range and invalid dates', () => {
    const contracts = [{
        _id: 'contract-1',
        data: { customerId: 'customer-1' },
        paymentSchedule: {
            rows: [{
                payments: [
                    { status: 'Paid', date: '30-09-2026' },
                    { status: 'Paid', date: 'not-a-date' },
                ],
            }],
        },
    }];

    assert.equal(groupPaidCustomersByDate(contracts, '2026-10-01', '2026-10-31').size, 0);
});
