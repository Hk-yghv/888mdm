import { useEffect, useMemo, useState } from 'react';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import formatDateTime from '../contract/utils/formatDateTime';
import useContractList from '../contract/hooks/useContractList';
import DateFilterDropdown from '../components/DateFilterDropdown';
import HorizontalTabPanel from '../components/HorizontalTabPanel';
import PaginationFooter from '../components/PaginationFooter';
import {
    getInstallmentReportDetailRows,
    getInstallmentReportSubBrandKey,
    getCurrentMonthRange,
    summarizeInstallmentReport,
} from './installmentReportUtils';

const TABS = [
    { id: 'summary', label: 'Installment Summary' },
    { id: 'detail', label: 'Payment Details' },
];

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const formatPercent = (value) => `${(Number(value || 0) * 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}%`;

const formatValue = (value) => value || '—';

function getAccountSubBrandKey(subBrand) {
    const id = String(subBrand?._id || subBrand?.subBrandId?._id || subBrand?.subBrandId || '').trim();
    if (id) return `id:${id}`;
    const name = String(subBrand?.name || '').trim().toLocaleLowerCase();
    return name ? `name:${name}` : '';
}

function ReportInstallMent({ accountSubBrands = [] }) {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [activeTab, setActiveTab] = useState('summary');
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [subBrandFilter, setSubBrandFilter] = useState('');
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('all');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);

    const subBrandOptions = useMemo(() => {
        const options = new Map();
        for (const subBrand of accountSubBrands) {
            const value = getAccountSubBrandKey(subBrand);
            if (value) options.set(value, { value, label: subBrand.name || subBrand.subBrandId || '—' });
        }
        for (const contract of contracts) {
            const data = contract.data || {};
            const value = getInstallmentReportSubBrandKey(data);
            if (value !== 'unassigned') {
                options.set(value, { value, label: data.subBrand || '—' });
            }
        }
        return [...options.values()].sort((left, right) => left.label.localeCompare(right.label));
    }, [accountSubBrands, contracts]);

    const filters = useMemo(() => ({ fromDate, toDate, subBrand: subBrandFilter }), [
        fromDate,
        toDate,
        subBrandFilter,
    ]);
    const summaryRows = useMemo(
        () => summarizeInstallmentReport(contracts, filters),
        [contracts, filters],
    );
    const detailRows = useMemo(
        () => getInstallmentReportDetailRows(contracts, { ...filters, status: paymentStatusFilter }),
        [contracts, filters, paymentStatusFilter],
    );
    const visibleRows = activeTab === 'summary' ? summaryRows : detailRows;
    const pageCount = Math.max(1, Math.ceil(visibleRows.length / itemsPerPage));
    const pageRows = visibleRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab, fromDate, toDate, subBrandFilter, paymentStatusFilter]);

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

    const summaryTotals = useMemo(() => summaryRows.reduce((total, row) => {
        [
            'totalCustomers',
            'oldCustomers',
            'activatedCustomers',
            'oldActivatedCustomers',
            'redeemCustomers',
            'oldRedeemCustomers',
            'amount',
            'interestTotal',
            'interestPaid',
            'principalTotal',
            'principalPaid',
            'latePenaltyTotal',
            'latePenaltyPaid',
            'nonComplianceTotal',
            'nonCompliancePaid',
            'principalInterestLateTotal',
            'principalInterestLatePaid',
            'principalInterestLateNonComplianceTotal',
            'principalInterestLateNonCompliancePaid',
            'outstandingBalance',
        ].forEach((key) => {
            total[key] += Number(row[key]) || 0;
        });
        return total;
    }, {
        totalCustomers: 0,
        oldCustomers: 0,
        activatedCustomers: 0,
        oldActivatedCustomers: 0,
        redeemCustomers: 0,
        oldRedeemCustomers: 0,
        amount: 0,
        interestTotal: 0,
        interestPaid: 0,
        principalTotal: 0,
        principalPaid: 0,
        latePenaltyTotal: 0,
        latePenaltyPaid: 0,
        nonComplianceTotal: 0,
        nonCompliancePaid: 0,
        principalInterestLateTotal: 0,
        principalInterestLatePaid: 0,
        principalInterestLateNonComplianceTotal: 0,
        principalInterestLateNonCompliancePaid: 0,
        outstandingBalance: 0,
    }), [summaryRows]);

    const hasSummaryRows = summaryRows.length > 0;
    const hasDetailRows = detailRows.length > 0;

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="shrink-0">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Installment</h1>
                    <nav aria-label="Installment report pages" className="mt-4 flex gap-2 border-b border-gray-200">
                        {TABS.map((tab) => (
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

                <section aria-label="Installment report filters" className="mt-4 flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                    <div className="text-xs font-semibold text-gray-700">
                        <p>Due date range</p>
                        <DateFilterDropdown
                            align="left"
                            initialRange={initialDateRange}
                            onFilter={handleDateFilter}
                        />
                    </div>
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
                    {activeTab === 'detail' && (
                        <label className="text-xs font-semibold text-gray-700">
                            Payment status
                            <CustomSelect
                                value={paymentStatusFilter}
                                onChange={setPaymentStatusFilter}
                                options={[
                                    { value: 'all', label: 'Show All' },
                                    { value: 'paid', label: 'Paid' },
                                    { value: 'unpaid', label: 'Unpaid' },
                                ]}
                                placeholder="Show All"
                                className="mt-1 min-w-36"
                                showArrow
                            />
                        </label>
                    )}
                </section>

                {!isDateRangeValid && (
                    <p role="alert" className="mt-3 shrink-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                        The From date must be on or before the To date.
                    </p>
                )}
                {loading && <p className="mt-4 rounded border border-gray-200 bg-white p-6 text-center text-sm text-gray-500">Loading installment report…</p>}
                {!loading && error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">{error}</p>}

                {!loading && !error && isDateRangeValid && (
                    <HorizontalTabPanel
                        activeKey={activeTab}
                        tabOrder={TABS}
                        className="flex min-h-0 flex-1 flex-col"
                    >
                        {activeTab === 'summary' && (
                            <>
                                <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                            <tr>
                                                <th className="px-3 py-3">Brand</th>
                                                <th className="px-3 py-3">Subbrand</th>
                                                <th className="px-3 py-3 text-center">Total Customer / Old Customer</th>
                                                <th className="px-3 py-3 text-center">Customer Activated / Old Customer</th>
                                                <th className="px-3 py-3 text-center">Customer Redeem / Old Customer</th>
                                                <th className="px-3 py-3 text-center">Amount</th>
                                                <th className="px-3 py-3 text-center">Interest</th>
                                                <th className="px-3 py-3 text-center">Paid Interest</th>
                                                <th className="px-3 py-3 text-center">Principal</th>
                                                <th className="px-3 py-3 text-center">Paid Principal</th>
                                                <th className="px-3 py-3 text-center">Late Penalty</th>
                                                <th className="px-3 py-3 text-center">Paid Late Penalty</th>
                                                <th className="px-3 py-3 text-center">Non-Compliance Penalty</th>
                                                <th className="px-3 py-3 text-center">Total Due / Paid / Paid %</th>
                                                <th className="px-3 py-3 text-center">Total Payable / Paid / Paid %</th>
                                                <th className="px-3 py-3 text-center">Outstanding Balance / Unpaid %</th>
                                                <th className="px-3 py-3 text-center">Last DV.RECIPT</th>
                                                <th className="px-3 py-3 text-center">Last OR.RECIPT</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                            {pageRows.map((row) => (
                                                <tr key={row.key} className="hover:bg-gray-50">
                                                    <td className="px-3 py-2">{row.brand}</td>
                                                    <td className="px-3 py-2">{row.subBrand}</td>
                                                    <td className="px-3 py-2 text-center">{row.totalCustomers} / {row.oldCustomers}</td>
                                                    <td className="px-3 py-2 text-center">{row.activatedCustomers} / {row.oldActivatedCustomers}</td>
                                                    <td className="px-3 py-2 text-center">{row.redeemCustomers} / {row.oldRedeemCustomers}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.amount)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.interestTotal)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.interestPaid)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.principalTotal)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.principalPaid)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.latePenaltyTotal)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.latePenaltyPaid)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.nonComplianceTotal)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.principalInterestLateTotal)} / {formatMoney(row.principalInterestLatePaid)} / {formatPercent(row.principalInterestLatePaidPercent)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.principalInterestLateNonComplianceTotal)} / {formatMoney(row.principalInterestLateNonCompliancePaid)} / {formatPercent(row.principalInterestLateNonCompliancePaidPercent)}</td>
                                                    <td className="px-3 py-2 text-center">{formatMoney(row.outstandingBalance)} / {formatPercent(row.unpaidPercent)}</td>
                                                    <td className="px-3 py-2 text-center">{formatValue(row.lastDvReceipt)}</td>
                                                    <td className="px-3 py-2 text-center">{formatValue(row.lastOrReceipt)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                        {hasSummaryRows && (
                                            <tfoot className="sticky bottom-0 border-t border-slate-200 bg-slate-50 font-bold text-slate-800">
                                                <tr>
                                                    <td className="px-3 py-3" colSpan={2}>Total</td>
                                                    <td className="px-3 py-3 text-center">{summaryTotals.totalCustomers} / {summaryTotals.oldCustomers}</td>
                                                    <td className="px-3 py-3 text-center">{summaryTotals.activatedCustomers} / {summaryTotals.oldActivatedCustomers}</td>
                                                    <td className="px-3 py-3 text-center">{summaryTotals.redeemCustomers} / {summaryTotals.oldRedeemCustomers}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.amount)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.interestTotal)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.interestPaid)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.principalTotal)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.principalPaid)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.latePenaltyTotal)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.latePenaltyPaid)}</td>
                                                    <td className="px-3 py-3 text-center">{formatMoney(summaryTotals.nonComplianceTotal)}</td>
                                                    <td className="px-3 py-3 text-center">
                                                        {formatMoney(summaryTotals.principalInterestLateTotal)} / {formatMoney(summaryTotals.principalInterestLatePaid)} / {formatPercent(summaryTotals.principalInterestLateTotal ? summaryTotals.principalInterestLatePaid / summaryTotals.principalInterestLateTotal : 0)}</td>
                                                    <td className="px-3 py-3 text-center">
                                                        {formatMoney(summaryTotals.principalInterestLateNonComplianceTotal)} / {formatMoney(summaryTotals.principalInterestLateNonCompliancePaid)} / {formatPercent(summaryTotals.principalInterestLateNonComplianceTotal ? summaryTotals.principalInterestLateNonCompliancePaid / summaryTotals.principalInterestLateNonComplianceTotal : 0)}</td>
                                                    <td className="px-3 py-3 text-center">
                                                        {formatMoney(summaryTotals.outstandingBalance)} / {formatPercent(summaryTotals.principalInterestLateNonComplianceTotal ? summaryTotals.outstandingBalance / summaryTotals.principalInterestLateNonComplianceTotal : 0)}</td>
                                                    <td className="px-3 py-3 text-center">—</td>
                                                    <td className="px-3 py-3 text-center">—</td>
                                                </tr>
                                            </tfoot>
                                        )}
                                    </table>
                                </div>
                                {!hasSummaryRows && <p className="mt-3 rounded border border-gray-200 bg-white p-5 text-center text-sm text-gray-500">No installment summary matches these filters.</p>}
                            </>
                        )}

                        {activeTab === 'detail' && (
                            <>
                                <div className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                            <tr>
                                                <th className="px-2 py-2 text-center">No</th>
                                                <th className="px-2 py-2 text-center">Loan Date</th>
                                                <th className="px-2 py-2">Customer Name</th>
                                                <th className="px-2 py-2 text-center">Contract</th>
                                                <th className="px-2 py-2 text-center">Brand</th>
                                                <th className="px-2 py-2 text-center">Subbrand</th>
                                                <th className="px-2 py-2 text-center">Installment</th>
                                                <th className="px-2 py-2 text-center">Due Date</th>
                                                <th className="px-2 py-2 text-center">Paid Date</th>
                                                <th className="px-2 py-2 text-center">Due Status</th>
                                                <th className="px-2 py-2 text-right">Customer Paid</th>
                                                <th className="px-2 py-2 text-right">Total Due</th>
                                                <th className="px-2 py-2 text-right">Principal Due</th>
                                                <th className="px-2 py-2 text-right">Interest Due</th>
                                                <th className="px-2 py-2 text-center">Days Late</th>
                                                <th className="px-2 py-2 text-right">Penalty</th>
                                                <th className="px-2 py-2">OR.RECIPT</th>
                                                <th className="px-2 py-2">Payment Type</th>
                                                <th className="px-2 py-2">Payment Method</th>
                                                <th className="px-2 py-2">Submit By</th>
                                                <th className="px-2 py-2">Checked By</th>
                                                <th className="px-2 py-2">Check Date</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                            {pageRows.map((item, index) => {
                                                const data = item.contract.data || {};
                                                const payment = item.payment;
                                                return (
                                                    <tr key={item.id} className="hover:bg-gray-50">
                                                        <td className="px-2 py-2 text-center">{detailRows.length - ((currentPage - 1) * itemsPerPage + index)}</td>
                                                        <td className="px-2 py-2 text-center">{formatDateTime(item.contract.disbursement?.date)}</td>
                                                        <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                                        <td className="px-2 py-2 text-center"><ContractNumberLink contractId={item.contract._id} contractNumber={item.contract.contractNumber} /></td>
                                                        <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                                        <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                                        <td className="px-2 py-2 text-center">{item.installment} / {item.contract.paymentSchedule.termMonths || item.contract.paymentSchedule.rows.length}</td>
                                                        <td className="px-2 py-2 text-center">{formatDateTime(item.row.dueDate)}</td>
                                                        <td className="px-2 py-2 text-center">{formatDateTime(item.row.paidDate || payment?.date, payment?.time)}</td>
                                                        <td className="px-2 py-2 text-center">
                                                            <span className={`inline-block rounded-full px-2 py-1 text-[10px] font-bold text-white ${item.dueStatus === 'Paid' ? 'bg-green-600' : item.dueStatus === 'Pending Check' ? 'bg-amber-500' : item.dueStatus === 'Overdue' ? 'bg-red-600' : 'bg-blue-600'}`}>
                                                                {item.dueStatus}
                                                            </span>
                                                        </td>
                                                        <td className="px-2 py-2 text-right">{formatMoney(item.customerPaid)}</td>
                                                        <td className="px-2 py-2 text-right">{formatMoney(item.totalDue)}</td>
                                                        <td className="px-2 py-2 text-right">{formatMoney(item.principal)}</td>
                                                        <td className="px-2 py-2 text-right">{formatMoney(item.interest)}</td>
                                                        <td className="px-2 py-2 text-center">{item.lateDays}</td>
                                                        <td className="px-2 py-2 text-right">{formatMoney(item.penalty)}</td>
                                                        <td className="px-2 py-2">{formatValue(payment?.orReceipt)}</td>
                                                        <td className="px-2 py-2">{formatValue(item.paymentType)}</td>
                                                        <td className="px-2 py-2">{formatValue(payment?.paymentMethod)}</td>
                                                        <td className="px-2 py-2">{formatValue(payment?.submittedBy)}</td>
                                                        <td className="px-2 py-2">{formatValue(payment?.checkedBy)}</td>
                                                        <td className="px-2 py-2">{payment ? formatDateTime(payment.checkedDate || payment.checkedAt, payment.checkedTime) : '—'}</td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                {!hasDetailRows && <p className="mt-3 rounded border border-gray-200 bg-white p-5 text-center text-sm text-gray-500">No installment records match these filters.</p>}
                            </>
                        )}

                        <PaginationFooter
                            currentPage={currentPage}
                            itemsPerPage={itemsPerPage}
                            label={activeTab === 'summary' ? 'Total Subbrands:' : 'Total Installment Records:'}
                            totalCount={visibleRows.length}
                            onItemsPerPageChange={(size) => {
                                setItemsPerPage(size);
                                setCurrentPage(1);
                            }}
                            onPageChange={setCurrentPage}
                        />
                    </HorizontalTabPanel>
                )}
            </div>
        </main>
    );
}

export default ReportInstallMent;
