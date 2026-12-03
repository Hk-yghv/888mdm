import { useEffect, useMemo, useRef, useState } from 'react';
import { FaSearch } from 'react-icons/fa';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import { checkInstallmentPayment } from '../../../../services/contracts';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import CustomDatePicker from '../../../contract/applicent/components/create_contract/CustomDatePicker';
import CustomTimePicker from '../../../contract/approve/components/CustomTimePicker';
import useContractList from '../../../contract/hooks/useContractList';
import formatContractNumber from '../../../contract/utils/formatContractNumber';
import ContractNumberLink from '../../../contract/components/ContractNumberLink';
import formatDateTime from '../../../contract/utils/formatDateTime';
import ReceiptLink from '../../Recipt/components/ReceiptLink';
import NameSelect from '../../../settings/Name/components/NameSelect';

const TABS = [
    { id: 'pending', label: 'Pending Check', status: 'Pending Paid' },
    { id: 'checked', label: 'Checked', status: 'Paid', excludeKind: 'penalty' },
    { id: 'non_compliance', label: 'Non-Compliance', status: 'Paid', kind: 'penalty' },
];

const matchesTab = (payment, tab) => payment.status === tab.status
    && (!tab.kind || payment.kind === tab.kind)
    && (!tab.excludeKind || payment.kind !== tab.excludeKind);

const formatMoney = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const getCambodiaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.day}-${values.month}-${values.year}`;
};

const getCambodiaTime = () => new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
}).format(new Date());

const toIsoDate = (value) => {
    const match = String(value || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

const getPaymentType = (payment, contract) => {
    if (payment.paymentType) return payment.paymentType;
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
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [checkingId, setCheckingId] = useState('');
    const [actionError, setActionError] = useState('');
    const [selectedCheck, setSelectedCheck] = useState(null);
    const [submittedBy, setSubmittedBy] = useState('');
    const [checkedBy, setCheckedBy] = useState('');
    const [reference, setReference] = useState('');
    const [remark, setRemark] = useState('');
    const [checkedDate, setCheckedDate] = useState(getCambodiaDate());
    const [checkedTime, setCheckedTime] = useState(getCambodiaTime());
    const [isItemsDropdownOpen, setIsItemsDropdownOpen] = useState(false);
    const [isItemsRendered, setIsItemsRendered] = useState(false);
    const [isItemsClosing, setIsItemsClosing] = useState(false);
    const itemsDropdownRef = useRef(null);

    const payments = useMemo(() => contracts.flatMap((contract) => {
        const rows = contract.paymentSchedule?.rows;
        if (!contract.paymentSchedule?.finalizedAt || !Array.isArray(rows)) return [];

        return rows.flatMap((row, index) => (row.payments || [])
            .filter((payment) => TABS.some((tab) => matchesTab(payment, tab)))
            .map((payment) => ({
                id: `${contract._id}-${row.month || index + 1}-${payment.paymentId || payment.orReceipt || payment.reference}`,
                contract,
                row,
                installment: row.month || index + 1,
                payment,
            })));
    }), [contracts]);

    const tabCounts = useMemo(() => Object.fromEntries(
        TABS.map((tab) => [tab.id, payments.filter((item) => matchesTab(item.payment, tab)).length]),
    ), [payments]);

    const visiblePayments = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();
        const tab = TABS.find((item) => item.id === activeTab);
        const filteredPayments = payments.filter(({ contract, installment, payment }) => {
            if (!tab || !matchesTab(payment, tab)) return false;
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
                payment.remark,
                getPaymentType(payment, contract),
            ].some((value) => String(value || '').toLowerCase().includes(normalizedSearch));
        });
        if (activeTab === 'non_compliance') {
            return filteredPayments.sort((left, right) => (
                new Date(right.payment.recordedAt || right.payment.date || 0)
                    - new Date(left.payment.recordedAt || left.payment.date || 0)
            ));
        }
        return filteredPayments;
    }, [activeTab, payments, search]);

    useEffect(() => setCurrentPage(1), [activeTab, itemsPerPage, search]);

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

    const openCheckForm = (item) => {
        setSelectedCheck(item);
        setSubmittedBy(item.payment.submittedBy || '');
        setCheckedBy('');
        setReference(String(item.payment.reference || (item.payment.kind === 'penalty' ? '' : item.payment.comment || '')).toUpperCase());
        setRemark(item.payment.remark || '');
        setCheckedDate(getCambodiaDate());
        setCheckedTime(getCambodiaTime());
        setActionError('');
    };

    const submitCheck = async (event) => {
        event.preventDefault();
        const isPenalty = selectedCheck?.payment?.kind === 'penalty';
        if (!selectedCheck || !submittedBy.trim() || !checkedBy.trim() || (!isPenalty && !reference.trim()) || !toIsoDate(checkedDate) || !checkedTime) {
            setActionError('សូមបញ្ចូលឈ្មោះអ្នកដាក់ស្នើ អ្នកពិនិត្យ កាលបរិច្ឆេទ និងម៉ោង');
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
            await checkInstallmentPayment(selectedCheck.contract._id, selectedCheck.installment, details);
            setActiveTab(selectedCheck.payment.kind === 'penalty' ? 'non_compliance' : 'checked');
            setSelectedCheck(null);
            await refresh();
        } catch (requestError) {
            setActionError(requestError.message || 'Could not confirm payment');
        } finally {
            setCheckingId('');
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <div className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Installment Payment Check</h1>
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
                                <th className="px-2 py-2 text-center">Paid Date</th>
                                <th className="px-2 py-2 text-center">OR Receipt</th>
                                <th className="px-2 py-2 text-center">Reference</th>
                                <th className="px-2 py-2 text-center">Payment Method</th>
                                <th className="px-2 py-2 text-center">Submit By</th>
                                {activeTab !== 'pending' && (
                                    <>
                                        <th className="px-2 py-2 text-center">Checked By</th>
                                        <th className="px-2 py-2 text-center">Check Date</th>
                                    </>
                                )}
                                <th className="px-2 py-2 text-right">Amount</th>
                                <th className="px-2 py-2 text-center">Status</th>
                                {activeTab === 'pending' && <th className="px-2 py-2 text-center">Action</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan={activeTab === 'pending' ? 16 : 17} className="p-6 text-center text-gray-500">Loading payments…</td></tr>}
                            {!loading && error && <tr><td colSpan={activeTab === 'pending' ? 16 : 17} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                            {!loading && !error && pagePayments.length === 0 && (
                                <tr><td colSpan={activeTab === 'pending' ? 16 : 17} className="p-6 text-center text-gray-500">No payment records found</td></tr>
                            )}
                            {!loading && !error && pagePayments.map((item, index) => {
                                const { contract, row, payment } = item;
                                const data = contract.data || {};
                                return (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                        <td className="px-2 py-2 text-center">{visiblePayments.length - ((currentPage - 1) * itemsPerPage + index)}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(contract.disbursement?.date)}</td>
                                        <td className="px-2 py-2">{data.nameEn || data.nameKh || '—'}</td>
                                        <td className="px-2 py-2 text-center"><ContractNumberLink contractId={contract._id} contractNumber={contract.contractNumber} /></td>
                                        <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{item.installment} / {contract.paymentSchedule.termMonths || contract.paymentSchedule.rows.length}</td>
                                        <td className="px-2 py-2 text-center font-medium">{getPaymentType(payment, contract)}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(payment.date, payment.time)}</td>
                                        <td className="px-2 py-2 text-center"><ReceiptLink type="or" contractId={contract._id} receipt={payment.orReceipt} /></td>
                                        <td className="px-2 py-2 text-center">{payment.reference || payment.comment || '—'}</td>
                                        <td className="px-2 py-2 text-center">{payment.paymentMethod || '—'}</td>
                                        <td className="px-2 py-2 text-center">{payment.submittedBy || '—'}</td>
                                        {activeTab !== 'pending' && (
                                            <>
                                                <td className="px-2 py-2 text-center">{payment.checkedBy || '—'}</td>
                                                <td className="px-2 py-2 text-center">{formatDateTime(payment.checkedDate || payment.checkedAt, payment.checkedTime)}</td>
                                            </>
                                        )}
                                        <td className="px-2 py-2 text-right">{formatMoney(payment.paymentAmount)}</td>
                                        <td className="px-2 py-2 text-center">
                                            <span className={`block w-fit rounded-full px-2 py-1 text-[10px] font-bold text-white ${payment.status === 'Paid' ? 'bg-green-600' : 'bg-amber-500'}`}>
                                                {payment.status === 'Paid' ? 'Checked' : 'Pending'}
                                            </span>
                                        </td>
                                        {activeTab === 'pending' && canPerform('approve') && (
                                            <td className="px-2 py-2 text-center">
                                                <button
                                                    type="button"
                                                    disabled={checkingId === item.id}
                                                    onClick={() => openCheckForm(item)}
                                                    className="rounded bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    {checkingId === item.id ? 'Checking…' : 'Confirm Check'}
                                                </button>
                                            </td>
                                        )}
                                    </tr>
                                );
                            })}
                        </tbody>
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
                        onSubmit={submitCheck}
                        className="w-full max-w-xl rounded-xl bg-white p-5 shadow-2xl"
                    >
                        <h2 id="check-payment-title" className="text-lg font-semibold text-gray-800">
                            Confirm Payment Check
                        </h2>
                        <p className="mt-1 text-sm text-gray-500">
                            <ReceiptLink type="or" contractId={selectedCheck.contract._id} receipt={selectedCheck.payment.orReceipt} />
                            {' · Month '}{selectedCheck.installment}
                        </p>
                        <div className="mt-4 grid w-full gap-4 sm:grid-cols-12">
                            <div className="rounded-lg bg-blue-50 border border-blue-200 p-2.5 sm:col-span-12 flex items-center justify-between text-xs text-blue-900 font-medium">
                                <span>Payment Type: <strong className="text-blue-950 font-bold">{getPaymentType(selectedCheck.payment, selectedCheck.contract)}</strong></span>
                                <span>Amount: <strong>{formatMoney(selectedCheck.payment.paymentAmount)}</strong></span>
                            </div>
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
                            {selectedCheck.payment.kind === 'penalty' ? (
                                <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                    Comment
                                    <input
                                        value={selectedCheck.payment.comment || reference}
                                        readOnly
                                        disabled
                                        className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm text-gray-600"
                                    />
                                </label>
                            ) : (
                                <label className="text-xs font-medium text-gray-700 sm:col-span-12">
                                    Reference<span className="ml-1 text-red-500">*</span>
                                    <input
                                        required
                                        value={reference}
                                        onChange={(event) => setReference(event.target.value.toUpperCase())}
                                        disabled={Boolean(checkingId)}
                                        className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60"
                                        placeholder="Enter payment reference"
                                    />
                                </label>
                            )}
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
                                    <CustomDatePicker value={checkedDate} onChange={setCheckedDate} placeholder="DD-MM-YYYY" />
                                </div>
                            </label>
                            <label className="text-xs font-medium text-gray-700 sm:col-span-7">
                                Check Time
                                <div className="mt-1">
                                    <CustomTimePicker value={checkedTime} onChange={setCheckedTime} />
                                </div>
                            </label>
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
                            {canPerform('approve') && <button
                                type="submit"
                                disabled={Boolean(checkingId)}
                                className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                                {checkingId ? 'Checking…' : 'Confirm Check'}
                            </button>}
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
