import { useEffect, useMemo, useRef, useState } from 'react';
import { FaSearch } from 'react-icons/fa';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import {
    checkInstallmentPayment,
    checkRedeemMorePayment,
    rejectInstallmentPayment,
    rejectRedeemMorePayment,
} from '../../../../services/contracts';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import DateFilterDropdown from '../../../components/DateFilterDropdown';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import CustomDatePicker from '../../../contract/applicent/components/create_contract/CustomDatePicker';
import CustomTimePicker from '../../../contract/approve/components/CustomTimePicker';
import useContractList from '../../../contract/hooks/useContractList';
import formatContractNumber from '../../../contract/utils/formatContractNumber';
import ContractNumberLink from '../../../contract/components/ContractNumberLink';
import formatDateTime from '../../../contract/utils/formatDateTime';
import ReceiptLink from '../../Recipt/components/ReceiptLink';
import { getReceiptAmounts } from '../../Recipt/utils/receiptDetails';
import NameSelect from '../../../settings/Name/components/NameSelect';
import {
    getCurrentMonthPaymentDateRange,
    getDefaultPaymentCheckDate,
    getDefaultPaymentCheckTime,
    getPaymentCheckMinimumDate,
    getPaymentCheckMinimumTime,
    isPaymentDateInRange,
    isPaymentCheckTimeBefore,
    validatePaymentCheckDateTime,
} from '../utils/paymentCheckDateRules';

const TABS = [
    { id: 'pending', label: 'Pending Check', status: 'Pending Paid' },
    { id: 'checked', label: 'Checked', status: 'Paid', excludeKind: 'penalty' },
    { id: 'non_compliance', label: 'Non-Compliance', status: 'Paid', kind: 'penalty' },
    { id: 'rejected', label: 'Rejected', status: 'Rejected' },
    { id: 'more', label: 'System Fee' },
];

const matchesTab = (payment, tab) => tab.id === 'more'
    ? payment.kind === 'other'
    : payment.status === tab.status
        && (!tab.kind || payment.kind === tab.kind)
        && (!tab.excludeKind || payment.kind !== tab.excludeKind);

const formatMoney = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const toAmount = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount) ? amount : 0;
};

const toIsoDate = (value) => {
    const match = String(value || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

const toPaymentDate = (date) => date
    ? `${String(date.getDate()).padStart(2, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${date.getFullYear()}`
    : '';

const toPickerDate = (value) => {
    const isoDate = toIsoDate(value);
    if (!isoDate) return null;
    const [year, month, day] = isoDate.split('-').map(Number);
    return new Date(year, month - 1, day);
};

const getPaymentType = (payment, contract) => {
    if (payment.paymentType) return payment.paymentType;
    if (payment.kind === 'other') return 'System Fee';
    if (payment.kind === 'penalty') {
        const allPenalties = (contract?.paymentSchedule?.rows || []).flatMap((r) => (
            (r.payments || []).filter((p) => p.kind === 'penalty')
        )).sort((a, b) => new Date(a.recordedAt || a.date || 0) - new Date(b.recordedAt || b.date || 0));
        const index = allPenalties.findIndex((p) => (
            (p.paymentId && p.paymentId === payment.paymentId) ||
            (p.orReceipt && p.orReceipt === payment.orReceipt) ||
            p === payment
        ));
        const num = index >= 0 ? index + 1 : 1;
        return `Non-Compliance-${num}`;
    }
    if (payment.kind === 'payoff') return 'Pay off';
    return 'Paid';
};

export default function Check() {
    const { contracts, loading, error, refresh } = useContractList('installment_check');
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(
        '/installment/check/check_list',
        TABS,
        'pending',
    );
    const [search, setSearch] = useState('');
    const [defaultDateRange] = useState(getCurrentMonthPaymentDateRange);
    const [dateRange, setDateRange] = useState(defaultDateRange);
    const [initialPickerRange] = useState(() => ({
        start: toPickerDate(defaultDateRange.fromDate),
        end: toPickerDate(defaultDateRange.toDate),
    }));
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [checkingId, setCheckingId] = useState('');
    const [actionError, setActionError] = useState('');
    const [selectedCheck, setSelectedCheck] = useState(null);
    const [isRejecting, setIsRejecting] = useState(false);
    const [rejectionComment, setRejectionComment] = useState('');
    const [submittedBy, setSubmittedBy] = useState('');
    const [checkedBy, setCheckedBy] = useState('');
    const [reference, setReference] = useState('');
    const [remark, setRemark] = useState('');
    const [checkedDate, setCheckedDate] = useState(() => getDefaultPaymentCheckDate(null));
    const [checkedTime, setCheckedTime] = useState(() => getDefaultPaymentCheckTime(null, getDefaultPaymentCheckDate(null)));
    const [isItemsDropdownOpen, setIsItemsDropdownOpen] = useState(false);
    const [isItemsRendered, setIsItemsRendered] = useState(false);
    const [isItemsClosing, setIsItemsClosing] = useState(false);
    const itemsDropdownRef = useRef(null);

    const handleDateFilter = ({ start, end }) => {
        setDateRange({
            fromDate: toPaymentDate(start),
            toDate: toPaymentDate(end),
        });
    };

    const payments = useMemo(() => contracts.flatMap((contract) => {
        const rows = contract.paymentSchedule?.rows;
        if (!contract.paymentSchedule?.finalizedAt || !Array.isArray(rows)) return [];

        const installmentPayments = rows.flatMap((row, index) => (row.payments || [])
            .filter((payment) => TABS.some((tab) => matchesTab(payment, tab)))
            .map((payment) => ({
                id: `${contract._id}-${row.month || index + 1}-${payment.paymentId || payment.orReceipt || payment.reference}`,
                contract,
                row,
                installment: row.month || index + 1,
                payment,
            })));
        const redeemMorePayments = (contract.redemption?.otherPayments || [])
            .filter((payment) => TABS.some((tab) => matchesTab(payment, tab)))
            .map((payment) => ({
                id: `${contract._id}-more-${payment.paymentId || payment.orReceipt}`,
                contract,
                row: {},
                installment: 'System Fee',
                isRedeemMore: true,
                payment,
            }));
        return [...installmentPayments, ...redeemMorePayments];
    }), [contracts]);

    const tabCounts = useMemo(() => Object.fromEntries(
        TABS.map((tab) => [tab.id, payments.filter((item) => matchesTab(item.payment, tab)).length]),
    ), [payments]);

    const visiblePayments = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();
        const tab = TABS.find((item) => item.id === activeTab);
        const filteredPayments = payments.filter(({ contract, installment, payment }) => {
            if (!tab || !matchesTab(payment, tab)) return false;
            if ((dateRange.fromDate || dateRange.toDate)
                && !isPaymentDateInRange(payment, dateRange.fromDate, dateRange.toDate)) return false;
            if (!normalizedSearch) return true;
            const data = contract.data || {};
            return [
                data.nameEn,
                data.nameKh,
                data.customerId,
                data.idNumber,
                data.brand,
                data.subBrand,
                contract.contractNumber,
                installment,
                payment.orReceipt,
                payment.reference,
                payment.comment,
                payment.otherReason,
                payment.remark,
                payment.rejectionComment,
                payment.rejectedBy,
                getPaymentType(payment, contract),
            ].some((value) => String(value || '').toLowerCase().includes(normalizedSearch));
        });
        return filteredPayments.sort((left, right) => {
            const leftDate = activeTab === 'rejected'
                ? left.payment.rejectedAt || left.payment.recordedAt || left.payment.date
                : left.payment.recordedAt || left.payment.date;
            const rightDate = activeTab === 'rejected'
                ? right.payment.rejectedAt || right.payment.recordedAt || right.payment.date
                : right.payment.recordedAt || right.payment.date;
            return new Date(rightDate || 0).getTime() - new Date(leftDate || 0).getTime();
        });
    }, [activeTab, dateRange.fromDate, dateRange.toDate, payments, search]);

    useEffect(() => setCurrentPage(1), [activeTab, dateRange.fromDate, dateRange.toDate, itemsPerPage, search]);

    useEffect(() => {
        if (isItemsDropdownOpen) {
            setIsItemsRendered(true);
            setIsItemsClosing(false);
        } else if (isItemsRendered) {
            setIsItemsClosing(true);
            const timer = window.setTimeout(() => {
                setIsItemsRendered(false);
                setIsItemsClosing(false);
            }, 150);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [isItemsDropdownOpen, isItemsRendered]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (itemsDropdownRef.current && !itemsDropdownRef.current.contains(event.target)) {
                setIsItemsDropdownOpen(false);
            }
        };
        if (isItemsDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isItemsDropdownOpen]);

    const pageCount = Math.max(1, Math.ceil(visiblePayments.length / itemsPerPage));
    const pagePayments = visiblePayments.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const firstItem = visiblePayments.length ? (currentPage - 1) * itemsPerPage + 1 : 0;
    const lastItem = Math.min(currentPage * itemsPerPage, visiblePayments.length);
    const paymentTotals = useMemo(() => pagePayments.reduce((totals, item) => {
        totals.amount += toAmount(item.payment.paymentAmount);
        if (activeTab === 'checked') {
            const amounts = getReceiptAmounts(item);
            totals.principal += toAmount(amounts.principal);
            totals.interest += toAmount(amounts.interest);
            totals.penalty += toAmount(amounts.penalty);
        }
        return totals;
    }, { amount: 0, principal: 0, interest: 0, penalty: 0 }), [activeTab, pagePayments]);

    const openCheckForm = (item) => {
        setSelectedCheck(item);
        setIsRejecting(false);
        setSubmittedBy(item.payment.submittedBy || '');
        setCheckedBy('');
        setReference(String(
            item.payment.reference
            || (item.payment.kind === 'other' ? item.payment.otherReason : '')
            || (item.payment.kind === 'penalty' ? '' : item.payment.comment || ''),
        ).toUpperCase());
        setRemark(item.payment.remark || '');
        const defaultCheckDate = getDefaultPaymentCheckDate(item.payment);
        setCheckedDate(defaultCheckDate);
        setCheckedTime(getDefaultPaymentCheckTime(item.payment, defaultCheckDate));
        setActionError('');
    };

    const openRejectForm = (item) => {
        setSelectedCheck(item);
        setIsRejecting(true);
        setCheckedBy('');
        setRejectionComment('');
        setActionError('');
    };

    const submitCheck = async (event) => {
        event.preventDefault();
        const isPenalty = selectedCheck?.payment?.kind === 'penalty';
        const isRedeemMore = selectedCheck?.isRedeemMore;
        if (!selectedCheck || !submittedBy.trim() || !checkedBy.trim()
            || (!isPenalty && !isRedeemMore && !reference.trim()) || !toIsoDate(checkedDate) || !checkedTime) {
            setActionError('សូមបញ្ចូលឈ្មោះអ្នកដាក់ស្នើ អ្នកពិនិត្យ កាលបរិច្ឆេទ និងម៉ោង');
            return;
        }
        const dateTimeError = validatePaymentCheckDateTime({
            payment: selectedCheck.payment,
            checkedDate,
            checkedTime,
        });
        if (dateTimeError) {
            setActionError(dateTimeError);
            return;
        }

        setCheckingId(selectedCheck.id);
        setActionError('');
        try {
            const details = {
                orReceipt: selectedCheck.payment.orReceipt,
                submittedBy: submittedBy.trim(),
                checkedBy: checkedBy.trim(),
                reference: selectedCheck.payment.kind === 'penalty'
                    ? selectedCheck.payment.reference || ''
                    : reference.trim() || selectedCheck.payment.reference || selectedCheck.payment.comment || '—',
                remark: remark.trim(),
                checkedDate: toIsoDate(checkedDate),
                checkedTime,
            };
            if (isRedeemMore) {
                await checkRedeemMorePayment(selectedCheck.contract._id, selectedCheck.payment.paymentId, details);
                setActiveTab('more');
            } else {
                await checkInstallmentPayment(selectedCheck.contract._id, selectedCheck.installment, details);
                setActiveTab(selectedCheck.payment.kind === 'penalty' ? 'non_compliance' : 'checked');
            }
            setSelectedCheck(null);
            await refresh();
        } catch (requestError) {
            setActionError(requestError.message || 'Could not confirm payment');
        } finally {
            setCheckingId('');
        }
    };

    const submitReject = async (event) => {
        event.preventDefault();
        if (!selectedCheck || !checkedBy.trim() || !rejectionComment.trim()) {
            setActionError('សូមបញ្ចូលឈ្មោះអ្នកបដិសេធ និងមូលហេតុ');
            return;
        }

        setCheckingId(selectedCheck.id);
        setActionError('');
        try {
            const details = {
                    rejectedBy: checkedBy.trim(),
                    comment: rejectionComment.trim(),
                    paymentId: selectedCheck.payment.paymentId,
                    orReceipt: selectedCheck.payment.orReceipt,
                };
            if (selectedCheck.isRedeemMore) {
                await rejectRedeemMorePayment(selectedCheck.contract._id, selectedCheck.payment.paymentId, details);
            } else {
                await rejectInstallmentPayment(selectedCheck.contract._id, selectedCheck.installment, details);
            }
            setSelectedCheck(null);
            setActiveTab(selectedCheck.isRedeemMore ? 'more' : 'rejected');
            await refresh();
        } catch (requestError) {
            setActionError(requestError.message || 'Could not reject payment');
        } finally {
            setCheckingId('');
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;
    const canReject = canPerform('reject') || canPerform('approve');
    const showActionColumn = activeTab === 'pending' || activeTab === 'more';
    const tableColumnCount = 13
        + (activeTab === 'more' ? 1 : 0)
        + (activeTab === 'rejected' ? 3 : activeTab !== 'pending' ? 2 : 0)
        + (activeTab === 'checked' ? 3 : 0)
        + 2
        + (showActionColumn ? 1 : 0);
    const isRedeemMore = Boolean(selectedCheck?.isRedeemMore);

    return (
        <div className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Installment Payment Check</h1>
                    <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
                        <div className="flex items-center gap-2 text-xs font-medium text-gray-600">
                            <span>Paid Date</span>
                            <DateFilterDropdown
                                align="right"
                                initialRange={initialPickerRange}
                                onFilter={handleDateFilter}
                            />
                        </div>
                        <form
                            className="flex items-center gap-2 rounded-lg border border-transparent bg-gray-100 px-3 py-2 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100"
                            onSubmit={(event) => event.preventDefault()}
                        >
                            <FaSearch className="text-gray-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search customer, contract, receipt..."
                                className="w-56 bg-transparent text-sm outline-none placeholder:text-gray-400"
                                aria-label="Search installment payments"
                            />
                        </form>
                    </div>
                </header>

                <nav aria-label="Payment check status" className="mt-4 flex shrink-0 gap-2 border-b border-gray-200">
                    {visibleTabs.map((tab) => {
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-t-[5px] border-b-2 px-4 py-2.5 text-xs font-semibold tracking-wide transition ${active
                                        ? 'border-blue-950 bg-white text-blue-950'
                                        : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                    }`}
                            >
                                <span className="text-[11pt]">{tab.label}</span>

                            </button>
                        );
                    })}
                </nav>

                {actionError && !selectedCheck && <p role="alert" className="mt-3 text-sm text-red-600">{actionError}</p>}

                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm"
                >
                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                            <tr>
                                <th className="px-2 py-2 text-center">No</th>
                                <th className="px-2 py-2 text-center">Loan Date</th>
                                <th className="px-2 py-2">Customer Name</th>
                                <th className="px-2 py-2 text-center">Contract</th>
                                <th className="px-2 py-2 text-center">Brand</th>
                                <th className="px-2 py-2 text-center">SubBrand</th>
                                <th className="px-2 py-2 text-center">Installment</th>
                                <th className="px-2 py-2 text-center">Payment Type</th>
                                {activeTab === 'more' && <th className="px-2 py-2 text-center">Reason</th>}
                                <th className="px-2 py-2 text-center">Paid Date</th>
                                <th className="px-2 py-2 text-center">OR Receipt</th>
                                <th className="px-2 py-2 text-center">Reference</th>
                                <th className="px-2 py-2 text-center">Payment Method</th>
                                <th className="px-2 py-2 text-center">Submit By</th>
                                {activeTab === 'rejected' ? (
                                    <>
                                        <th className="px-2 py-2 text-center">Rejected By</th>
                                        <th className="px-2 py-2 text-center">Rejected Date</th>
                                        <th className="px-2 py-2 text-center">Comment</th>
                                    </>
                                ) : activeTab !== 'pending' && (
                                    <>
                                        <th className="px-2 py-2 text-center">Checked By</th>
                                        <th className="px-2 py-2 text-center">Check Date</th>
                                    </>
                                )}
                                {activeTab === 'checked' && (
                                    <>
                                        <th className="px-2 py-2 text-right">Principal</th>
                                        <th className="px-2 py-2 text-right">Interest</th>
                                        <th className="px-2 py-2 text-right">Late Penalty</th>
                                    </>
                                )}
                                <th className="px-2 py-2 text-right">Amount</th>
                                <th className="px-2 py-2 text-center">Status</th>
                                {showActionColumn && <th className="px-2 py-2 text-center">Action</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan={tableColumnCount} className="p-6 text-center text-gray-500">Loading payments…</td></tr>}
                            {!loading && error && <tr><td colSpan={tableColumnCount} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                            {!loading && !error && pagePayments.length === 0 && (
                                <tr><td colSpan={tableColumnCount} className="p-6 text-center text-gray-500">No payment records found</td></tr>
                            )}
                            {!loading && !error && pagePayments.map((item, index) => {
                                const { contract, payment } = item;
                                const data = contract.data || {};
                                const amounts = getReceiptAmounts({ contract, row: item.row, payment });
                                return (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                        <td className="px-2 py-2 text-center">{visiblePayments.length - ((currentPage - 1) * itemsPerPage + index)}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(contract.disbursement?.date)}</td>
                                        <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                        <td className="px-2 py-2 text-center"><ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} /></td>
                                        <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{item.isRedeemMore ? 'System Fee' : `${item.installment} / ${contract.paymentSchedule.termMonths || contract.paymentSchedule.rows.length}`}</td>
                                        <td className="px-2 py-2 text-center font-medium">{getPaymentType(payment, contract)}</td>
                                        {activeTab === 'more' && <td className="px-2 py-2 text-center">{payment.otherReason || '—'}</td>}
                                        <td className="px-2 py-2 text-center">{formatDateTime(payment.date, payment.time)}</td>
                                        <td className="px-2 py-2 text-center">{activeTab === 'rejected' && !payment.orReceipt ? '' : <ReceiptLink type="or" contractId={contract._id} receipt={payment.orReceipt} />}</td>
                                        <td className="px-2 py-2 text-center">{payment.reference || payment.comment || payment.otherReason || '—'}</td>
                                        <td className="px-2 py-2 text-center">{payment.paymentMethod || '—'}</td>
                                        <td className="px-2 py-2 text-center">{payment.submittedBy || '—'}</td>
                                        {activeTab === 'rejected' ? (
                                            <>
                                                <td className="px-2 py-2 text-center">{payment.rejectedBy || '—'}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(payment.rejectedAt)}</td>
                                                <td className="px-2 py-2 text-center">{payment.rejectionComment || '—'}</td>
                                            </>
                                        ) : activeTab !== 'pending' && (
                                            <>
                                                <td className="px-2 py-2 text-center">{payment.checkedBy || '—'}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(payment.checkedDate || payment.checkedAt, payment.checkedTime)}</td>
                                            </>
                                        )}
                                        {activeTab === 'checked' && (
                                            <>
                                                <td className="px-2 py-2 text-right">{formatMoney(amounts.principal)}</td>
                                                <td className="px-2 py-2 text-right">{formatMoney(amounts.interest)}</td>
                                                <td className="px-2 py-2 text-right">{formatMoney(amounts.penalty)}</td>
                                            </>
                                        )}
                                        <td className="px-2 py-2 text-right">{formatMoney(payment.paymentAmount)}</td>
                                        <td className="px-2 py-2 text-center">
                                            <span className={`block w-fit rounded-full px-2 py-1 text-[10px] font-bold text-white ${payment.status === 'Paid' ? 'bg-green-600' : payment.status === 'Rejected' ? 'bg-red-600' : 'bg-amber-500'}`}>
                                                {payment.status === 'Paid' ? 'Checked' : payment.status === 'Rejected' ? 'Rejected' : 'Pending'}
                                            </span>
                                        </td>
                                        {showActionColumn && (
                                            <td className="px-2 py-2 text-center">
                                                {payment.status === 'Pending Paid' && <div className="flex justify-center gap-2">
                                                    {canPerform('approve') && (
                                                        <button
                                                            type="button"
                                                            disabled={checkingId === item.id}
                                                            onClick={() => openCheckForm(item)}
                                                            className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            {checkingId === item.id ? 'Checking…' : 'Confirm Check'}
                                                        </button>
                                                    )}
                                                    {canReject && (
                                                        <button
                                                            type="button"
                                                            disabled={checkingId === item.id}
                                                            onClick={() => openRejectForm(item)}
                                                            className="rounded bg-red-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                        >
                                                            Reject
                                                        </button>
                                                    )}
                                                </div>}
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
                        {!loading && !error && (
                            <tfoot className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-800">
                                <tr>
                                    <td
                                        colSpan={tableColumnCount - 2 - Number(showActionColumn) - (activeTab === 'checked' ? 3 : 0)}
                                        className="px-2 py-2"
                                    >
                                        Total
                                    </td>
                                    {activeTab === 'checked' && (
                                        <>
                                            <td className="px-2 py-2 text-right">{formatMoney(paymentTotals.principal)}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(paymentTotals.interest)}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(paymentTotals.penalty)}</td>
                                        </>
                                    )}
                                    <td className="px-2 py-2 text-right">{formatMoney(paymentTotals.amount)}</td>
                                    <td></td>
                                    {showActionColumn && <td></td>}
                                </tr>
                            </tfoot>
                        )}
                    </table>
                </HorizontalTabPanel>

                <footer className="mt-4 flex shrink-0 select-none items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500">
                    <p>
                        Total {TABS.find((tab) => tab.id === activeTab)?.label}:
                        <span className="ml-2 rounded px-2 py-0.5 font-medium">{visiblePayments.length}</span>
                    </p>
                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <p>Items per page:</p>
                            <div className="relative inline-block" ref={itemsDropdownRef}>
                                <button
                                    type="button"
                                    onClick={() => setIsItemsDropdownOpen((open) => !open)}
                                    aria-expanded={isItemsDropdownOpen}
                                    className="flex min-w-15 cursor-pointer select-none items-center justify-between gap-1 border-b border-b-gray-500 pb-0.5 text-xs font-semibold text-gray-700 transition hover:border-b-blue-600 hover:text-blue-600"
                                >
                                    <span>{itemsPerPage}</span>
                                    <MdKeyboardArrowDown className={`text-base text-gray-500 transition-transform duration-200 ${isItemsDropdownOpen ? 'rotate-180' : 'rotate-0'}`} />
                                </button>
                                {isItemsRendered && (
                                    <div className={`absolute bottom-full left-1/2 z-50 mb-1 w-16 -translate-x-1/2 select-none rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${isItemsClosing ? 'animate-dropdown-up-out' : 'animate-dropdown-up'}`}>
                                        {[10, 25, 50, 100, 500].map((size) => (
                                            <button
                                                key={size}
                                                type="button"
                                                onClick={() => {
                                                    setItemsPerPage(size);
                                                    setIsItemsDropdownOpen(false);
                                                }}
                                                className={`w-full cursor-pointer py-1.5 text-center text-xs font-medium transition ${itemsPerPage === size
                                                    ? 'bg-blue-600 font-bold text-white'
                                                    : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                                                    }`}
                                            >
                                                {size}
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                        <p>{firstItem} - {lastItem} of {visiblePayments.length}</p>
                        <div className="flex items-center gap-1">
                            <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => page - 1)} className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous page">
                                <MdKeyboardArrowLeft />
                            </button>
                            <button type="button" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)} className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next page">
                                <MdKeyboardArrowRight />
                            </button>
                        </div>
                    </div>
                </footer>
            </div>
            {selectedCheck && (
                <div
                    className=" fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
                    role="presentation"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !checkingId) setSelectedCheck(null);
                    }}
                >
                    <form
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="check-payment-title"
                        onSubmit={isRejecting ? submitReject : submitCheck}
                        className="w-full max-w-xl rounded-xl bg-white p-5 shadow-2xl"
                    >
                        <h2 id="check-payment-title" className="text-lg font-semibold text-gray-800">
                            {isRejecting ? 'Reject Payment' : 'Confirm Payment Check'}
                        </h2>
                        <p className="mt-1 text-sm text-gray-500">
                            <ReceiptLink type="or" contractId={selectedCheck.contract._id} receipt={selectedCheck.payment.orReceipt} />
                            {' · '}{isRedeemMore ? 'System Fee Payment' : `Month ${selectedCheck.installment}`}
                        </p>
                        <div className="mt-4 grid w-full gap-4 sm:grid-cols-12">
                            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 sm:col-span-12 flex items-center justify-between text-xs text-blue-900 font-medium">
                                <span>Payment Type: <strong className="text-blue-950 font-bold">{getPaymentType(selectedCheck.payment, selectedCheck.contract)}</strong></span>
                                <span>Amount: <strong>{formatMoney(selectedCheck.payment.paymentAmount)}</strong></span>
                            </div>
                            {isRejecting ? (
                                <>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                        Rejected By<span className="ml-1 text-red-500">*</span>
                                        <NameSelect
                                            value={checkedBy}
                                            onChange={setCheckedBy}
                                            disabled={Boolean(checkingId)}
                                            className="mt-1 w-full"
                                            autoFocus
                                        />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                        Comment<span className="ml-1 text-red-500">*</span>
                                        <textarea
                                            required
                                            maxLength={1000}
                                            value={rejectionComment}
                                            onChange={(event) => setRejectionComment(event.target.value)}
                                            disabled={Boolean(checkingId)}
                                            className="mt-1 min-h-24 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
                                            placeholder="Enter reason for rejection"
                                        />
                                    </label>
                                </>
                            ) : (
                                <>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-6">
                                        Submit By
                                        <NameSelect
                                            value={submittedBy}
                                            onChange={setSubmittedBy}
                                            disabled={Boolean(checkingId)}
                                            className="mt-1 w-full"
                                        />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-6">
                                        Checked By
                                        <NameSelect
                                            value={checkedBy}
                                            onChange={setCheckedBy}
                                            disabled={Boolean(checkingId)}
                                            className="mt-1 w-full"
                                            autoFocus
                                        />
                                    </label>
                                </>
                            )}
                            {!isRejecting && selectedCheck.payment.kind === 'penalty' ? (
                                <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                    Comment
                                    <input
                                        value={selectedCheck.payment.comment || reference}
                                        readOnly
                                        disabled
                                        className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-600"
                                    />
                                </label>
                            ) : !isRejecting && (
                                <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                    Reference{!isRedeemMore && <span className="ml-1 text-red-500">*</span>}
                                    <input
                                        required={!isRedeemMore}
                                        value={reference}
                                        onChange={(event) => setReference(event.target.value.toUpperCase())}
                                        disabled={Boolean(checkingId)}
                                        className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
                                        placeholder="Enter payment reference"
                                    />
                                </label>
                            )}
                            {!isRejecting && (
                                <>
                            <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                Remark
                                <input
                                    value={remark}
                                    onChange={(event) => setRemark(event.target.value)}
                                    disabled={Boolean(checkingId)}
                                    className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
                                    placeholder="Enter remark (optional)"
                                />
                            </label>
                            <label className="text-xs font-medium text-gray-700 sm:col-span-5">
                                Check Date
                                <div className="mt-1">
                                    <CustomDatePicker
                                        value={checkedDate}
                                        minDate={getPaymentCheckMinimumDate(selectedCheck.payment)}
                                        onChange={(date) => {
                                            setCheckedDate(date);
                                            const minimumTime = getPaymentCheckMinimumTime(selectedCheck.payment, date);
                                            if (minimumTime && isPaymentCheckTimeBefore(checkedTime, minimumTime)) {
                                                setCheckedTime(minimumTime);
                                            }
                                            setActionError('');
                                        }}
                                        placeholder="DD-MM-YYYY"
                                    />
                                </div>
                            </label>
                            <label className="text-xs font-medium text-gray-700 sm:col-span-7">
                                Check Time
                                <div className="mt-1">
                                    <CustomTimePicker
                                        value={checkedTime}
                                        minTime={getPaymentCheckMinimumTime(selectedCheck.payment, checkedDate)}
                                        onChange={(time) => {
                                            setCheckedTime(time);
                                            setActionError('');
                                        }}
                                    />
                                </div>
                            </label>
                                </>
                            )}
                        </div>
                        {actionError && <p role="alert" className="mt-3 text-sm text-red-600">{actionError}</p>}
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                disabled={Boolean(checkingId)}
                                onClick={() => setSelectedCheck(null)}
                                className="rounded border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            {(isRejecting ? canReject : canPerform('approve')) && <button
                                type="submit"
                                disabled={Boolean(checkingId)}
                                className={`rounded px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${isRejecting ? 'bg-red-700 hover:bg-red-800' : 'bg-blue-700 hover:bg-blue-800'}`}
                            >
                                {checkingId ? (isRejecting ? 'Rejecting…' : 'Checking…') : isRejecting ? 'Reject Payment' : 'Confirm Check'}
                            </button>}
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
