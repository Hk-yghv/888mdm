import { useEffect, useMemo, useState } from 'react';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import StatusBadge from '../contract/components/StatusBadge';
import useContractList from '../contract/hooks/useContractList';
import DateFilterDropdown from '../components/DateFilterDropdown';
import HorizontalTabPanel from '../components/HorizontalTabPanel';
import PaginationFooter from '../components/PaginationFooter';
import CustomerIdLink from '../customer/CustomerIdLink';
import {
    filterCustomerGroups,
    filterCustomerGroupsBySubBrand,
    filterCustomerGroupsBySearch,
    getCustomerSubBrandKey,
    getCustomerAge,
    groupCustomerContracts,
    summarizeCustomerGroups,
    summarizeCustomerGroupsBySubBrand,
} from './customerReportUtils';

const formatStatus = (status) => ({
    pending_redeem: 'Pending Redeem',
    pending_unenrole: 'Pending Unenrole',
    failed_enrole: 'Failed Enrole',
    ceo_pending: 'CEO Pending',
    ceo_approved: 'CEO Approved',
    device_enroled: 'Device Enroled',
    pending_schedule: 'Pending Schedule',
}[status] || String(status || '').replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase()));

const formatValues = (...candidates) => {
    for (const candidate of candidates) {
        const values = (Array.isArray(candidate) ? candidate : [candidate])
            .map((item) => (
                item && typeof item === 'object' && !Array.isArray(item)
                    ? [item.name, item.relationship, item.phone].filter(Boolean).join(' / ')
                    : String(item ?? '').trim()
            ))
            .filter(Boolean);
        if (values.length) return values.join(', ');
    }
    return '—';
};

const getCustomerName = (data) => [data.nameEn, data.nameKh].filter(Boolean).join(' / ') || '—';

const formatCustomerCount = (count, total) => (
    `${count.toLocaleString()} (${(total ? (count / total) * 100 : 0).toFixed(1)}%)`
);

const ReportCustomer = () => {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [activeTab, setActiveTab] = useState('customer');
    const [subBrandFilter, setSubBrandFilter] = useState('');
    const [customerType, setCustomerType] = useState('all');
    const [search, setSearch] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    const customerGroups = useMemo(() => groupCustomerContracts(contracts), [contracts]);
    const subBrandOptions = useMemo(() => {
        const options = new Map();
        contracts.forEach((contract) => {
            const key = getCustomerSubBrandKey(contract);
            options.set(key, { value: key, label: contract.data?.subBrand || 'Unassigned' });
        });
        return [...options.values()].sort((left, right) => left.label.localeCompare(right.label));
    }, [contracts]);
    const subBrandGroups = useMemo(
        () => filterCustomerGroupsBySubBrand(customerGroups, subBrandFilter),
        [customerGroups, subBrandFilter],
    );
    const summary = useMemo(() => summarizeCustomerGroups(subBrandGroups), [subBrandGroups]);
    const summaryRows = useMemo(
        () => summarizeCustomerGroupsBySubBrand(contracts, subBrandFilter),
        [contracts, subBrandFilter],
    );
    const filteredCustomers = useMemo(() => filterCustomerGroupsBySearch(
        filterCustomerGroups(subBrandGroups, {
            type: customerType,
            fromDate,
            toDate,
        }),
        search,
    ), [subBrandGroups, customerType, fromDate, toDate, search]);
    const pageCount = Math.max(1, Math.ceil(filteredCustomers.length / itemsPerPage));
    const pageCustomers = filteredCustomers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, subBrandFilter, customerType, fromDate, toDate, search]);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const handleDateFilter = ({ start, end }) => {
        const toDateKey = (date) => {
            if (!date) return '';
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        };
        setFromDate(toDateKey(start));
        setToDate(toDateKey(end));
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="shrink-0">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Customer</h1>
                    <nav aria-label="Customer report pages" className="mt-4 flex gap-2 border-b border-gray-200">
                        {[
                            { id: 'customer', label: 'Customer' },
                            { id: 'detail', label: 'Detail' },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                aria-current={activeTab === tab.id ? 'page' : undefined}
                                className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold transition ${
                                    activeTab === tab.id
                                        ? 'border-blue-900 text-blue-950'
                                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </nav>
                </header>

                <section aria-label="Customer report filters" className="mt-4 flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                    <label className="text-xs font-semibold text-gray-700">
                        Subbrand
                        <CustomSelect
                            value={subBrandFilter}
                            onChange={setSubBrandFilter}
                            options={[
                                { value: '', label: 'All Subbrands' },
                                ...subBrandOptions,
                            ]}
                            placeholder="All Subbrands"
                            className="mt-1 min-w-40"
                            showArrow
                        />
                    </label>
                    <div className={activeTab === 'detail' ? 'flex flex-wrap items-end gap-3' : 'hidden'}>
                        <label className="text-xs font-semibold text-gray-700">
                            Customer
                            <CustomSelect
                                value={customerType}
                                onChange={setCustomerType}
                                options={[
                                    { value: 'all', label: 'All Customers' },
                                    { value: 'new', label: 'New Customers' },
                                    { value: 'old', label: 'Old Customers' },
                                ]}
                                placeholder="All Customers"
                                className="mt-1 min-w-40"
                                showArrow
                            />
                        </label>
                        <label className="text-xs font-semibold text-gray-700">
                            Search
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Name, contract, ID, ID number"
                                aria-label="Search by customer name, contract number, customer ID, or ID number"
                                className="mt-1 min-w-64 rounded-md border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                        </label>
                        <DateFilterDropdown align="left" onFilter={handleDateFilter} />
                    </div>
                </section>

                {!isDateRangeValid && activeTab === 'detail' && (
                    <p role="alert" className="mt-3 shrink-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        The From date must be on or before the To date.
                    </p>
                )}
                {loading && <p className="mt-4 rounded border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">Loading customers…</p>}
                {!loading && error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error}</p>}

                {!loading && !error && (
                    <HorizontalTabPanel
                        activeKey={activeTab}
                        tabOrder={['customer', 'detail']}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        {activeTab === 'customer' && (
                            <section aria-label="Customer totals" className="mt-4 min-h-0 flex-1 overflow-auto">
                                <div className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                            <tr>
                                                <th className="px-3 py-3">Subbrand</th>
                                                <th className="px-3 py-3 text-center">Total Customers</th>
                                                <th className="px-3 py-3 text-center">New Customers (count / %)</th>
                                                <th className="px-3 py-3 text-center">Old Customers (count / %)</th>
                                                <th className="px-3 py-3 text-center">Customers Under Contract</th>
                                                <th className="px-3 py-3 text-center">Redeem Customers</th>
                                                <th className="px-3 py-3 text-center">Redeem Devices Not Unenroled</th>
                                                <th className="px-3 py-3 text-center">Contracted Customers with LostPhone</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                            {summaryRows.map((row) => (
                                                <tr key={row.key} className="hover:bg-gray-50">
                                                    <td className="px-3 py-2 font-semibold">{row.label}</td>
                                                    <td className="px-3 py-2 text-center">{row.totalCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-center">{formatCustomerCount(row.newCustomers, row.totalCustomers)}</td>
                                                    <td className="px-3 py-2 text-center">{formatCustomerCount(row.oldCustomers, row.totalCustomers)}</td>
                                                    <td className="px-3 py-2 text-center">{row.activeCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-center">{row.redeemCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-center">{row.redeemDevicesNotUnenroled.toLocaleString()}</td>
                                                    <td className="px-3 py-2 text-center">{row.lostCustomers.toLocaleString()}</td>
                                                </tr>
                                            ))}
                                            {!summaryRows.length && (
                                                <tr><td colSpan={8} className="p-6 text-center text-gray-500">No customer data found.</td></tr>
                                            )}
                                        </tbody>
                                        {!!summaryRows.length && (
                                            <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-800">
                                                <tr>
                                                    <td className="px-3 py-3">Total</td>
                                                    <td className="px-3 py-3 text-center">{summary.totalCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-3 text-center">{formatCustomerCount(summary.newCustomers, summary.totalCustomers)}</td>
                                                    <td className="px-3 py-3 text-center">{formatCustomerCount(summary.oldCustomers, summary.totalCustomers)}</td>
                                                    <td className="px-3 py-3 text-center">{summary.activeCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-3 text-center">{summary.redeemCustomers.toLocaleString()}</td>
                                                    <td className="px-3 py-3 text-center">{summary.redeemDevicesNotUnenroled.toLocaleString()}</td>
                                                    <td className="px-3 py-3 text-center">{summary.lostCustomers.toLocaleString()}</td>
                                                </tr>
                                            </tfoot>
                                        )}
                                    </table>
                                </div>
                            </section>
                        )}

                        {activeTab === 'detail' && isDateRangeValid && (
                            <>
                                <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                            <tr>
                                                <th className="px-3 py-3">ID</th>
                                                <th className="px-3 py-3 text-center">Status</th>
                                                <th className="px-3 py-3">Customer Name</th>
                                                <th className="px-3 py-3">Date of Birth</th>
                                                <th className="px-3 py-3 text-center">Age</th>
                                                <th className="px-3 py-3">Gender</th>
                                                <th className="px-3 py-3 text-center">Cycle</th>
                                                <th className="px-3 py-3">ID Number</th>
                                                <th className="px-3 py-3">Phone Number</th>
                                                <th className="px-3 py-3">Relative Phone</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                            {pageCustomers.map((customer) => {
                                                const data = customer.latestContract?.data || {};
                                                return (
                                                    <tr key={customer.key} className="hover:bg-gray-50">
                                                        <td className="px-3 py-2"><CustomerIdLink customerId={data.customerId} /></td>
                                                        <td className="px-3 py-2 text-center">
                                                            <StatusBadge value={formatStatus(customer.latestContract?.status)} />
                                                        </td>
                                                        <td className="px-3 py-2">{getCustomerName(data)}</td>
                                                        <td className="px-3 py-2">{data.dob || '—'}</td>
                                                        <td className="px-3 py-2 text-center">{getCustomerAge(data.dob) ?? '—'}</td>
                                                        <td className="px-3 py-2">{data.gender || '—'}</td>
                                                        <td className="px-3 py-2 text-center">{customer.cycle}</td>
                                                        <td className="px-3 py-2">{data.idNumber || '—'}</td>
                                                        <td className="px-3 py-2">{formatValues(data.phones, data.phoneNumber, data.phone)}</td>
                                                        <td className="px-3 py-2">{formatValues(data.relativePhones, data.relativePhone)}</td>
                                                    </tr>
                                                );
                                            })}
                                            {!pageCustomers.length && (
                                                <tr><td colSpan={10} className="p-6 text-center text-gray-500">No customers match these filters.</td></tr>
                                            )}
                                        </tbody>
                                    </table>
                                </div>
                                <PaginationFooter
                                    currentPage={currentPage}
                                    itemsPerPage={itemsPerPage}
                                    label="Total Customers:"
                                    totalCount={filteredCustomers.length}
                                    onItemsPerPageChange={(size) => {
                                        setItemsPerPage(size);
                                        setCurrentPage(1);
                                    }}
                                    onPageChange={setCurrentPage}
                                />
                            </>
                        )}
                    </HorizontalTabPanel>
                )}
            </div>
        </main>
    );
};

export default ReportCustomer;
