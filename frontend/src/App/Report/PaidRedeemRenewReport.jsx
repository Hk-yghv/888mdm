import { useMemo, useState } from 'react';
import { FaFileExcel } from 'react-icons/fa';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import DateFilterDropdown from '../components/DateFilterDropdown';
import formatReportDate from './formatReportDate';
import useContractList from '../contract/hooks/useContractList';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { getCurrentMonthRange } from './installmentReportUtils';
import { exportPaidRedeemRenewReportToExcel } from './paidRedeemRenewReportExport';
import {
    filterPaidRedeemRenewRows,
    getPaidRedeemRenewRows,
    summarizePaidRedeemRenewRows,
} from './paidRedeemRenewReportUtils';

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const formatReportAmount = (value) => (value == null ? '' : formatMoney(value));

function TotalRow({ label, count, totals, borderTop = false }) {
    return (
        <tr className={`bg-[#f7deb0] font-bold text-gray-900 ${borderTop ? 'border-t-2 border-gray-900' : ''}`}>
            <td colSpan={6} className="border border-black px-3 py-3">
                {label} ({count})
            </td>
            <td className="border border-black px-2 py-3 text-right">{formatMoney(totals.principal)}</td>
            <td className="border border-black px-2 py-3 text-right">{formatMoney(totals.interest)}</td>
            <td className="border border-black px-2 py-3 text-right">{formatMoney(totals.systemFee)}</td>
            <td className="border border-black px-2 py-3 text-right">{formatMoney(totals.penalty)}</td>
            <td className="border border-black px-2 py-3 text-right">{formatMoney(totals.waived)}</td>
            <td className="border border-black px-2 py-3" />
        </tr>
    );
}

function ReportRows({ rows, startIndex }) {
    return rows.map((row, index) => (
        <tr key={row.id} className="text-gray-800 hover:bg-amber-50">
            <td className="border border-black px-2 py-2 text-center">{startIndex + index + 1}</td>
            <td className="border border-black px-2 py-2 text-center">{formatReportDate(row.redeemDate || row.paymentDate) || '—'}</td>
            <td className="border border-black px-3 py-2">{row.customerName}</td>
            <td className="border border-black px-3 py-2 text-center">
                <ContractNumberLink
                    contractId={row.contract._id}
                    contractNumber={row.contract.contractNumber}
                />
            </td>
            <td className="whitespace-nowrap border border-black px-2 py-2">{row.assetDescription}</td>
            <td className="border border-black px-2 py-2 text-center">{row.redeemType}</td>
            <td className="border border-black px-2 py-2 text-right">{formatReportAmount(row.principal)}</td>
            <td className="border border-black px-2 py-2 text-right">{formatReportAmount(row.interest)}</td>
            <td className="border border-black px-2 py-2 text-right">{Number(row.systemFee) ? formatMoney(row.systemFee) : ''}</td>
            <td className="border border-black px-2 py-2 text-right">{Number(row.penalty) ? formatMoney(row.penalty) : ''}</td>
            <td className="border border-black px-2 py-2 text-right">{Number(row.waived) ? formatMoney(row.waived) : ''}</td>
            <td className="border border-black px-2 py-2 text-center">{row.paymentMethod}</td>
        </tr>
    ));
}

function PaidRedeemRenewReport() {
    const { contracts, loading, error } = useContractList('all', undefined, true);
    const [initialDateRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialDateRange.fromDate);
    const [toDate, setToDate] = useState(initialDateRange.toDate);
    const [isExporting, setIsExporting] = useState(false);
    const [exportError, setExportError] = useState('');
    const canPerform = usePageActionPermissions('/report/paid-redeem-renew/list');
    const rows = useMemo(() => getPaidRedeemRenewRows(contracts), [contracts]);
    const filteredRows = useMemo(
        () => filterPaidRedeemRenewRows(rows, { fromDate, toDate }),
        [rows, fromDate, toDate],
    );
    const payoffRows = useMemo(() => filteredRows.filter((row) => row.isPayoff), [filteredRows]);
    const installmentRows = useMemo(() => filteredRows.filter((row) => !row.isPayoff), [filteredRows]);
    const payoffTotals = useMemo(() => summarizePaidRedeemRenewRows(payoffRows), [payoffRows]);
    const installmentTotals = useMemo(() => summarizePaidRedeemRenewRows(installmentRows), [installmentRows]);
    const totals = useMemo(() => summarizePaidRedeemRenewRows(filteredRows), [filteredRows]);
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
            await exportPaidRedeemRenewReportToExcel(filteredRows, { fromDate, toDate });
        } catch (exportFailure) {
            setExportError(exportFailure instanceof Error
                ? exportFailure.message
                : 'Could not export the Paid/Redeem/Renew report.');
        } finally {
            setIsExporting(false);
        }
    };

    return (
        <main className="flex min-h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-x-clip bg-gray-50 p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Paid/Redeem/Renew REPORT</h1>
                <section aria-label="Paid, redeem, and renew report date filter" className="flex shrink-0 flex-wrap items-end gap-3 rounded-lg border border-gray-200 bg-white p-3">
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
                        <p>Payment/Check/request date range</p>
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
                <table className="min-w-[1600px] w-full table-fixed border-collapse border border-gray-800 text-left text-xs">
                    <thead className="bg-[#f7deb0] text-gray-900">
                        <tr>
                            <th rowSpan={3} className="w-[4%] border border-black px-1 py-3 text-center">No</th>
                            <th rowSpan={3} className="w-[10%] border border-black px-2 py-3 text-center">ថ្ងៃលោះទ្រព្យ</th>
                            <th rowSpan={3} className="w-[12%] border border-black px-2 py-3 text-center">ឈ្មោះអតិថិជន</th>
                            <th rowSpan={3} className="w-[11%] border border-black px-2 py-3 text-center">លេខកិច្ចសន្យា</th>
                            <th rowSpan={3} className="w-[23%] border border-black px-2 py-3 text-center">ប្រភេទបញ្ចាំ</th>
                            <th rowSpan={3} className="w-[10%] border border-black px-2 py-3 text-center">Redeem Type</th>
                            <th colSpan={5} className="border border-black px-2 py-1 text-center">Redeem</th>
                            <th rowSpan={3} className="w-[10%] border border-black px-2 py-3 text-center">Payment Method</th>
                        </tr>
                        <tr>
                            <th rowSpan={2} className="w-[8%] border border-black px-2 py-2 text-center">Principle</th>
                            <th rowSpan={2} className="w-[9%] border border-black px-2 py-2 text-center">Interest&amp;Fee</th>
                            <th rowSpan={2} className="w-[8%] border border-black px-2 py-2 text-center">System Fee</th>
                            <th colSpan={2} className="border border-black px-2 py-1 text-center">Penalty</th>
                        </tr>
                        <tr>
                            <th className="w-[7%] border border-black px-2 py-2 text-center">Paid</th>
                            <th className="w-[7%] border border-black px-2 py-2 text-center">Waived</th>
                        </tr>
                    </thead>
                    {!loading && !error && isDateRangeValid && (
                        <>
                            <tbody>
                                {payoffRows.length > 0 ? (
                                    <ReportRows rows={payoffRows} startIndex={0} />
                                ) : (
                                    <tr>
                                        <td colSpan={12} className="border border-black p-4 text-center text-gray-500">No paid-off or redeem records found.</td>
                                    </tr>
                                )}
                                <TotalRow
                                    label="សរុបអតិថិជនបង់ផ្តាច់និងលោះ"
                                    count={payoffTotals.payoffCount}
                                    totals={{
                                        principal: payoffTotals.payoffPrincipal,
                                        interest: payoffTotals.payoffInterest,
                                        systemFee: payoffTotals.payoffSystemFee,
                                        penalty: payoffTotals.payoffPenalty,
                                        waived: payoffTotals.payoffWaived,
                                    }}
                                />
                                {installmentRows.length > 0 ? (
                                    <ReportRows rows={installmentRows} startIndex={payoffRows.length} />
                                ) : (
                                    <tr>
                                        <td colSpan={12} className="border border-black p-4 text-center text-gray-500">No regular paid installments found.</td>
                                    </tr>
                                )}
                                <TotalRow
                                    label="សរុបអតិថិជនបង់ដើម"
                                    count={installmentTotals.installmentCount}
                                    totals={{
                                        principal: installmentTotals.installmentPrincipal,
                                        interest: installmentTotals.installmentInterest,
                                        systemFee: installmentTotals.installmentSystemFee,
                                        penalty: installmentTotals.installmentPenalty,
                                        waived: installmentTotals.installmentWaived,
                                    }}
                                    borderTop
                                />
                                <TotalRow
                                    label="សរុបរួម"
                                    count={totals.totalCount}
                                    totals={{
                                        principal: totals.totalPrincipal,
                                        interest: totals.totalInterest,
                                        systemFee: totals.totalSystemFee,
                                        penalty: totals.totalPenalty,
                                        waived: totals.totalWaived,
                                    }}
                                    borderTop
                                />
                            </tbody>
                        </>
                    )}
                    {loading && <tbody><tr><td colSpan={12} className="p-6 text-center text-gray-500">Loading Paid/Redeem/Renew report…</td></tr></tbody>}
                    {!loading && error && <tbody><tr><td colSpan={12} role="alert" className="p-6 text-center text-red-600">{error}</td></tr></tbody>}
                </table>
            </div>
        </main>
    );
}

export default PaidRedeemRenewReport;
