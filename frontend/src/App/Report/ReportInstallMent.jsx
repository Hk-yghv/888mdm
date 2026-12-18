import { useMemo, useState } from 'react';
import { FaFileExcel, FaFilter } from 'react-icons/fa';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import useContractList from '../contract/hooks/useContractList';
import formatDateTime from '../contract/utils/formatDateTime';
import DateFilterDropdown from '../components/DateFilterDropdown';
import {
    filterInstallmentRowsByDueStatus,
    filterInstallmentRowsByPaymentStatus,
    filterInstallmentRowsByPaymentType,
    filterInstallmentContractsByStatus,
    getInstallmentReportRows,
} from '../installment/installment/installmentRows';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { exportInstallmentDueReportToExcel } from './installmentDueReportExport';
import { getCurrentMonthRange } from './installmentReportUtils';

const formatMoney = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const formatWaive = (item) => (item.waiveDays > 0
    ? `${item.waiveDays} day${item.waiveDays === 1 ? '' : 's'} / ${formatMoney(item.waiveAmount)}`
    : '—');

const DUE_STATUS_OPTIONS = [
    { value: 'all', label: 'បង្ហាញទាំងអស់' },
    { value: 'due3', label: 'ភ្ញៀវនៅសល់ ៣ថ្ងៃ' },
    { value: 'due1', label: 'ភ្ញៀវនៅសល់ ១ថ្ងៃ' },
    { value: 'today', label: 'ភ្ញៀវដល់ថ្ងៃបង់' },
    { value: 'overdue', label: 'ភ្ញៀវយឺត' },
];

const PAYMENT_TYPE_OPTIONS = [
    { value: 'all', label: 'ទាំងអស់' },
    { value: 'payoff', label: 'បង់ផ្តាច់' },
    { value: 'principal', label: 'បង់ដើម' },
];

const PAYMENT_STATUS_OPTIONS = [
    { value: 'all', label: 'ទាំងអស់' },
    { value: 'paid', label: 'បង់រួច' },
    { value: 'unpaid', label: 'មិនទាន់បង់' },
];

const CONTRACT_STATUS_OPTIONS = [
    { value: 'all', label: 'ទាំងអស់' },
    { value: 'redeem', label: 'Redeem' },
    { value: 'activated', label: 'Activated' },
    { value: 'loah', label: 'លោះ' },
    { value: 'payoff', label: 'បង់ផ្តាច់' },
];

export default function ReportInstallMent() {
    const { contracts, loading, error } = useContractList('installment_check');
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [dueStatusFilter, setDueStatusFilter] = useState('all');
    const [paymentTypeFilter, setPaymentTypeFilter] = useState('all');
    const [paymentStatusFilter, setPaymentStatusFilter] = useState('unpaid');
    const [contractStatusFilter, setContractStatusFilter] = useState('activated');
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const canPerform = usePageActionPermissions('/report/installment/list');
    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;
    const statusFilteredContracts = useMemo(
        () => filterInstallmentContractsByStatus(contracts, contractStatusFilter),
        [contracts, contractStatusFilter],
    );
    const dateFilteredRows = useMemo(
        () => getInstallmentReportRows(statusFilteredContracts, { fromDate, toDate }),
        [statusFilteredContracts, fromDate, toDate],
    );
    const paymentTypeFilteredRows = useMemo(
        () => filterInstallmentRowsByPaymentType(dateFilteredRows, paymentTypeFilter),
        [dateFilteredRows, paymentTypeFilter],
    );
    const paymentStatusFilteredRows = useMemo(
        () => filterInstallmentRowsByPaymentStatus(paymentTypeFilteredRows, paymentStatusFilter),
        [paymentTypeFilteredRows, paymentStatusFilter],
    );
    const rows = useMemo(
        () => filterInstallmentRowsByDueStatus(paymentStatusFilteredRows, dueStatusFilter),
        [paymentStatusFilteredRows, dueStatusFilter],
    );
    const totals = useMemo(() => rows.reduce((result, item) => ({
        totalDue: result.totalDue + item.totalDue,
        principal: result.principal + item.principal,
        interest: result.interest + item.interest,
        penalty: result.penalty + item.penalty,
        customerPaid: result.customerPaid + item.customerPaid,
        waive: result.waive + item.waiveAmount,
    }), {
        totalDue: 0,
        principal: 0,
        interest: 0,
        penalty: 0,
        customerPaid: 0,
        waive: 0,
    }), [rows]);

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

    const handleExport = async () => {
        setIsExporting(true);
        setExportError('');
        try {
            await exportInstallmentDueReportToExcel(rows, 'Report Installment', { includePaymentDetails: true });
        } catch (exportFailure) {
            setExportError(exportFailure instanceof Error
                ? exportFailure.message
                : 'Could not export the Installment Report.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Installment</h1>
                <section aria-label="Installment report controls" className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                    {canPerform('export') && (
                        <button
                            type="button"
                            onClick={handleExport}
                            disabled={isExporting || loading || Boolean(error) || !isDateRangeValid}
                            className="inline-flex h-10 items-center gap-2 rounded-md bg-green-700 px-4 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <FaFileExcel aria-hidden="true" />
                            {isExporting ? 'Exporting…' : 'Export Excel'}
                        </button>
                    )}
                    <div className="text-xs font-semibold text-gray-700">
                        <p>Due date range</p>
                        <DateFilterDropdown
                            align="right"
                            initialRange={initialDateRange}
                            onFilter={handleDateFilter}
                        />
                    </div>
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setIsFilterOpen((open) => !open)}
                            aria-expanded={isFilterOpen}
                            aria-controls="installment-report-filters"
                            className="inline-flex h-10 items-center gap-2 rounded-md border border-gray-300 bg-white px-4 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-200"
                        >
                            <FaFilter aria-hidden="true" />
                            Filters
                        </button>
                        {isFilterOpen && (
                            <div
                                id="installment-report-filters"
                                className="absolute right-0 top-full z-50 mt-2 grid w-80 gap-3 rounded-lg border border-gray-200 bg-white p-4 shadow-xl"
                            >
                                <label className="text-xs font-semibold text-gray-700">
                                    Due Status
                                    <CustomSelect
                                        value={dueStatusFilter}
                                        onChange={setDueStatusFilter}
                                        options={DUE_STATUS_OPTIONS}
                                        className="mt-1 w-full"
                                        ariaLabel="Filter installments by due status"
                                        showArrow
                                        portal={false}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    ប្រភេទបង់
                                    <CustomSelect
                                        value={paymentTypeFilter}
                                        onChange={setPaymentTypeFilter}
                                        options={PAYMENT_TYPE_OPTIONS}
                                        className="mt-1 w-full"
                                        ariaLabel="Filter by payment type"
                                        showArrow
                                        portal={false}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    ស្ថានភាពបង់
                                    <CustomSelect
                                        value={paymentStatusFilter}
                                        onChange={setPaymentStatusFilter}
                                        options={PAYMENT_STATUS_OPTIONS}
                                        className="mt-1 w-full"
                                        ariaLabel="Filter by payment status"
                                        showArrow
                                        portal={false}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Contract Status
                                    <CustomSelect
                                        value={contractStatusFilter}
                                        onChange={setContractStatusFilter}
                                        options={CONTRACT_STATUS_OPTIONS}
                                        className="mt-1 w-full"
                                        ariaLabel="Filter by contract status"
                                        showArrow
                                        portal={false}
                                    />
                                </label>
                            </div>
                        )}
                    </div>
                </section>
            </header>
            {exportError && (
                <p role="alert" className="mt-3 shrink-0 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                    {exportError}
                </p>
            )}
            {!isDateRangeValid && (
                <p role="alert" className="mt-3 shrink-0 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                    The From date must be on or before the To date.
                </p>
            )}
            <div className="mt-4 w-full max-w-full overflow-x-auto border border-gray-300 bg-white shadow-sm">
                <table className="min-w-[2300px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th className="w-[4%] border border-black px-1 py-4 text-center">No</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">Loan Date</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">Customer Name</th>
                            <th className="w-[9%] border border-black px-2 py-4 text-center">Contract</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">Brand</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">SubBrand</th>
                            <th className="w-[6%] border border-black px-2 py-4 text-center">Installment</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">Due Date</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-center">Paid Date</th>
                            <th className="w-[8%] border border-black px-2 py-4 text-center">Due Status</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-right">Total Due</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-right">Customer Paid</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-right">Principal Due</th>
                            <th className="w-[7%] border border-black px-2 py-4 text-right">Interest Due</th>
                            <th className="w-[5%] border border-black px-2 py-4 text-center">Days Late</th>
                            <th className="w-[6%] border border-black px-2 py-4 text-right">Penalty</th>
                            <th className="w-[6%] border border-black px-2 py-4 text-right">Waive</th>
                            <th className="w-[10%] border border-black px-2 py-4 text-center">Comment</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-gray-800">
                        {loading && <tr><td colSpan={18} className="p-6 text-center text-gray-500">Loading installment report…</td></tr>}
                        {!loading && error && <tr><td colSpan={18} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                        {!loading && !error && isDateRangeValid && rows.length === 0 && (
                            <tr><td colSpan={18} className="p-6 text-center text-gray-500">No installment records found.</td></tr>
                        )}
                        {!loading && !error && isDateRangeValid && rows.map((item, index) => {
                            const { contract } = item;
                            const data = contract.data || {};
                            const comment = item.comment;
                            const statusText = item.dueStatus === 'Overdue'
                                ? `Overdue ${item.lateDays} ${item.lateDays === 1 ? 'day' : 'days'}`
                                : item.dueStatus === 'Upcoming'
                                    ? `Due in ${item.daysFromDue} ${item.daysFromDue === 1 ? 'day' : 'days'}`
                                : item.dueStatus;

                            return (
                                <tr key={item.id} className="hover:bg-amber-50">
                                    <td className="border border-black px-2 py-2 text-center">{index + 1}</td>
                                    <td className="border border-black px-2 py-2 text-center">{formatDateTime(contract.disbursement?.date) || '—'}</td>
                                    <td className="border border-black px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">
                                        <ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} />
                                    </td>
                                    <td className="border border-black px-2 py-2 text-center">{data.brand || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">
                                        {item.installment} / {contract.paymentSchedule.termMonths || contract.paymentSchedule.rows.length}
                                    </td>
                                    <td className="border border-black px-2 py-2 text-center">{formatDateTime(item.row.dueDate) || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">{formatDateTime(item.paidDate, item.paidTime) || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">{statusText}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(item.totalDue)}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(item.customerPaid)}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(item.principal)}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(item.interest)}</td>
                                    <td className="border border-black px-2 py-2 text-center">{item.lateDays}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(item.penalty)}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatWaive(item)}</td>
                                    <td className="max-w-0 truncate border border-black px-2 py-2" title={comment || undefined}>{comment || '—'}</td>
                                </tr>
                            );
                        })}
                    </tbody>
                    {!loading && !error && isDateRangeValid && rows.length > 0 && (
                        <tfoot className="border-t-2 border-gray-800 bg-[#f7deb0] font-bold text-gray-900">
                            <tr>
                                <td colSpan={10} className="border border-gray-800 px-3 py-3">Total</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.totalDue)}</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.customerPaid)}</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.principal)}</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.interest)}</td>
                                <td className="border border-gray-800 px-3 py-3" />
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.penalty)}</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.waive)}</td>
                                <td className="border border-gray-800 px-3 py-3" />
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </main>
    );
}
