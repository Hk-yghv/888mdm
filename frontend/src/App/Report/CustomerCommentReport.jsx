import { useMemo, useState } from 'react';
import { FaFileExcel } from 'react-icons/fa';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import DateFilterDropdown from '../components/DateFilterDropdown';
import formatReportDate from './formatReportDate';
import useContractList from '../contract/hooks/useContractList';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { getCurrentMonthRange } from './installmentReportUtils';
import { exportTableModelsToExcel } from '../../utils/excelExport';
import {
    filterCustomerCommentRows,
    getCustomerCommentRows,
} from './customerCommentReportUtils';

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const toAmount = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
};

export default function CustomerCommentReport() {
    const { contracts, loading, error } = useContractList('comments', undefined, true);
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const canPerform = usePageActionPermissions('/report/customer-comment/list');
    const rows = useMemo(() => getCustomerCommentRows(contracts), [contracts]);
    const filteredRows = useMemo(
        () => filterCustomerCommentRows(rows, { fromDate, toDate }),
        [rows, fromDate, toDate],
    );
    const remainingPrincipalTotal = useMemo(
        () => filteredRows.reduce((total, row) => total + toAmount(row.remainingPrincipal), 0),
        [filteredRows],
    );
    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;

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
            await exportTableModelsToExcel([{
                name: 'Report Customer Comment',
                columns: ['No', 'Comment Date', 'Customer Name', 'Contract', 'Due Date', 'Late Days', 'Remaining Principal', 'Comment'],
                rows: [
                    ...filteredRows.map((row, index) => [
                        index + 1,
                        formatReportDate(row.commentDate),
                        row.customerName,
                        row.contractNumber,
                        formatReportDate(row.dueDate),
                        row.lateDays,
                        formatMoney(row.remainingPrincipal),
                        row.commentText,
                    ]),
                    ['Total', '', '', '', '', '', formatMoney(remainingPrincipalTotal), ''],
                ],
            }], { pathname: window.location.pathname });
        } catch (exportFailure) {
            setExportError(exportFailure instanceof Error
                ? exportFailure.message
                : 'Could not export the Customer Comment report.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Customer Comment</h1>
                <section aria-label="Customer comment report date filter" className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
                    {canPerform('export') && (
                        <button
                            type="button"
                            onClick={handleExport}
                            disabled={isExporting || loading || Boolean(error) || !isDateRangeValid || filteredRows.length === 0}
                            className="inline-flex h-10 items-center gap-2 rounded-md bg-green-700 px-4 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <FaFileExcel aria-hidden="true" />
                            {isExporting ? 'Exporting…' : 'Export Excel'}
                        </button>
                    )}
                    <div className="text-xs font-semibold text-gray-700">
                        <p>Comment date range</p>
                        <DateFilterDropdown
                            align="right"
                            initialRange={initialDateRange}
                            onFilter={handleDateFilter}
                        />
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
                <table className="min-w-[1200px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th className="w-[5%] border border-black px-2 py-3 text-center">No</th>
                            <th className="w-[12%] border border-black px-2 py-3 text-center">Comment Date</th>
                            <th className="w-[17%] border border-black px-3 py-3 text-center">Customer Name</th>
                            <th className="w-[12%] border border-black px-2 py-3 text-center">Contract</th>
                            <th className="w-[12%] border border-black px-2 py-3 text-center">Due Date</th>
                            <th className="w-[10%] border border-black px-2 py-3 text-center">Late Days</th>
                            <th className="w-[12%] border border-black px-2 py-3 text-center">Remaining Principal</th>
                            <th className="w-[20%] border border-black px-3 py-3 text-center">Comment</th>
                        </tr>
                    </thead>
                    {!loading && !error && isDateRangeValid && (
                        <tbody>
                            {filteredRows.map((row, index) => (
                                <tr key={row.id} className="text-gray-800 hover:bg-amber-50">
                                    <td className="border border-black px-2 py-2 text-center">{index + 1}</td>
                                    <td className="border border-black px-2 py-2 text-center">{formatReportDate(row.commentDate) || '—'}</td>
                                    <td className="border border-black px-3 py-2">{row.customerName}</td>
                                    <td className="border border-black px-2 py-2 text-center">
                                        <ContractNumberLink
                                            contractId={row.contract._id}
                                            contractNumber={row.contract.contractNumber}
                                        />
                                    </td>
                                    <td className="border border-black px-2 py-2 text-center">{formatReportDate(row.dueDate) || '—'}</td>
                                    <td className="border border-black px-2 py-2 text-center">{row.lateDays}</td>
                                    <td className="border border-black px-2 py-2 text-right">{formatMoney(row.remainingPrincipal)}</td>
                                    <td className="border border-black px-3 py-2">{row.commentText || '—'}</td>
                                </tr>
                            ))}
                            {filteredRows.length === 0 && (
                                <tr>
                                    <td colSpan={8} className="border border-black p-4 text-center text-gray-500">
                                        No customer comments found.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    )}
                    {loading && (
                        <tbody>
                            <tr><td colSpan={8} className="p-6 text-center text-gray-500">Loading Customer Comment report…</td></tr>
                        </tbody>
                    )}
                    {!loading && error && (
                        <tbody>
                            <tr><td colSpan={8} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>
                        </tbody>
                    )}
                    {!loading && !error && isDateRangeValid && (
                        <tfoot className="border-t-2 border-gray-800 bg-[#f7deb0] font-bold text-gray-900">
                            <tr>
                                <td colSpan={6} className="border border-black px-3 py-3">Total</td>
                                <td className="border border-black px-2 py-3 text-right">{formatMoney(remainingPrincipalTotal)}</td>
                                <td className="border border-black px-3 py-3"></td>
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </main>
    );
}
