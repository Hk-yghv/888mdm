import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { listPhoneDirectoryCustomers } from '../../services/contracts';
import { normalizeRelativePhones } from '../../utils/relativePhones';
import Route from '../../routes/Routes.json';
import CustomerIdLink from './CustomerIdLink';

function getPhones(value) {
    const entries = Array.isArray(value) ? value : value ? [value] : [];
    return entries.map((entry) => (
        typeof entry === 'string'
            ? entry.trim()
            : typeof entry?.phone === 'string'
                ? entry.phone.trim()
                : ''
    )).filter(Boolean);
}

function getCustomerName(customer) {
    return [customer.nameEn, customer.nameKh].filter(Boolean).join(' - ') || '—';
}

export default function CustomerPhoneNumbers() {
    const [customers, setCustomers] = useState([]);
    const [search, setSearch] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadCustomers = useCallback(() => {
        setLoading(true);
        setError('');
        listPhoneDirectoryCustomers()
            .then(setCustomers)
            .catch((requestError) => setError(requestError.message || 'Unable to load customer phone numbers.'))
            .finally(() => setLoading(false));
    }, []);

    useEffect(() => {
        loadCustomers();
    }, [loadCustomers]);

    const phoneRows = useMemo(() => customers.flatMap((customer) => {
        const customerId = String(customer.customerId || '');
        const customerName = getCustomerName(customer);
        const rows = getPhones(customer.phones).map((phone, index) => ({
            key: `${customerId}-customer-${phone}-${index}`,
            customerId,
            customerName,
            phone,
            contactType: 'Customer',
            relationship: '',
        }));
        normalizeRelativePhones(customer.relativePhones).forEach((relative, index) => {
            if (!relative.phone.trim()) return;
            rows.push({
                key: `${customerId}-relative-${relative.phone}-${index}`,
                customerId,
                customerName,
                phone: relative.phone.trim(),
                contactType: 'Relative',
                relationship: relative.relationship,
            });
        });
        return rows;
    }), [customers]);

    const visibleRows = useMemo(() => {
        const query = search.trim().toLowerCase();
        if (!query) return phoneRows;
        return phoneRows.filter((row) => (
            [row.customerId, row.customerName, row.phone, row.contactType, row.relationship]
                .some((value) => String(value).toLowerCase().includes(query))
        ));
    }, [phoneRows, search]);

    return (
        <main className="flex min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-4 md:p-6">
            <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Phone number</h1>
                    <p className="mt-1 text-sm text-gray-500">Customer and relative contact numbers</p>
                </div>
                <input
                    type="search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                    placeholder="Search customer or phone number"
                    aria-label="Search phone numbers"
                    className="w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-100"
                />
            </header>

            {error && (
                <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    <span>{error}</span>
                    <button type="button" onClick={loadCustomers} className="font-semibold underline">Try again</button>
                </div>
            )}

            <div className="min-h-0 flex-1 overflow-auto rounded-lg border border-slate-200 bg-white shadow-sm">
                <table className="min-w-full text-left text-sm">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                        <tr>
                            <th className="px-4 py-3">No</th>
                            <th className="px-4 py-3">Customer ID</th>
                            <th className="px-4 py-3">Customer Name</th>
                            <th className="px-4 py-3">Phone Number</th>
                            <th className="px-4 py-3">Contact Type</th>
                            <th className="px-4 py-3">Relationship</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-slate-800">
                        {loading ? (
                            <tr><td colSpan={6} className="p-8 text-center text-slate-500">Loading phone numbers...</td></tr>
                        ) : error ? (
                            <tr><td colSpan={6} className="p-8 text-center text-slate-500">Phone numbers could not be loaded.</td></tr>
                        ) : !visibleRows.length ? (
                            <tr><td colSpan={6} className="p-8 text-center text-slate-500">No phone numbers found.</td></tr>
                        ) : visibleRows.map((row, index) => (
                            <tr key={row.key} className="hover:bg-slate-50">
                                <td className="px-4 py-3 text-center">{index + 1}</td>
                                <td className="px-4 py-3"><CustomerIdLink customerId={row.customerId} /></td>
                                <td className="px-4 py-3">
                                    {row.customerId
                                        ? <Link to={`${Route.customer}?customerId=${encodeURIComponent(row.customerId)}`} className="font-medium text-violet-950 underline decoration-1 underline-offset-2 hover:text-violet-700">{row.customerName}</Link>
                                        : row.customerName}
                                </td>
                                <td className="px-4 py-3">
                                    {row.customerId
                                        ? <Link to={`${Route.customer}?customerId=${encodeURIComponent(row.customerId)}`} className="font-semibold text-blue-700 underline decoration-1 underline-offset-2 hover:text-blue-900">{row.phone}</Link>
                                        : row.phone}
                                </td>
                                <td className="px-4 py-3">{row.contactType}</td>
                                <td className="px-4 py-3">{row.relationship || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {!loading && !error && (
                <p className="mt-2 text-right text-xs text-slate-500">Total phone numbers: {visibleRows.length}</p>
            )}
        </main>
    );
}
