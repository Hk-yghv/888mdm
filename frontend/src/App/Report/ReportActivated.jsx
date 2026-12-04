import { useEffect, useMemo, useState } from 'react';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import StatusBadge from '../contract/components/StatusBadge';
import useContractList from '../contract/hooks/useContractList';
import formatDateTime from '../contract/utils/formatDateTime';
import HorizontalTabPanel from '../components/HorizontalTabPanel';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import DateFilterDropdown from '../components/DateFilterDropdown';
import PaginationFooter from '../components/PaginationFooter';
import CustomerIdLink from '../customer/CustomerIdLink';
import {
    filterActivatedContracts,
    getActivatedSubBrandKey,
    getLastSevenDaysRange,
    getLocalDateKey,
    getRequestedTerms,
    isActivatedReportContract,
    summarizeActivatedContracts,
} from './activatedReportUtils';

const REDEEM_STATUS_LABELS = {
    pending_redeem: 'Pending Redeem',
    pending_unenrole: 'Pending Unenrole',
    redeemed: 'Redeem',
};

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const getHttpUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(value.trim()) ? value.trim() : `https://${value.trim()}`);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch {
        return '';
    }
};

function getStatusLabel(status) {
    return status === 'activated' ? 'Activated' : REDEEM_STATUS_LABELS[status] || status;
}

function getAccountSubBrandKey(subBrand) {
    const id = String(subBrand?._id || subBrand || '').trim();
    if (id) return `id:${id}`;
    const name = String(subBrand?.name || '').trim().toLocaleLowerCase();
    return name ? `name:${name}` : '';
}

const ReportActivated = ({ accountSubBrands = [] }) => {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [activeTab, setActiveTab] = useState('activated');
    const [initialDateRange] = useState(getLastSevenDaysRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [requestedTermFilter, setRequestedTermFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState('activated');
    const [subBrandFilter, setSubBrandFilter] = useState(() => (
        accountSubBrands.length === 1 ? getAccountSubBrandKey(accountSubBrands[0]) : ''
    ));
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    const activatedContracts = useMemo(
        () => contracts.filter(isActivatedReportContract),
        [contracts],
    );
    const subBrandOptions = useMemo(() => {
        const options = new Map();
        for (const contract of activatedContracts) {
            const key = getActivatedSubBrandKey(contract);
            const label = contract.data?.subBrand || '—';
            options.set(key, { value: key, label });
        }
        for (const subBrand of accountSubBrands) {
            const key = getAccountSubBrandKey(subBrand);
            if (!key) continue;
            options.set(key, {
                value: key,
                label: subBrand?.name || subBrand?.subBrandId || '—',
            });
        }
        return [...options.values()].sort((left, right) => left.label.localeCompare(right.label));
    }, [activatedContracts, accountSubBrands]);
    const requestedTermOptions = useMemo(() => getRequestedTerms(activatedContracts)
        .map((term) => ({ value: term, label: term })), [activatedContracts]);
    const filteredContracts = useMemo(() => filterActivatedContracts(activatedContracts, {
        fromDate,
        toDate,
        requestedTerm: requestedTermFilter,
        status: statusFilter,
        subBrand: subBrandFilter,
    }), [activatedContracts, fromDate, toDate, requestedTermFilter, statusFilter, subBrandFilter]);
    const summary = useMemo(() => summarizeActivatedContracts(filteredContracts), [filteredContracts]);
    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;
    const pageCount = Math.max(1, Math.ceil(filteredContracts.length / itemsPerPage));
    const pageContracts = filteredContracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    const handleDateFilter = ({ start, end }) => {
        setFromDate(start ? getLocalDateKey(start) : '');
        setToDate(end ? getLocalDateKey(end) : '');
    };

    const cycleByContractId = useMemo(() => {
        const ordered = [...activatedContracts].sort((left, right) => (
            new Date(left.createdAt || 0).getTime() - new Date(right.createdAt || 0).getTime()
            || String(left.contractNumber || '').localeCompare(String(right.contractNumber || ''))
        ));
        const counts = new Map();
        const cycles = new Map();
        for (const contract of ordered) {
            const customerId = String(contract.data?.customerId || contract._id).trim().toLowerCase();
            const cycle = (counts.get(customerId) || 0) + 1;
            counts.set(customerId, cycle);
            cycles.set(String(contract._id), cycle);
        }
        return cycles;
    }, [activatedContracts]);

    useEffect(() => {
        setCurrentPage(1);
    }, [fromDate, toDate, requestedTermFilter, statusFilter, subBrandFilter, activeTab]);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="shrink-0">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Activated</h1>
                    <nav aria-label="Activated report pages" className="mt-4 flex gap-2 border-b border-gray-200">
                        {[
                            { id: 'activated', label: 'Activated' },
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

                <section aria-label="Report filters" className="mt-4 flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                    <DateFilterDropdown align="left" initialRange={initialDateRange} onFilter={handleDateFilter} />
                    <label className="text-xs font-semibold text-gray-700">
                        Requested Term
                        <CustomSelect
                            value={requestedTermFilter}
                            onChange={setRequestedTermFilter}
                            options={[
                                { value: '', label: 'All Terms' },
                                ...requestedTermOptions,
                            ]}
                            placeholder="All Terms"
                            className="mt-1 min-w-40"
                            showArrow
                        />
                    </label>
                    <label className="text-xs font-semibold text-gray-700">
                        Status
                        <CustomSelect
                            value={statusFilter}
                            onChange={setStatusFilter}
                            options={[
                                { value: 'all', label: 'Show All' },
                                { value: 'activated', label: 'Activated' },
                                { value: 'redeemed', label: 'Redeem' },
                            ]}
                            placeholder="Show All"
                            className="mt-1 min-w-36"
                            showArrow
                        />
                    </label>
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
                </section>

                {!isDateRangeValid && (
                    <p role="alert" className="mt-3 shrink-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        The From date must be on or before the To date.
                    </p>
                )}
                {loading && <p className="mt-4 rounded border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">Loading contracts…</p>}
                {!loading && error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error}</p>}

                {!loading && !error && isDateRangeValid && (
                    <HorizontalTabPanel
                        activeKey={activeTab}
                        tabOrder={['activated', 'detail']}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        {activeTab === 'activated' && (
                            <section className="mt-4 min-h-0 flex-1 overflow-auto">
                        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                            {[
                                { label: 'Total Activated', value: summary.totalCount },
                                { label: 'Currently Activated', value: summary.activatedCount },
                                { label: 'Redeem / Redeem Pending', value: summary.redeemCount },
                                { label: 'Total Loan Requested', value: formatMoney(summary.totalLoanAmount) },
                            ].map((item) => (
                                <article key={item.label} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
                                    <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{item.label}</p>
                                    <p className="mt-2 text-xl font-bold text-blue-950">{item.value}</p>
                                </article>
                            ))}
                        </div>
                        <div className="mt-4 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                            <table className="min-w-full whitespace-nowrap text-left text-xs">
                                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                    <tr>
                                        <th className="px-3 py-3">Activation Month</th>
                                        <th className="px-3 py-3">Subbrand</th>
                                        <th className="px-3 py-3">Requested Term</th>
                                        <th className="px-3 py-3 text-center">Total Contracts</th>
                                        <th className="px-3 py-3 text-center">Activated</th>
                                        <th className="px-3 py-3 text-center">Redeem</th>
                                        <th className="px-3 py-3 text-right">Loan Requested</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                    {summary.monthGroups.flatMap((monthGroup) => {
                                        const monthRowCount = monthGroup.subBrands.reduce(
                                            (total, subBrandGroup) => total + subBrandGroup.terms.length,
                                            0,
                                        );
                                        return monthGroup.subBrands.flatMap((subBrandGroup, subBrandIndex) => (
                                            subBrandGroup.terms.map((row, termIndex) => (
                                                <tr key={row.key}>
                                                    {subBrandIndex === 0 && termIndex === 0 && (
                                                        <td rowSpan={monthRowCount} className="px-3 py-2 align-middle font-semibold">
                                                            {monthGroup.month}
                                                        </td>
                                                    )}
                                                    {termIndex === 0 && (
                                                        <td rowSpan={subBrandGroup.terms.length} className="px-3 py-2 align-middle">
                                                            {subBrandGroup.subBrand}
                                                        </td>
                                                    )}
                                                    <td className="px-3 py-2">{row.term}</td>
                                                    <td className="px-3 py-2 text-center">{row.contracts}</td>
                                                    <td className="px-3 py-2 text-center">{row.activated}</td>
                                                    <td className="px-3 py-2 text-center">{row.redeemed}</td>
                                                    <td className="px-3 py-2 text-right">{formatMoney(row.loanAmount)}</td>
                                                </tr>
                                            ))
                                        ));
                                    })}
                                    {!summary.rows.length && (
                                        <tr><td colSpan={7} className="p-6 text-center text-gray-500">No activated contracts match these filters.</td></tr>
                                    )}
                                </tbody>
                                {!!summary.rows.length && (
                                    <tfoot className="border-t border-slate-200 bg-slate-50 font-bold text-slate-800">
                                        <tr>
                                            <td className="px-3 py-3" colSpan={3}>Total</td>
                                            <td className="px-3 py-3 text-center">{summary.totalCount}</td>
                                            <td className="px-3 py-3 text-center">{summary.activatedCount}</td>
                                            <td className="px-3 py-3 text-center">{summary.redeemCount}</td>
                                            <td className="px-3 py-3 text-right">{formatMoney(summary.totalLoanAmount)}</td>
                                        </tr>
                                    </tfoot>
                                )}
                            </table>
                        </div>
                            </section>
                        )}

                        {activeTab === 'detail' && (
                            <>
                        <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                            <table className="min-w-full whitespace-nowrap text-left text-xs">
                                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                    <tr>
                                        <th className="px-2 py-2 text-center">No</th>
                                        <th className="px-2 py-2 text-center">Status</th>
                                        <th className="px-2 py-2 text-center">Brand</th>
                                        <th className="px-2 py-2 text-center">Sub Brand</th>
                                        <th className="px-2 py-2 text-center">Registrations</th>
                                        <th className="px-2 py-2">Registrations Date</th>
                                        <th className="px-2 py-2 text-center">Activation Date</th>
                                        <th className="px-2 py-2 text-center">Contract</th>
                                        <th className="px-2 py-2 text-center">ID.Customer</th>
                                        <th className="px-2 py-2 text-center">Cycle</th>
                                        <th className="px-2 py-2">Customer Name</th>
                                        <th className="px-2 py-2">Id Number</th>
                                        <th className="px-2 py-2 text-center">Monthy / Amount</th>
                                        <th className="px-2 py-2 text-center">Product</th>
                                        <th className="px-2 py-2 text-center">Device Status</th>
                                        <th className="px-2 py-2">Model</th>
                                        <th className="px-2 py-2">Serial Number</th>
                                        <th className="px-2 py-2 text-center">IMEI</th>
                                        <th className="px-2 py-2">Color</th>
                                        <th className="px-2 py-2 text-center">Lost Mode</th>
                                        <th className="px-2 py-2 text-center">Approval Date</th>
                                        <th className="px-2 py-2 text-center">Payment Date</th>
                                        <th className="px-2 py-2 text-center">Create Date</th>
                                        <th className="px-2 py-2 text-center">UID/Link Facebook</th>
                                        <th className="px-2 py-2 text-center">UID/Telegram</th>
                                        <th className="px-2 py-2">Comment Status</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                    {pageContracts.map((item, index) => {
                                        const data = item.data || {};
                                        const facebookUid = data.facebookUid || data.facebook || '';
                                        const facebookUidUrl = facebookUid
                                            ? `https://www.facebook.com/profile.php?id=${encodeURIComponent(String(facebookUid))}`
                                            : '';
                                        const facebookUrl = getHttpUrl(data.facebookLink);
                                        const registration = item.registrationDate;
                                        const registrationDisplay = registration && typeof registration === 'object' && !(registration instanceof Date)
                                            ? formatDateTime(registration.date, registration.time)
                                            : formatDateTime(registration);
                                        const amount = data.pawnPrice
                                            ? `${data.term || ''} / ${data.pawnPrice}`.trim()
                                            : '—';
                                        const telegramDisplay = [data.telegramUid, data.telegramPhone].filter(Boolean).join(' / ')
                                            || data.telegram
                                            || '—';
                                        return (
                                            <tr key={item._id} className="hover:bg-gray-50">
                                                <td className="px-2 py-2 text-center">{filteredContracts.length - ((currentPage - 1) * itemsPerPage + index)}</td>
                                                <td className="px-2 py-2 text-center"><StatusBadge value={getStatusLabel(item.status)} /></td>
                                                <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                                <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                                <td className="px-2 py-2 text-center">{item.registrations || '—'}</td>
                                                <td className="px-2 py-2">{registrationDisplay}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(item.paymentSchedule?.finalizedAt)}</td>
                                                <td className="px-2 py-2 text-center"><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                                <td className="px-2 py-2 text-center"><CustomerIdLink customerId={data.customerId} /></td>
                                                <td className="px-2 py-2 text-center">{cycleByContractId.get(String(item._id)) || 1}</td>
                                                <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                                <td className="px-2 py-2 text-center">{data.idNumber || '—'}</td>
                                                <td className="px-2 py-2 text-center">{amount}</td>
                                                <td className="px-2 py-2 text-center">{data.product || '—'}</td>
                                                <td className="px-2 py-2 text-center"><StatusBadge value={item.deviceStatus || 'Enroled'} /></td>
                                                <td className="px-2 py-2">{data.deviceModel || '—'}</td>
                                                <td className="px-2 py-2">{data.serialNumber || '—'}</td>
                                                <td className="px-2 py-2 text-center">{data.imei || '—'}</td>
                                                <td className="px-2 py-2">{data.color || '—'}</td>
                                                <td className="px-2 py-2 text-center">{data.lostMode || 'UnlostMode'}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(item.approval?.date, item.approval?.time)}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(item.disbursement?.date, item.disbursement?.time)}</td>
                                                <td className="px-2 py-2 text-center">{item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</td>
                                                <td className="px-2 py-2">
                                                    {facebookUid
                                                        ? <a href={facebookUidUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-900">{facebookUid}</a>
                                                        : (!facebookUrl && !data.facebookLink ? '—' : '')}
                                                    {facebookUid && facebookUrl && ' / '}
                                                    {facebookUrl && <a href={facebookUrl} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline hover:text-blue-900">Facebook Url</a>}
                                                </td>
                                                <td className="px-2 py-2">{telegramDisplay}</td>
                                                <td className="px-2 py-2">{item.comments?.[item.comments.length - 1]?.text || data.commentStatus || '—'}</td>
                                            </tr>
                                        );
                                    })}
                                    {!pageContracts.length && (
                                        <tr><td colSpan={26} className="p-6 text-center text-gray-500">No activated contracts match these filters.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <PaginationFooter
                            currentPage={currentPage}
                            itemsPerPage={itemsPerPage}
                            label="Total Contracts:"
                            totalCount={filteredContracts.length}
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

export default ReportActivated;
