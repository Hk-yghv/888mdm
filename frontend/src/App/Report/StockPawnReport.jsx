import { useMemo, useState } from 'react';
import { FaFileExcel } from 'react-icons/fa';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import formatDateTime from '../contract/utils/formatDateTime';
import useContractList from '../contract/hooks/useContractList';
import DateFilterDropdown from '../components/DateFilterDropdown';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { getCurrentMonthRange } from './installmentReportUtils';
import { exportStockPawnReportToExcel } from './stockPawnReportExport';
import {
    filterStockPawnRows,
    getStockPawnRows,
    summarizeStockPawnRows,
} from './stockPawnReportUtils';

const formatMoney = (value) => (Number.isFinite(value)
    ? `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : '—');

const formatRate = (value) => (value === null ? '—' : `${value}%`);

function StockPawnReport() {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const canPerform = usePageActionPermissions('/report/stock-pawn/list');
    const rows = useMemo(() => getStockPawnRows(contracts), [contracts]);
    const filteredRows = useMemo(
        () => filterStockPawnRows(rows, { fromDate, toDate }),
        [rows, fromDate, toDate],
    );
    const totals = useMemo(() => summarizeStockPawnRows(filteredRows), [filteredRows]);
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
            await exportStockPawnReportToExcel(filteredRows, { fromDate, toDate });
        } catch (exportFailure) {
            setExportError(exportFailure instanceof Error
                ? exportFailure.message
                : 'Could not export the Stock Pawn Report.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Stock Pawn Report</h1>
                <section aria-label="Stock pawn report controls" className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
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
                        <p>Pawn date range</p>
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
                <table className="min-w-[1400px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th className="w-[4%] border border-black px-1 py-4 text-center">ល.រ</th>
                            <th className="w-[12%] border border-black px-2 py-4 text-center">ឈ្មោះអតិថិជន</th>
                            <th className="w-[9%] border border-black px-2 py-4 text-center">លេខកិច្ចសន្យា</th>
                            <th className="w-[22%] border border-black px-2 py-4 text-center">ប្រភេទបញ្ចាំ</th>
                            <th className="w-[9%] border border-black px-2 py-4 text-center">ថ្ងៃខែបញ្ចាំ</th>
                            <th className="w-[12%] whitespace-nowrap border border-black px-2 py-4 text-center">ថ្ងៃផុតកំណត់បញ្ចាំ</th>
                            <th className="w-[5%] border border-black px-1 py-4 text-center">សេវា</th>
                            <th className="w-[5%] border border-black px-1 py-4 text-center">អត្រាការប្រាក់</th>
                            <th className="w-[8%] border border-black px-2 py-4 text-center">ចំនួនបញ្ចាំ</th>
                            <th className="w-[6%] border border-black px-1 py-4 text-center">ចំនួនខែ</th>
                            <th className="w-[8%] border border-black px-1 py-4 text-center">ផ្សេងៗ</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-gray-800">
                        {loading && <tr><td colSpan={11} className="p-6 text-center text-gray-500">Loading stock pawn report…</td></tr>}
                        {!loading && error && <tr><td colSpan={11} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                        {!loading && !error && isDateRangeValid && filteredRows.length === 0 && (
                            <tr><td colSpan={11} className="p-6 text-center text-gray-500">No stock pawn contracts found.</td></tr>
                        )}
                        {!loading && !error && isDateRangeValid && filteredRows.map((row, index) => {
                            const data = row.contract.data || {};
                            return (
                                <tr key={row.id} className="hover:bg-amber-50">
                                    <td className="border border-black px-2 py-2 text-center">
                                        {index + 1}
                                    </td>
                                    <td className="border border-black px-3 py-2">{row.customerName}</td>
                                    <td className="border border-black px-3 py-2 text-center">
                                        <ContractNumberLink
                                            contractId={row.contract._id}
                                            contractNumber={row.contract.contractNumber}
                                        />
                                    </td>
                                    <td className="whitespace-nowrap border border-black px-2 py-2">
                                        System Phone:{data.deviceModel || '—'} {data.modelNumber || '—'} / {data.capacity || '—'}
                                    </td>
                                    <td className="border border-black px-3 py-2 text-center">{formatDateTime(row.pawnDate) || '—'}</td>
                                    <td className="border border-black px-3 py-2 text-center">{formatDateTime(row.maturityDate) || '—'}</td>
                                    <td className="border border-black px-3 py-2 text-center">{formatRate(row.serviceRate)}</td>
                                    <td className="border border-black px-3 py-2 text-center">{formatRate(row.interestRate)}</td>
                                    <td className="border border-black px-3 py-2 text-right">{formatMoney(row.pawnPrice)}</td>
                                    <td className="border border-black px-3 py-2 text-center">{row.term}</td>
                                    <td className="border border-black px-3 py-2 text-center">
                                        {row.isRenewed ? 'ដាក់ឡើងវិញ' : 'ថ្មី'}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                    {!loading && !error && isDateRangeValid && filteredRows.length > 0 && (
                        <tfoot className="border-t-2 border-gray-800 bg-[#f7deb0] font-bold text-gray-900">
                            {[
                                { label: 'សរុបអតិថិជនថ្មី', count: totals.newCount, amount: totals.newPawnPrice },
                                { label: 'សរុបអតិថិជនដាក់ឡើងវិញ', count: totals.renewedCount, amount: totals.renewedPawnPrice },
                                { label: 'សរុបរួម', count: totals.totalCount, amount: totals.totalPawnPrice },
                            ].map((total) => (
                                <tr key={total.label}>
                                    <td colSpan={8} className="border border-gray-800 px-3 py-3">
                                        {total.label} ({total.count})
                                    </td>
                                    <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(total.amount)}</td>
                                    <td colSpan={2} className="border border-gray-800 px-3 py-3" />
                                </tr>
                            ))}
                        </tfoot>
                    )}
                </table>
            </div>
        </main>
    );
}

export default StockPawnReport;
