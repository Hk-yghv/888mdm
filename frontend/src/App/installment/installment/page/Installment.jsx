import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaCalendarAlt, FaCommentDots, FaSearch } from 'react-icons/fa';
import { CiMenuKebab } from 'react-icons/ci';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight, MdOutlinePayments, MdOutlineWarningAmber } from 'react-icons/md';
import { HiMiniCalendarDateRange } from 'react-icons/hi2';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import DateFilterDropdown from '../../../components/DateFilterDropdown';
import { SubpageAccessDenied, usePageActionPermissions, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import useContractList from '../../../contract/hooks/useContractList';
import formatContractNumber from '../../../contract/utils/formatContractNumber';
import formatDateTime from '../../../contract/utils/formatDateTime';
import { getDateDayNumber, getOtherChargesTotal, getPaidLateDetails } from '../repaymentScheduleUtils';
import { addInstallmentMoreCharge, applyContractAction, listContracts, submitInstallmentPayment, submitInstallmentPayoff, submitInstallmentPenalty, waiveInstallmentPenalty } from '../../../../services/contracts';
import RepaymentSchedule from '../components/RepaymentSchedule';

const TABS = [
    { id: 'all', label: 'Installment' },
    { id: 'overdue', label: 'Overdue Customer' },
    { id: 'today', label: 'Due Today' },
    { id: 'tomorrow', label: 'Due in 1 day' },
    { id: 'threeDays', label: 'Due in 3 Day' },
    { id: 'overdue5', label: 'Overdue 5 Day' },
    { id: 'overdue7', label: 'Overdue 7 day' },
];

const formatMoney = (value) => {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const formatDayCount = (days) => `${days} ${days === 1 ? 'day' : 'days'}`;

function InstallmentStatus({ item }) {
    const { dueStatus, daysFromDue, lateDays } = item;
    const value = dueStatus === 'Overdue'
        ? `Overdue ${formatDayCount(lateDays)}`
        : dueStatus === 'Due Today'
            ? 'Due Today'
            : dueStatus === 'Upcoming' && Number.isFinite(daysFromDue) && daysFromDue > 0
                ? `Due in ${formatDayCount(daysFromDue)}`
                : dueStatus;
    const color = value === 'Paid'
        ? 'bg-green-500'
        : dueStatus === 'Overdue'
            ? 'bg-red-500'
            : dueStatus === 'Pending Paid'
                ? 'bg-amber-500'
                : dueStatus === 'Due Today'
                    ? 'bg-amber-500'
                    : 'bg-blue-600';
    return <span className={`mx-auto block w-fit min-w-20 rounded-2xl px-3 py-1.5 text-[10pt] font-bold text-white ${color}`}>{value}</span>;
}

const getCambodiaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
};

const getCurrentMonthDateRange = () => {
    const [year, month] = getCambodiaDate().split('-').map(Number);
    return {
        start: new Date(year, month - 1, 1),
        end: new Date(year, month, 0),
    };
};

const getDateRangeDayNumber = (date) => (
    date
        ? Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000)
        : null
);

const getInstallmentRows = (contracts) => {
    const today = getDateDayNumber(getCambodiaDate());
    return contracts.flatMap((contract) => {
        const schedule = contract.paymentSchedule;
        if (!schedule || !Array.isArray(schedule.rows) || schedule.rows.length === 0) return [];
        return schedule.rows.map((row, index) => {
            const principal = Number(row.principal) || 0;
            const interest = Number(row.interest) || 0;
            const customerPaid = Number(row.customerPaid) || 0;
            const otherPaid = Number(row.otherPaid) || 0;
            const otherDue = getOtherChargesTotal(row);
            const configuredPenaltyAmount = Number(contract.dailyPenaltyAmount ?? 1);
            const dailyPenaltyAmount = Number.isFinite(configuredPenaltyAmount) && configuredPenaltyAmount >= 0
                ? configuredPenaltyAmount
                : 1;
            const baseAmount = principal + interest;
            const outstandingBeforePenalty = Math.max(0, baseAmount - Math.max(0, customerPaid - otherPaid));
            const dueDay = getDateDayNumber(row.dueDate);
            const daysFromDue = dueDay === null ? null : dueDay - today;
            const paidLateDetails = getPaidLateDetails(row, dailyPenaltyAmount);
            const lateDays = outstandingBeforePenalty > 0
                ? daysFromDue !== null && daysFromDue < 0 ? Math.abs(daysFromDue) : 0
                : paidLateDetails.lateDays;
            const waivedDays = Number(row.penaltyWaivedDays) || 0;
            const penaltyDays = outstandingBeforePenalty > 0
                ? Math.max(Number(row.penaltyDays) || 0, lateDays - waivedDays)
                : paidLateDetails.penaltyDays;
            const penalty = outstandingBeforePenalty > 0
                ? roundMoney(penaltyDays * dailyPenaltyAmount)
                : paidLateDetails.penalty;
            const totalDue = roundMoney(baseAmount + penalty + otherDue);
            const remainingDue = Math.max(0, totalDue - customerPaid);
            const hasPendingPayment = (row.payments || []).some((payment) => payment.status === 'Pending Paid');
            const dueStatus = hasPendingPayment
                ? 'Pending Paid'
                : remainingDue <= 0.005
                    ? 'Paid'
                    : lateDays > 0
                        ? 'Overdue'
                        : daysFromDue === 0
                            ? 'Due Today'
                            : 'Upcoming';

            return {
                id: `${contract._id}-${row.month || index + 1}`,
                contract,
                row,
                installment: row.month || index + 1,
                dueDay,
                daysFromDue,
                lateDays,
                penaltyDays,
                dailyPenaltyAmount,
                principal,
                interest,
                customerPaid,
                otherDue,
                penalty,
                totalDue,
                remainingDue,
                dueStatus,
            };
        });
    });
};

const getCurrentInstallmentRows = (installmentRows) => {
    const rowsByContract = new Map();
    installmentRows.forEach((item) => {
        const contractId = String(item.contract._id);
        const contractRows = rowsByContract.get(contractId) || [];
        contractRows.push(item);
        rowsByContract.set(contractId, contractRows);
    });

    return Array.from(rowsByContract.values()).map((contractRows) => {
        contractRows.sort((left, right) => left.installment - right.installment);
        const nextDueInstallment = contractRows.find((item) => (
            item.remainingDue > 0.005 || item.dueStatus === 'Pending Paid'
        ));
        return nextDueInstallment
            ? nextDueInstallment
            : contractRows[contractRows.length - 1];
    }).filter(Boolean);
};

const filterRowsByTab = (rows, tabId) => rows.filter((item) => {
    if (tabId === 'all') return true;
    if (tabId === 'overdue') return item.lateDays > 0 && item.remainingDue > 0;
    if (tabId === 'today') return item.daysFromDue === 0 && item.remainingDue > 0;
    if (tabId === 'tomorrow') return item.daysFromDue === 1 && item.remainingDue > 0;
    if (tabId === 'threeDays') return item.daysFromDue === 3 && item.remainingDue > 0;
    if (tabId === 'overdue5') return item.lateDays >= 5 && item.lateDays < 7 && item.remainingDue > 0;
    if (tabId === 'overdue7') return item.lateDays >= 7 && item.remainingDue > 0;
    return false;
});

function InstallmentActionsMenu({ onAction, canPerform, canComment, isOverdue }) {
    const [open, setOpen] = useState(false);
    const [rendered, setRendered] = useState(false);
    const [closing, setClosing] = useState(false);
    const [openUpwards, setOpenUpwards] = useState(false);
    const menuRef = useRef(null);

    useEffect(() => {
        if (open) {
            setRendered(true);
            setClosing(false);
        } else if (rendered) {
            setClosing(true);
            const timer = window.setTimeout(() => {
                setRendered(false);
                setClosing(false);
            }, 160);
            return () => window.clearTimeout(timer);
        }
    }, [open, rendered]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleMenu = () => {
        if (!open && menuRef.current) {
            const rect = menuRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom;
            const spaceAbove = rect.top;
            setOpenUpwards(spaceBelow < 190 && spaceAbove > spaceBelow);
        }
        setOpen((value) => !value);
    };

    const items = [
        ['Repayment Schedule', <MdOutlinePayments className="text-sm text-blue-600" />, 'repayment', 'repayment'],
        ['Penalty for Non-Compliance', <MdOutlineWarningAmber className="text-sm text-amber-600" />, 'penalty', 'penalty'],
        ['Payment Schedule', <HiMiniCalendarDateRange className="text-sm text-green-600" />, 'schedule', 'payment_schedule'],
        ['Comment', <FaCommentDots className="text-sm text-violet-600" />, 'comment', 'comment'],
    ];
    const visibleItems = items.filter(([, , , permission]) => (
        permission === 'comment'
            ? isOverdue && canComment('comment')
            : canPerform(permission)
    ));
    if (!visibleItems.length) return null;

    return (
        <div className="relative inline-block text-left" ref={menuRef}>
            <button
                type="button"
                onClick={toggleMenu}
                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full hover:bg-gray-300"
                aria-label="Installment actions"
                aria-expanded={open}
            >
                <CiMenuKebab className="text-base" />
            </button>
            {rendered && (
                <div
                    className={`absolute right-0 z-50 min-w-56 rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${openUpwards ? 'bottom-full mb-1' : 'top-full mt-1'
                        } ${closing ? 'animate-popup-out' : 'animate-popup'}`}
                    style={{ transformOrigin: openUpwards ? 'bottom right' : 'top right' }}
                >
                    {visibleItems.map(([label, icon, action]) => (
                        <button
                            key={label}
                            type="button"
                            onClick={() => {
                                setOpen(false);
                                onAction(action);
                            }}
                            className="flex w-full cursor-pointer items-center gap-2 border-t border-gray-100 px-3 py-2 text-left text-[11pt] font-medium text-gray-700 first:border-t-0 hover:bg-blue-50 hover:text-blue-700"
                        >
                            {icon}<span>{label}</span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}

export default function Installment() {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedContractId = searchParams.get('contractId');
    const requestedSearch = searchParams.get('search');
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(
        '/installment/installment/installment_list',
        TABS,
        'all',
    );
    const canComment = usePageActionPermissions('/contract/comment/create');
    const [search, setSearch] = useState(() => requestedSearch || '');
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [currentPage, setCurrentPage] = useState(1);
    const [dateRange, setDateRange] = useState(getCurrentMonthDateRange);
    const [selectedAction, setSelectedAction] = useState(null);
    const handledContractIdRef = useRef(null);
    const [isItemsDropdownOpen, setIsItemsDropdownOpen] = useState(false);
    const [isItemsRendered, setIsItemsRendered] = useState(false);
    const [isItemsClosing, setIsItemsClosing] = useState(false);
    const itemsDropdownRef = useRef(null);
    const { contracts, loading, error, refresh } = useContractList('activated');

    const installmentRows = useMemo(() => getInstallmentRows(contracts), [contracts]);
    const currentInstallmentRows = useMemo(() => getCurrentInstallmentRows(installmentRows), [installmentRows]);
    const dateFilteredRows = useMemo(() => {
        const fromDay = getDateRangeDayNumber(dateRange.start);
        const toDay = getDateRangeDayNumber(dateRange.end);
        if (fromDay === null && toDay === null) return currentInstallmentRows;
        return currentInstallmentRows.filter((item) => (
            item.dueDay !== null
            && (fromDay === null || item.dueDay >= fromDay)
            && (toDay === null || item.dueDay <= toDay)
        ));
    }, [currentInstallmentRows, dateRange.end, dateRange.start]);
    const tabCounts = useMemo(() => Object.fromEntries(
        TABS.map((tab) => [tab.id, filterRowsByTab(dateFilteredRows, tab.id).length]),
    ), [dateFilteredRows]);
    const visibleRows = useMemo(() => {
        const normalizedSearch = search.trim().toLowerCase();
        return filterRowsByTab(dateFilteredRows, activeTab).filter((item) => {
            if (!normalizedSearch) return true;
            const { contract } = item;
            const data = contract.data || {};
            return [
                data.nameEn,
                data.nameKh,
                data.customerId,
                data.idNumber,
                data.brand,
                data.subBrand,
                contract.contractNumber,
                formatContractNumber(contract.contractNumber),
                item.installment,
            ].some((value) => String(value || '').toLowerCase().includes(normalizedSearch));
        });
    }, [activeTab, dateFilteredRows, search]);

    useEffect(() => setCurrentPage(1), [activeTab, dateRange.end, dateRange.start, itemsPerPage, search]);

    useEffect(() => {
        if (!requestedContractId) return undefined;
        if (handledContractIdRef.current === requestedContractId) return undefined;
        let isCurrent = true;

        if (requestedSearch) {
            setSearch(requestedSearch);
        }

        const handleContract = (targetContract, allRows) => {
            handledContractIdRef.current = requestedContractId;
            setActiveTab('all');
            const formatted = formatContractNumber(targetContract.contractNumber);
            setSearch(requestedSearch || formatted || '');

            const rows = (allRows && allRows.length) ? allRows : getInstallmentRows([targetContract]);
            const currentRows = getCurrentInstallmentRows(rows);
            const targetItem = currentRows[0] || rows[0];

            if (targetItem) {
                setSelectedAction({
                    item: targetItem,
                    mode: 'repayment',
                    contractInstallments: rows.length ? rows : undefined,
                });
            }

            try {
                const url = new URL(window.location.href);
                url.searchParams.delete('contractId');
                url.searchParams.delete('search');
                window.history.replaceState(null, '', url.pathname + (url.search || ''));
            } catch {
                // ignore
            }
        };

        const existingItem = currentInstallmentRows.find((item) => String(item.contract._id) === String(requestedContractId));
        if (existingItem) {
            handleContract(existingItem.contract);
            return undefined;
        }

        const foundInContracts = contracts.find((c) => String(c._id) === String(requestedContractId));
        if (foundInContracts) {
            const rows = installmentRows.filter((item) => String(item.contract._id) === String(requestedContractId));
            handleContract(foundInContracts, rows);
            return undefined;
        }

        if (loading) return undefined;

        listContracts('all')
            .then((allContracts) => {
                if (!isCurrent) return;
                const matched = allContracts.find((contract) => String(contract._id) === String(requestedContractId));
                if (matched) {
                    handleContract(matched);
                } else if (requestedSearch) {
                    handledContractIdRef.current = requestedContractId;
                    setSearch(requestedSearch);
                }
            })
            .catch(() => {
                if (isCurrent && requestedSearch) {
                    setSearch(requestedSearch);
                }
            });

        return () => {
            isCurrent = false;
        };
    }, [requestedContractId, requestedSearch, loading, currentInstallmentRows, contracts, installmentRows, setActiveTab]);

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

    const pageCount = Math.max(1, Math.ceil(visibleRows.length / itemsPerPage));
    const pageRows = visibleRows.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const firstItem = visibleRows.length ? (currentPage - 1) * itemsPerPage + 1 : 0;
    const lastItem = Math.min(currentPage * itemsPerPage, visibleRows.length);

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <div className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="relative z-20 flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">Installment List</h1>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-3">
                        <DateFilterDropdown
                            initialRange={dateRange}
                            onFilter={setDateRange}
                        />
                        <form
                            className="flex items-center gap-2 rounded-lg border border-transparent bg-gray-100 px-3 py-2 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100"
                            onSubmit={(event) => event.preventDefault()}
                        >
                            <FaSearch className="text-gray-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search customer, contract, brand..."
                                className="w-56 bg-transparent text-sm outline-none placeholder:text-gray-400"
                                aria-label="Search installments"
                            />
                        </form>
                    </div>
                </header>

                <nav aria-label="Installment filters" className="mt-4 flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200">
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
                                {tab.id === 'all' && <FaCalendarAlt className={active ? 'text-blue-950' : 'text-gray-400'} />}
                                <span className="text-[11pt]">{tab.label}</span>

                            </button>
                        );
                    })}
                </nav>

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
                                <th className="px-2 py-2 text-center">Due Date</th>
                                <th className="px-2 py-2 text-center">Paid Date</th>
                                <th className="px-2 py-2 text-center">Due Status</th>
                                <th className="px-2 py-2 text-right">Customer Paid</th>
                                <th className="px-2 py-2 text-right">Total Due</th>
                                <th className="px-2 py-2 text-right">Principal Due</th>
                                <th className="px-2 py-2 text-right">Interest Due</th>
                                <th className="px-2 py-2 text-center">Days Late</th>
                                <th className="px-2 py-2 text-right">Penalty</th>
                                <th className="px-2 py-2 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan={17} className="p-6 text-center text-gray-500">Loading installments…</td></tr>}
                            {!loading && error && <tr><td colSpan={17} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                            {!loading && !error && pageRows.length === 0 && (
                                <tr><td colSpan={17} className="p-6 text-center text-gray-500">No installment records found</td></tr>
                            )}
                            {!loading && !error && pageRows.map((item, index) => {
                                const { contract, row } = item;
                                const data = contract.data || {};
                                const latestPayment = Array.isArray(row.payments)
                                    ? row.payments.filter((payment) => payment.status !== 'Rejected').pop()
                                    : null;
                                const paidDate = row.paidDate || row.customerPaidDate || row.paymentDate || row.paidAt;
                                const paidTime = latestPayment?.time || row.paidTime;
                                return (
                                    <tr key={item.id} className="hover:bg-gray-50">
                                        <td className="px-2 py-2 text-center">{visibleRows.length - ((currentPage - 1) * itemsPerPage + index)}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(contract.disbursement?.date)}</td>
                                        <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                        <td className="px-2 py-2 text-center">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setSearch(formatContractNumber(contract.contractNumber));
                                                    setSelectedAction({ item, mode: 'repayment' });
                                                }}
                                                className="cursor-pointer font-medium text-blue-600 underline hover:text-blue-800"
                                            >
                                                {formatContractNumber(contract.contractNumber)}
                                            </button>
                                        </td>
                                        <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                        <td className="px-2 py-2 text-center">{item.installment} / {contract.paymentSchedule.termMonths || contract.paymentSchedule.rows.length}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(row.dueDate)}</td>
                                        <td className="px-2 py-2 text-center">{formatDateTime(paidDate, paidTime)}</td>
                                        <td className="px-2 py-2 text-center"><InstallmentStatus item={item} /></td>
                                        <td className="px-2 py-2 text-right">{formatMoney(item.customerPaid)}</td>
                                        <td className="px-2 py-2 text-right">{formatMoney(item.totalDue)}</td>
                                        <td className="px-2 py-2 text-right">{formatMoney(item.principal)}</td>
                                        <td className="px-2 py-2 text-right">{formatMoney(item.interest)}</td>
                                        <td className="px-2 py-2 text-center">{item.lateDays}</td>
                                        <td className="px-2 py-2 text-right">{formatMoney(item.penalty)}</td>
                                        <td className="px-2 py-2 text-center">
                                            <InstallmentActionsMenu
                                                canPerform={canPerform}
                                                canComment={canComment}
                                                isOverdue={item.dueStatus === 'Overdue'}
                                                onAction={(action) => {
                                                    if (action === 'schedule') {
                                                        navigate(`/contract/activate/payment_schedule/${encodeURIComponent(contract._id)}?source=installment&month=${item.installment}`);
                                                        return;
                                                    }
                                                    if (action === 'comment') {
                                                        navigate(`/contract/comment/create?contractId=${encodeURIComponent(contract._id)}`);
                                                        return;
                                                    }
                                                    setSelectedAction({ item, mode: action });
                                                }}
                                            />
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </HorizontalTabPanel>

                <footer className="mt-4 flex shrink-0 select-none items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500">
                    <p>
                        Total {TABS.find((tab) => tab.id === activeTab)?.label}:
                        <span className="ml-2 rounded px-2 py-0.5 font-medium">{visibleRows.length}</span>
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
                        <p>{firstItem} - {lastItem} of {visibleRows.length}</p>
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
            {selectedAction && (
                <RepaymentSchedule
                    key={`${selectedAction.item.contract._id}-${selectedAction.mode}-${selectedAction.item.installment}`}
                    contract={selectedAction.item.contract}
                    installments={selectedAction.contractInstallments || installmentRows.filter((item) => String(item.contract._id) === String(selectedAction.item.contract._id))}
                    initialMonth={selectedAction.item.installment}
                    initialMode={selectedAction.mode}
                    onClose={() => setSelectedAction(null)}
                    onSubmitPayment={async (month, details) => {
                        await submitInstallmentPayment(selectedAction.item.contract._id, month, details);
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onSubmitPayoff={async (details) => {
                        await submitInstallmentPayoff(selectedAction.item.contract._id, details);
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onSubmitPenalty={async (month, details) => {
                        await submitInstallmentPenalty(selectedAction.item.contract._id, month, details);
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onSubmitMore={async (month, details) => {
                        await addInstallmentMoreCharge(selectedAction.item.contract._id, month, details);
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onRequestRedeem={async (details) => {
                        await applyContractAction(selectedAction.item.contract._id, {
                            action: 'requestRedeem',
                            redeemedBy: details.redeemedBy,
                        });
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onRequestRenew={async (details) => {
                        await applyContractAction(selectedAction.item.contract._id, {
                            action: 'requestRenew',
                            redeemedBy: details.redeemedBy,
                        });
                        await refresh();
                        setSelectedAction(null);
                    }}
                    onWaivePenalty={async (month, days) => {
                        await waiveInstallmentPenalty(selectedAction.item.contract._id, month, days);
                        await refresh();
                        setSelectedAction(null);
                    }}
                />
            )}
        </div>
    );
}