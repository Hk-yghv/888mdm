import { useMemo, useState } from 'react';
import { FaFileExcel } from 'react-icons/fa';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import formatReportDate from './formatReportDate';
import useContractList from '../contract/hooks/useContractList';
import DateFilterDropdown from '../components/DateFilterDropdown';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { getCurrentMonthRange } from './installmentReportUtils';
import { exportLostUnlostReportToExcel } from './lostUnlostReportExport';
import {
    filterLostUnlostRows,
    getLostUnlostRows,
    summarizeLostUnlostRows,
} from './lostUnlostReportUtils';

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

function LostUnlostReport() {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const canPerform = usePageActionPermissions('/report/lost-unlost/list');
    const rows = useMemo(() => getLostUnlostRows(contracts), [contracts]);
    const filteredRows = useMemo(
        () => filterLostUnlostRows(rows, { fromDate, toDate }),
        [rows, fromDate, toDate],
    );
    const totals = useMemo(() => summarizeLostUnlostRows(filteredRows), [filteredRows]);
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
            await exportLostUnlostReportToExcel(filteredRows);
        } catch (exportFailure) {
            setExportError(exportFailure instanceof Error
                ? exportFailure.message
                : 'Could not export the Lost & Unlost Report.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Lost &amp; Unlost Report</h1>
                <section aria-label="Lost and unlost report controls" className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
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
                        <p>Lost/Unlost date range</p>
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
            <div className="mt-4 w-full max-w-full overflow-x-auto border border-gray-300 bg-white">
                <table className="min-w-[1950px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th rowSpan={2} className="w-[4%] border border-black px-1 py-3 text-center">No</th>
                            <th rowSpan={2} className="w-[9%] border border-black px-2 py-3 text-center">ថ្ងៃ ខែ ឆ្នាំ</th>
                            <th rowSpan={2} className="w-[11%] border border-black px-2 py-3 text-center">លេខកិច្ចសន្យា</th>
                            <th rowSpan={2} className="w-[15%] border border-black px-2 py-3 text-center">ឈ្មោះអតិថិជន</th>
                            <th rowSpan={2} className="w-[22%] border border-black px-2 py-3 text-center">ប្រភេទបញ្ចាំ</th>
                            <th rowSpan={2} className="w-[8%] border border-black px-2 py-3 text-center">លេខទូរស័ព្ទ</th>
                            <th rowSpan={2} className="w-[9%] whitespace-nowrap border border-black px-2 py-3 text-center">ថ្ងៃខែឆ្នាំបញ្ចាំ</th>
                            <th rowSpan={2} className="w-[10%] whitespace-nowrap border border-black px-2 py-3 text-center">ថ្ងៃផុតកំណត់បង់</th>
                            <th colSpan={2} className="border border-black px-2 py-2 text-center">Outstanding Amount</th>
                            <th rowSpan={2} className="w-[6%] border border-black px-1 py-3 text-center">ចំនួនថ្ងៃយឺត</th>
                            <th colSpan={2} className="border border-black px-2 py-2 text-center">Status</th>
                            <th rowSpan={2} className="w-[15%] border border-black px-2 py-3 text-center">មូលហេតុ</th>
                        </tr>
                        <tr>
                            <th className="w-[7%] border border-black px-2 py-2 text-center">Lost</th>
                            <th className="w-[7%] border border-black px-2 py-2 text-center">Unlost</th>
                            <th className="w-[5%] border border-black px-2 py-2 text-center">Lost</th>
                            <th className="w-[5%] border border-black px-2 py-2 text-center">Unlost</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 text-gray-800">
                        {loading && <tr><td colSpan={14} className="p-6 text-center text-gray-500">Loading Lost &amp; Unlost report…</td></tr>}
                        {!loading && error && <tr><td colSpan={14} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                        {!loading && !error && isDateRangeValid && filteredRows.length === 0 && (
                            <tr><td colSpan={14} className="p-6 text-center text-gray-500">No Lost or Unlost records found.</td></tr>
                        )}
                        {!loading && !error && isDateRangeValid && filteredRows.map((row, index) => (
                            <tr key={row.id} className="hover:bg-amber-50">
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">{index + 1}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">{formatReportDate(row.eventDate) || '—'}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">
                                    <ContractNumberLink
                                        contractId={row.contract._id}
                                        contractNumber={row.contract.contractNumber}
                                    />
                                </td>
                                <td className="border border-black px-2 py-2">{row.customerName}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2">{row.assetDescription}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">{row.phoneNumber}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">{formatReportDate(row.pawnDate) || '—'}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-center">{formatReportDate(row.maturityDate) || '—'}</td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-right">
                                    {row.eventType === 'lost' ? formatMoney(row.principalAmount) : ''}
                                </td>
                                <td className="whitespace-nowrap border border-black px-2 py-2 text-right">
                                    {row.eventType === 'unlost' ? formatMoney(row.principalAmount) : ''}
                                </td>
                                <td className="border border-black px-2 py-2 text-center">{row.daysLate}</td>
                                <td className="border border-black px-2 py-2 text-center">{row.lostStatus}</td>
                                <td className="border border-black px-2 py-2 text-center">{row.unlostStatus}</td>
                                <td className="max-w-sm truncate border border-black px-2 py-2" title={row.reason}>{row.reason || '—'}</td>
                            </tr>
                        ))}
                    </tbody>
                    {!loading && !error && isDateRangeValid && filteredRows.length > 0 && (
                        <tfoot className="border-t-2 border-gray-800 bg-[#f7deb0] font-bold text-gray-900">
                            <tr>
                                <td colSpan={8} className="border border-gray-800 px-3 py-3">
                                    សរុប Lost ({totals.lostCount})
                                </td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.lostAmount)}</td>
                                <td className="border border-gray-800 px-3 py-3" />
                                <td colSpan={4} className="border border-gray-800 px-3 py-3" />
                            </tr>
                            <tr>
                                <td colSpan={8} className="border border-gray-800 px-3 py-3">
                                    សរុប Unlost ({totals.unlostCount})
                                </td>
                                <td className="border border-gray-800 px-3 py-3" />
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.unlostAmount)}</td>
                                <td colSpan={4} className="border border-gray-800 px-3 py-3" />
                            </tr>
                            <tr>
                                <td colSpan={8} className="border border-gray-800 px-3 py-3">
                                    សរុបរួម ({totals.totalCount})
                                </td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.lostAmount)}</td>
                                <td className="border border-gray-800 px-3 py-3 text-right">{formatMoney(totals.unlostAmount)}</td>
                                <td colSpan={4} className="border border-gray-800 px-3 py-3" />
                            </tr>
                        </tfoot>
                    )}
                </table>
            </div>
        </main>
    );
}

export default LostUnlostReport;
