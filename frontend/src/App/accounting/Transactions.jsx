import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    FaArrowDown,
    FaArrowUp,
    FaCheckCircle,
    FaEdit,
    FaExclamationTriangle,
    FaExchangeAlt,
    FaEye,
    FaFileInvoiceDollar,
    FaPlus,
    FaReceipt,
    FaSearch,
    FaSyncAlt,
    FaTrashAlt,
    FaUsers,
    FaWallet,
} from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import {
    createAccountingTransaction,
    deleteAccountingTransaction,
    listAccountingTransactions,
    updateAccountingTransaction,
} from '../../services/accountingTransactions';
import { listProductSettings } from '../../services/productSettings';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { animateTableRows } from '../../utils/tableRowAnimation';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import DateFilterDropdown from '../components/DateFilterDropdown';
import './Transactions.css';

const ROUTE = Route.accounting.transactions;
const FORM_INPUT_CLASS = 'mt-1 w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2 text-sm font-medium text-slate-800 outline-none transition focus:border-blue-500 focus:bg-white focus:ring-4 focus:ring-blue-100 disabled:bg-slate-100';
const TYPE_OPTIONS = [
    { value: 'income', label: 'ប្រាក់ចូល · Income' },
    { value: 'expense', label: 'ប្រាក់ចេញ · Expense' },
];
const CURRENCY_OPTIONS = [
    { value: 'USD', label: 'USD · ដុល្លារអាមេរិក' },
    { value: 'KHR', label: 'KHR · ប្រាក់រៀល' },
];

function getToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function getCurrentTime() {
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(new Date());
}

function getTimeFromCreatedAt(value) {
    if (!value) return '';
    const date = new Date(value);
    if (!Number.isFinite(date.getTime())) return '';
    return new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Phnom_Penh',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).format(date);
}

function getCurrentMonthRange() {
    const [year, month] = getToday().split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthText = String(month).padStart(2, '0');
    return {
        fromDate: `${year}-${monthText}-01`,
        toDate: `${year}-${monthText}-${String(lastDay).padStart(2, '0')}`,
    };
}

function parseIsoDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
}

function toIsoDate(value) {
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '—';
}

function formatMoney(value, currency = 'USD') {
    const amount = Number(value || 0);
    if (currency === 'KHR') {
        return `៛${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    }
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function createEmptyForm() {
    return {
        date: getToday(),
        time: getCurrentTime(),
        type: 'income',
        currency: 'USD',
        fromAccount: '',
        toAccount: '',
        amount: '',
        account: '',
        description: '',
        reference: '',
    };
}

export default function Transactions() {
    const canPerform = usePageActionPermissions(ROUTE);
    const [dateFilter, setDateFilter] = useState(getCurrentMonthRange);
    const [typeFilter, setTypeFilter] = useState('');
    const [search, setSearch] = useState('');
    const [fromAccountSearch, setFromAccountSearch] = useState('');
    const [selectedFromAccount, setSelectedFromAccount] = useState('');
    const [entries, setEntries] = useState([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState('');
    const [paymentMethods, setPaymentMethods] = useState([]);
    const [paymentMethodsLoading, setPaymentMethodsLoading] = useState(false);
    const [paymentMethodsError, setPaymentMethodsError] = useState('');
    const [reloadVersion, setReloadVersion] = useState(0);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isFormClosing, setIsFormClosing] = useState(false);
    const [editingEntry, setEditingEntry] = useState(null);
    const [form, setForm] = useState(createEmptyForm);
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [receiptToView, setReceiptToView] = useState(null);
    const [receiptToDelete, setReceiptToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const shellRef = useRef(null);
    const tableBodyRef = useRef(null);
    const formCloseTimerRef = useRef(null);

    const handlePointerMove = (event) => {
        const shell = shellRef.current;
        if (!shell) return;
        const rect = shell.getBoundingClientRect();
        shell.style.setProperty('--tx', `${Math.round(event.clientX - rect.left)}px`);
        shell.style.setProperty('--ty', `${Math.round(event.clientY - rect.top)}px`);
    };

    const loadPaymentMethods = useCallback(async () => {
        setPaymentMethodsLoading(true);
        setPaymentMethodsError('');
        try {
            const settings = await listProductSettings('Payment Method 2');
            setPaymentMethods(settings);
        } catch (error) {
            setPaymentMethodsError(error.message || 'Could not load Payment Method settings');
        } finally {
            setPaymentMethodsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadPaymentMethods();
    }, [loadPaymentMethods]);

    useEffect(() => () => {
        if (formCloseTimerRef.current) clearTimeout(formCloseTimerRef.current);
    }, []);

    useEffect(() => {
        let isCurrent = true;
        setLoading(true);
        setListError('');
        listAccountingTransactions({
            ...dateFilter,
            type: typeFilter,
        })
            .then((result) => {
                if (isCurrent) setEntries(result);
            })
            .catch((error) => {
                if (isCurrent) setListError(error.message || 'Could not load Accounting Transactions');
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [dateFilter.fromDate, dateFilter.toDate, typeFilter, reloadVersion]);

    const visibleEntries = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return entries.filter((entry) => {
            const fromAccount = String(entry.fromAccount || entry.customer || '').trim();
            const matchesFromAccount = !selectedFromAccount
                || fromAccount.toLocaleLowerCase() === selectedFromAccount.toLocaleLowerCase();
            const matchesSearch = !query || [
                entry.receiptNumber,
                fromAccount,
                entry.toAccount,
                entry.account,
                entry.description,
                entry.reference,
            ].some((value) => String(value || '').toLocaleLowerCase().includes(query));
            return matchesFromAccount && matchesSearch;
        }).sort((first, second) => {
            const firstProcessingDateTime = `${first.date || ''}T${first.time || getTimeFromCreatedAt(first.createdAt) || '00:00'}`;
            const secondProcessingDateTime = `${second.date || ''}T${second.time || getTimeFromCreatedAt(second.createdAt) || '00:00'}`;
            return secondProcessingDateTime.localeCompare(firstProcessingDateTime)
                || String(second.createdAt || '').localeCompare(String(first.createdAt || ''));
        });
    }, [entries, search, selectedFromAccount]);

    useEffect(() => {
        if (!loading && tableBodyRef.current && visibleEntries.length > 0) {
            animateTableRows(tableBodyRef.current, 'from-right');
        }
    }, [loading, visibleEntries]);

    const fromAccounts = useMemo(() => {
        const byName = new Map();
        entries.forEach((entry) => {
            const name = String(entry.fromAccount || entry.customer || '').trim();
            if (!name) return;

            const key = name.toLocaleLowerCase();
            const current = byName.get(key) || {
                name,
                count: 0,
                latestDate: '',
                latestToAccount: '',
                latestReceipt: '',
            };
            current.count += 1;
            if (String(entry.date || '') >= current.latestDate) {
                current.name = name;
                current.latestDate = String(entry.date || '');
                current.latestToAccount = entry.toAccount || '';
                current.latestReceipt = entry.receiptNumber || '';
            }
            byName.set(key, current);
        });
        return Array.from(byName.values()).sort((first, second) => (
            second.latestDate.localeCompare(first.latestDate) || first.name.localeCompare(second.name)
        ));
    }, [entries]);

    const visibleFromAccounts = useMemo(() => {
        const query = fromAccountSearch.trim().toLocaleLowerCase();
        return fromAccounts.filter(({ name, latestToAccount }) => (
            !query
            || name.toLocaleLowerCase().includes(query)
            || latestToAccount.toLocaleLowerCase().includes(query)
        ));
    }, [fromAccounts, fromAccountSearch]);

    const accountOptions = useMemo(() => {
        const options = paymentMethods
            .filter((setting) => setting.name)
            .map((setting) => ({ value: setting.name, label: setting.name }));
        if (form.account && !options.some((option) => option.value === form.account)) {
            options.unshift({ value: form.account, label: `${form.account} · Existing value` });
        }
        return options;
    }, [form.account, paymentMethods]);

    const totals = useMemo(() => visibleEntries.reduce((result, entry) => {
        const currency = entry.currency === 'KHR' ? 'KHR' : 'USD';
        if (entry.type === 'income') result.income[currency] += Number(entry.amount) || 0;
        if (entry.type === 'expense') result.expense[currency] += Number(entry.amount) || 0;
        return result;
    }, {
        income: { USD: 0, KHR: 0 },
        expense: { USD: 0, KHR: 0 },
    }), [visibleEntries]);

    const openCreateForm = (fromAccount = '') => {
        if (formCloseTimerRef.current) clearTimeout(formCloseTimerRef.current);
        setIsFormClosing(false);
        setEditingEntry(null);
        setForm({ ...createEmptyForm(), fromAccount });
        setFormError('');
        setSuccessMessage('');
        setIsFormOpen(true);
    };

    const openEditForm = (entry) => {
        if (formCloseTimerRef.current) clearTimeout(formCloseTimerRef.current);
        setIsFormClosing(false);
        setEditingEntry(entry);
        setForm({
            date: entry.date || getToday(),
            time: entry.time || getTimeFromCreatedAt(entry.createdAt),
            type: entry.type || 'income',
            currency: entry.currency || 'USD',
            fromAccount: entry.fromAccount || entry.customer || '',
            toAccount: entry.toAccount || '',
            amount: String(entry.amount ?? ''),
            account: entry.account || '',
            description: entry.description || '',
            reference: entry.reference || '',
        });
        setFormError('');
        setSuccessMessage('');
        setIsFormOpen(true);
    };

    const updateForm = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setFormError('');
    };

    const finishFormClose = useCallback(() => {
        if (formCloseTimerRef.current) clearTimeout(formCloseTimerRef.current);
        formCloseTimerRef.current = null;
        setIsFormOpen(false);
        setEditingEntry(null);
        setFormError('');
        setIsFormClosing(false);
    }, []);

    const beginFormClose = useCallback(() => {
        if (formCloseTimerRef.current) clearTimeout(formCloseTimerRef.current);
        setIsFormClosing(true);
        formCloseTimerRef.current = setTimeout(finishFormClose, 180);
    }, [finishFormClose]);

    const closeForm = () => {
        if (saving || isFormClosing) return;
        beginFormClose();
    };

    const handleDateFilter = ({ start, end }) => {
        setDateFilter(start
            ? { fromDate: toIsoDate(start), toDate: toIsoDate(end || start) }
            : { fromDate: '', toDate: '' });
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving || isFormClosing) return;
        const amount = Number(form.amount);
        if (!form.date || !form.time || !form.type || !form.currency
            || !Number.isFinite(amount) || amount <= 0
            || (form.currency === 'KHR' && !Number.isSafeInteger(amount))) {
            setFormError('សូមពិនិត្យកាលបរិច្ឆេទ ពេលវេលា ប្រភេទ រូបិយប័ណ្ណ និងចំនួនទឹកប្រាក់។ ប្រាក់រៀលត្រូវបញ្ចូលជាចំនួនគត់។');
            return;
        }

        setSaving(true);
        setFormError('');
        try {
            const values = { ...form, amount };
            const saved = editingEntry
                ? await updateAccountingTransaction(editingEntry._id, values)
                : await createAccountingTransaction(values);
            beginFormClose();
            setSuccessMessage(`បានរក្សាទុក Receipt ${saved.receiptNumber} ដោយជោគជ័យ។`);
            setReloadVersion((version) => version + 1);
        } catch (error) {
            setFormError(error.message || 'មិនអាចរក្សាទុក Receipt បានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const refreshEntries = useCallback(() => setReloadVersion((version) => version + 1), []);

    const handleDelete = async () => {
        if (!receiptToDelete) return;
        setDeleting(true);
        try {
            await deleteAccountingTransaction(receiptToDelete._id);
            setSuccessMessage(`បានលុប Receipt ${receiptToDelete.receiptNumber} ដោយជោគជ័យ។`);
            setReceiptToDelete(null);
            refreshEntries();
        } catch (error) {
            setListError(error.message || 'មិនអាចលុប Receipt បានទេ។');
            setReceiptToDelete(null);
        } finally {
            setDeleting(false);
        }
    };

    const canCreate = canPerform('create');
    const netUsd = totals.income.USD - totals.expense.USD;
    const netKhr = totals.income.KHR - totals.expense.KHR;

    return (
        <main
            ref={shellRef}
            onMouseMove={handlePointerMove}
            className="tx-shell flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden p-4 sm:p-5 lg:p-6"
        >
            <div className="tx-pointer-glow" aria-hidden="true" />

            <header className="tx-hero-banner tx-enter relative z-10 shrink-0 rounded-2xl px-5 py-4 text-white sm:px-6">
                <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                        <span className="tx-hero-icon-badge" aria-hidden="true">
                            <FaExchangeAlt className="text-lg" />
                        </span>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-[11px] font-bold uppercase tracking-widest text-sky-200">
                                    Accounting
                                </span>
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300/35 bg-emerald-400/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-100">
                                    <span className="tx-status-dot" aria-hidden="true" />
                                    {visibleEntries.length} {visibleEntries.length === 1 ? 'Transaction' : 'Transactions'}
                                </span>
                            </div>
                            <h1 className="mt-0.5 text-xl font-extrabold tracking-tight sm:text-2xl">
                                Transactions
                            </h1>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                        <button
                            type="button"
                            onClick={refreshEntries}
                            disabled={loading}
                            aria-label="Refresh transactions"
                            className="tx-refresh-btn inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-sm transition hover:bg-white/20 active:scale-95 disabled:opacity-50"
                        >
                            <FaSyncAlt className={loading ? 'animate-spin text-sky-300' : 'text-sky-300'} aria-hidden="true" />
                            <span>Refresh</span>
                        </button>
                        {canCreate && (
                            <button
                                type="button"
                                onClick={() => openCreateForm(selectedFromAccount)}
                                className="tx-primary-btn inline-flex shrink-0 items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 px-4 py-2 text-xs font-bold uppercase tracking-wide text-white shadow-lg shadow-emerald-950/30 hover:from-emerald-400 hover:to-teal-400 active:scale-95"
                            >
                                <FaPlus className="tx-icon-pulse" aria-hidden="true" />
                                <span>New Receipt</span>
                            </button>
                        )}
                    </div>
                </div>
            </header>

            {successMessage && (
                <p
                    role="status"
                    className="tx-enter relative z-10 mt-3 flex shrink-0 items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-medium text-emerald-800 shadow-xs"
                >
                    <FaCheckCircle className="tx-icon-pulse shrink-0 text-emerald-600" aria-hidden="true" />
                    <span>{successMessage}</span>
                </p>
            )}

            <section className="relative z-10 mt-4 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto xl:grid-cols-[minmax(0,1fr)_320px] xl:overflow-hidden">
                <article className="tx-panel tx-enter tx-enter-delay-1 flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-2xl xl:min-h-0">
                    <header className="tx-section-header flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5">
                        <div className="flex items-center gap-3">
                            <span className="tx-icon-pill bg-blue-50 text-blue-700">
                                <FaFileInvoiceDollar className="tx-icon-pulse text-base" aria-hidden="true" />
                            </span>
                            <div>
                                <div className="flex items-center gap-2">
                                    <h2 className="font-bold text-slate-800">Transaction History</h2>
                                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                                        {visibleEntries.length}
                                    </span>
                                </div>
                                <p className="mt-0.5 text-xs text-slate-500">ប្រវត្តិប្រាក់ចូល និងប្រាក់ចេញ</p>
                            </div>
                        </div>
                        {selectedFromAccount && (
                            <button
                                type="button"
                                onClick={() => setSelectedFromAccount('')}
                                className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800 transition hover:bg-blue-100"
                            >
                                <span className="max-w-44 truncate">From: {selectedFromAccount}</span>
                                <MdClose className="text-sm" aria-hidden="true" />
                            </button>
                        )}
                    </header>

                    <div className="flex shrink-0 flex-wrap items-center gap-2.5 border-b border-slate-100 bg-slate-50/40 px-4 py-3">
                        <div className="group relative min-w-[200px] flex-1">
                            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 transition group-focus-within:scale-110 group-focus-within:text-blue-600" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="ស្វែងរកឈ្មោះ ឬ Receipt"
                                aria-label="Search transactions"
                                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            />
                        </div>
                        <CustomSelect
                            value={typeFilter}
                            onChange={setTypeFilter}
                            options={[
                                { value: '', label: 'ប្រភេទទាំងអស់ · All types' },
                                ...TYPE_OPTIONS,
                            ]}
                            ariaLabel="Filter transactions by type"
                            placeholder="ប្រភេទទាំងអស់ · All types"
                            className="w-48"
                        />
                        <DateFilterDropdown
                            key={`${dateFilter.fromDate}-${dateFilter.toDate}`}
                            initialRange={{
                                start: parseIsoDate(dateFilter.fromDate),
                                end: parseIsoDate(dateFilter.toDate),
                            }}
                            onFilter={handleDateFilter}
                        />
                    </div>

                    <section aria-label="Transaction totals" className="grid shrink-0 gap-2.5 border-b border-slate-100 bg-slate-50/60 p-3.5 sm:grid-cols-3">
                        <div className="tx-kpi-card flex items-center gap-3 rounded-xl border border-emerald-200/80 bg-gradient-to-br from-emerald-50/85 via-white to-white px-3.5 py-2.5">
                            <span className="tx-icon-pill bg-emerald-100 text-emerald-700">
                                <FaArrowDown className="tx-icon-bounce-down text-sm" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">Income</p>
                                <p className="mt-0.5 truncate text-sm font-extrabold text-emerald-700 tabular-nums">{formatMoney(totals.income.USD)}</p>
                                <p className="truncate text-xs font-semibold text-emerald-600 tabular-nums">{formatMoney(totals.income.KHR, 'KHR')}</p>
                            </div>
                        </div>

                        <div className="tx-kpi-card flex items-center gap-3 rounded-xl border border-rose-200/80 bg-gradient-to-br from-rose-50/85 via-white to-white px-3.5 py-2.5">
                            <span className="tx-icon-pill bg-rose-100 text-rose-700">
                                <FaArrowUp className="tx-icon-bounce-up text-sm" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-rose-700">Expense</p>
                                <p className="mt-0.5 truncate text-sm font-extrabold text-rose-700 tabular-nums">{formatMoney(totals.expense.USD)}</p>
                                <p className="truncate text-xs font-semibold text-rose-600 tabular-nums">{formatMoney(totals.expense.KHR, 'KHR')}</p>
                            </div>
                        </div>

                        <div className="tx-kpi-card flex items-center gap-3 rounded-xl border border-blue-200/80 bg-gradient-to-br from-blue-50/85 via-white to-white px-3.5 py-2.5">
                            <span className="tx-icon-pill bg-blue-100 text-blue-700">
                                <FaWallet className="tx-icon-balance text-sm" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <p className="text-[10px] font-bold uppercase tracking-wider text-blue-800">Net Balance</p>
                                <p className={`mt-0.5 truncate text-sm font-extrabold tabular-nums ${netUsd < 0 ? 'text-rose-700' : 'text-slate-800'}`}>
                                    {formatMoney(netUsd)}
                                </p>
                                <p className={`truncate text-xs font-semibold tabular-nums ${netKhr < 0 ? 'text-rose-600' : 'text-slate-600'}`}>
                                    {formatMoney(netKhr, 'KHR')}
                                </p>
                            </div>
                        </div>
                    </section>

                    {listError ? (
                        <p role="alert" className="m-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">
                            <FaExclamationTriangle className="shrink-0 animate-bounce" aria-hidden="true" />
                            <span>{listError}</span>
                        </p>
                    ) : (
                        <div className="tx-scroll min-h-0 flex-1 overflow-auto">
                            <table className="min-w-full whitespace-nowrap text-left text-xs">
                                <thead className="sticky top-0 z-10 bg-slate-50/95 text-slate-600 shadow-[0_1px_0_0_#e2e8f0] backdrop-blur-xs">
                                    <tr className="uppercase tracking-wide">
                                        <th className="px-3 py-3">Type</th>
                                        <th className="px-3 py-3">Receipt No.</th>
                                        <th className="px-3 py-3 text-right">Amount</th>
                                        <th className="px-3 py-3">From Account</th>
                                        <th className="px-3 py-3">To Account</th>
                                        <th className="px-3 py-3">Reference</th>
                                        <th className="px-3 py-3">Created Date</th>
                                        <th className="px-3 py-3">Payment Method</th>
                                        <th className="px-3 py-3">Status</th>
                                        <th className="px-3 py-3">Processing Date / Time</th>
                                        <th className="px-3 py-3 text-center">Actions</th>
                                    </tr>
                                </thead>
                                <tbody ref={tableBodyRef} className="divide-y divide-slate-100 text-slate-800">
                                    {loading ? (
                                        <tr><td colSpan={11} className="p-8 text-center text-slate-500">កំពុងផ្ទុកប្រតិបត្តិការ...</td></tr>
                                    ) : visibleEntries.length === 0 ? (
                                        <tr><td colSpan={11} className="p-8 text-center text-slate-500">មិនមានប្រតិបត្តិការក្នុងលក្ខខណ្ឌស្វែងរកនេះទេ។</td></tr>
                                    ) : visibleEntries.map((entry) => (
                                        <tr key={entry._id} className="transition-colors hover:bg-blue-50/45">
                                            <td className="px-3 py-2.5">
                                                <span className={`tx-type-badge ${
                                                    entry.type === 'income'
                                                        ? 'border border-emerald-200/80 bg-emerald-50 text-emerald-700'
                                                        : 'border border-rose-200/80 bg-rose-50 text-rose-700'
                                                }`}>
                                                    {entry.type === 'income'
                                                        ? <FaArrowDown className="tx-type-arrow-down text-[10px]" aria-hidden="true" />
                                                        : <FaArrowUp className="tx-type-arrow-up text-[10px]" aria-hidden="true" />}
                                                    {entry.type === 'income' ? 'Income' : 'Expense'}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => setReceiptToView(entry)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200/80 bg-blue-50/70 px-2.5 py-1 font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100/80"
                                                >
                                                    <FaReceipt className="text-[11px] text-blue-600" aria-hidden="true" />
                                                    <span>{entry.receiptNumber}</span>
                                                </button>
                                            </td>
                                            <td className={`px-3 py-2.5 text-right font-bold tabular-nums ${
                                                entry.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                                            }`}>
                                                {entry.type === 'income' ? '+' : '−'}{formatMoney(entry.amount, entry.currency || 'USD')}
                                            </td>
                                            <td className="max-w-40 truncate px-3 py-2.5 font-medium" title={entry.fromAccount || entry.customer}>{entry.fromAccount || entry.customer || '—'}</td>
                                            <td className="max-w-40 truncate px-3 py-2.5" title={entry.toAccount}>{entry.toAccount || '—'}</td>
                                            <td className="max-w-40 truncate px-3 py-2.5" title={entry.reference || ''}>{entry.reference || '—'}</td>
                                            <td className="px-3 py-2.5">{formatDate(String(entry.createdAt || '').slice(0, 10))}</td>
                                            <td className="max-w-36 truncate px-3 py-2.5" title={entry.account}>{entry.account || '—'}</td>
                                            <td className="px-3 py-2.5">
                                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                                    <span className="tx-status-dot" aria-hidden="true" />
                                                    Recorded
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 tabular-nums">{formatDate(entry.date)} {entry.time || getTimeFromCreatedAt(entry.createdAt) || '—'}</td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex justify-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setReceiptToView(entry)}
                                                        className="tx-action-btn text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                                                        aria-label={`View ${entry.receiptNumber}`}
                                                    >
                                                        <FaEye aria-hidden="true" />
                                                    </button>
                                                    {canPerform('edit') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditForm(entry)}
                                                            className="tx-action-btn text-blue-700 hover:bg-blue-50"
                                                            aria-label={`Edit ${entry.receiptNumber}`}
                                                        >
                                                            <FaEdit aria-hidden="true" />
                                                        </button>
                                                    )}
                                                    {canPerform('delete') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setReceiptToDelete(entry)}
                                                            className="tx-action-btn text-rose-700 hover:bg-rose-50"
                                                            aria-label={`Delete ${entry.receiptNumber}`}
                                                        >
                                                            <FaTrashAlt aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </article>

                <aside className="tx-panel tx-enter tx-enter-delay-2 flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-2xl xl:min-h-0">
                    <header className="tx-section-header flex shrink-0 items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                            <span className="tx-icon-pill bg-emerald-50 text-emerald-700">
                                <FaUsers className="tx-icon-pulse text-sm" aria-hidden="true" />
                            </span>
                            <div>
                                <h2 className="font-bold text-slate-800">From Accounts</h2>
                                <p className="mt-0.5 text-[11px] text-slate-500">គណនីប្រភព</p>
                            </div>
                        </div>
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 tabular-nums">
                            {fromAccounts.length}
                        </span>
                    </header>
                    <div className="shrink-0 border-b border-slate-100 bg-slate-50/40 p-3">
                        <div className="group relative">
                            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 transition group-focus-within:scale-110 group-focus-within:text-blue-600" />
                            <input
                                type="search"
                                value={fromAccountSearch}
                                onChange={(event) => setFromAccountSearch(event.target.value)}
                                placeholder="Search by account name"
                                aria-label="Search from accounts"
                                className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-700 outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-100"
                            />
                        </div>
                    </div>
                    <div className="tx-scroll min-h-0 flex-1 overflow-auto">
                        <button
                            type="button"
                            onClick={() => setSelectedFromAccount('')}
                            className={`tx-account-item flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-left ${
                                selectedFromAccount
                                    ? 'text-slate-600 hover:bg-slate-50'
                                    : 'bg-gradient-to-r from-blue-50 to-indigo-50/60 text-blue-900'
                            }`}
                        >
                            <span className="flex items-center gap-2.5 text-xs font-bold">
                                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                                    selectedFromAccount ? 'bg-slate-100 text-slate-500' : 'bg-blue-600 text-white'
                                }`}>
                                    <FaUsers className="text-[11px]" aria-hidden="true" />
                                </span>
                                <span>All From Accounts</span>
                            </span>
                            <span className="rounded-full bg-white/80 px-2 py-0.5 text-[10px] font-bold text-slate-600 shadow-2xs tabular-nums">
                                {fromAccounts.length}
                            </span>
                        </button>
                        {visibleFromAccounts.length === 0 ? (
                            <p className="px-4 py-8 text-center text-xs text-slate-500">
                                {fromAccounts.length ? 'មិនឃើញឈ្មោះដែលស្វែងរកទេ។' : 'មិនទាន់មាន From Account ក្នុងប្រតិបត្តិការនេះទេ។'}
                            </p>
                        ) : visibleFromAccounts.map((fromAccount) => {
                            const isSelected = selectedFromAccount.toLocaleLowerCase() === fromAccount.name.toLocaleLowerCase();
                            return (
                                <button
                                    key={fromAccount.name.toLocaleLowerCase()}
                                    type="button"
                                    onClick={() => setSelectedFromAccount(isSelected ? '' : fromAccount.name)}
                                    className={`tx-account-item flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left hover:bg-slate-50 ${
                                        isSelected ? 'bg-gradient-to-r from-blue-50 to-sky-50/60' : ''
                                    }`}
                                >
                                    <span className={`tx-account-avatar flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold shadow-2xs ${
                                        isSelected
                                            ? 'bg-gradient-to-br from-blue-700 to-indigo-700 text-white'
                                            : 'bg-gradient-to-br from-emerald-100 to-teal-100 text-emerald-800'
                                    }`}>
                                        {fromAccount.name.slice(0, 1).toLocaleUpperCase()}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-xs font-bold text-slate-800">{fromAccount.name}</span>
                                        <span className="mt-1 block truncate text-[10px] text-slate-500">{fromAccount.latestToAccount || 'គ្មាន To Account'}</span>
                                        <span className="mt-1 block truncate text-[10px] text-slate-400">
                                            {fromAccount.latestReceipt} · {formatDate(fromAccount.latestDate)}
                                        </span>
                                    </span>
                                    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                                        isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                    }`}>
                                        {fromAccount.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </aside>
            </section>

            {isFormOpen && (
                <div className={`fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/55 p-4 backdrop-blur-xs motion-reduce:animate-none ${
                    isFormClosing ? 'animate-backdrop-out' : 'animate-backdrop'
                }`}>
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="accounting-receipt-title"
                        className={`flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl motion-reduce:animate-none ${
                            isFormClosing ? 'animate-modal-out' : 'animate-modal'
                        }`}
                    >
                        <header className="flex items-center justify-between border-b border-slate-200 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 px-5 py-4 text-white">
                            <div className="flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-sky-200">
                                    <FaFileInvoiceDollar className="tx-icon-pulse text-lg" aria-hidden="true" />
                                </span>
                                <div>
                                    <h2 id="accounting-receipt-title" className="text-lg font-bold">
                                        {editingEntry ? 'Edit Receipt' : 'Create Receipt'}
                                    </h2>
                                    <p className="mt-0.5 text-xs text-blue-100">បង្កាន់ដៃត្រូវបានរក្សាទុកក្នុង Accounting Transactions</p>
                                </div>
                            </div>
                            <button type="button" onClick={closeForm} disabled={saving || isFormClosing} aria-label="Close form" className="rounded-xl p-2 text-blue-100 transition hover:bg-white/15 hover:text-white">
                                <MdClose className="text-xl" />
                            </button>
                        </header>
                        <form onSubmit={handleSubmit} className={`tx-scroll min-h-0 overflow-y-auto p-5 ${isFormClosing ? 'pointer-events-none' : ''}`}>
                            {formError && (
                                <p role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-medium text-rose-800">
                                    <FaExclamationTriangle className="shrink-0 animate-bounce text-rose-600" aria-hidden="true" />
                                    <span>{formError}</span>
                                </p>
                            )}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Date <span className="text-rose-600">*</span>
                                    <CustomDatePicker
                                        value={form.date}
                                        onChange={(value) => updateForm('date', value)}
                                        valueFormat="iso"
                                        placeholder="DD-MM-YYYY"
                                        ariaLabel="Receipt date"
                                        disabled={saving}
                                        className="mt-1 font-normal normal-case tracking-normal"
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Time <span className="text-rose-600">*</span>
                                    <input
                                        type="time"
                                        required
                                        value={form.time}
                                        onChange={(event) => updateForm('time', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Receipt Number
                                    <input
                                        value={editingEntry?.receiptNumber || 'Auto-generated when saved'}
                                        readOnly
                                        className={`${FORM_INPUT_CLASS} bg-slate-100 text-slate-500`}
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Transaction Type <span className="text-rose-600">*</span>
                                    <CustomSelect
                                        value={form.type}
                                        onChange={(value) => updateForm('type', value)}
                                        options={TYPE_OPTIONS}
                                        ariaLabel="Transaction type"
                                        disabled={saving}
                                        className="mt-1 font-normal normal-case tracking-normal"
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Currency <span className="text-rose-600">*</span>
                                    <CustomSelect
                                        value={form.currency}
                                        onChange={(value) => updateForm('currency', value)}
                                        options={CURRENCY_OPTIONS}
                                        ariaLabel="Transaction currency"
                                        disabled={saving}
                                        className="mt-1 font-normal normal-case tracking-normal"
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Amount <span className="text-rose-600">*</span>
                                    <input
                                        type="number"
                                        min={form.currency === 'KHR' ? '1' : '0.01'}
                                        step={form.currency === 'KHR' ? '1' : '0.01'}
                                        required
                                        value={form.amount}
                                        onChange={(event) => updateForm('amount', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                    {form.currency === 'KHR' && (
                                        <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-slate-500">បញ្ចូលជាចំនួនរៀលគត់</span>
                                    )}
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    From Account
                                    <input
                                        maxLength={160}
                                        value={form.fromAccount}
                                        onChange={(event) => updateForm('fromAccount', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    To Account
                                    <input
                                        maxLength={160}
                                        value={form.toAccount}
                                        onChange={(event) => updateForm('toAccount', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600">
                                    Account / Payment Method
                                    <CustomSelect
                                        value={form.account}
                                        onChange={(value) => updateForm('account', value)}
                                        options={accountOptions}
                                        ariaLabel="Account or payment method"
                                        placeholder={paymentMethodsLoading ? 'កំពុងផ្ទុក...' : 'ជ្រើសរើស Account / Payment Method'}
                                        disabled={saving || paymentMethodsLoading}
                                        className="mt-1 font-normal normal-case tracking-normal"
                                    />
                                    {paymentMethodsError && (
                                        <span role="alert" className="mt-1 flex items-center justify-between gap-2 text-[11px] font-normal normal-case tracking-normal text-rose-700">
                                            <span>{paymentMethodsError}</span>
                                            <button type="button" onClick={loadPaymentMethods} className="shrink-0 font-semibold underline">
                                                Retry
                                            </button>
                                        </span>
                                    )}
                                    {!paymentMethodsLoading && !paymentMethodsError && paymentMethods.length === 0 && (
                                        <span className="mt-1 block text-[11px] font-normal normal-case tracking-normal text-amber-700">
                                            មិនទាន់មាន Payment Method ក្នុង Settings ទេ។
                                        </span>
                                    )}
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600 sm:col-span-2">
                                    Description
                                    <input
                                        maxLength={500}
                                        value={form.description}
                                        onChange={(event) => updateForm('description', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-bold uppercase tracking-wide text-slate-600 sm:col-span-2">
                                    Reference
                                    <input
                                        maxLength={160}
                                        value={form.reference}
                                        onChange={(event) => updateForm('reference', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                            </div>
                            <footer className="mt-6 flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                                <button type="button" onClick={closeForm} disabled={saving || isFormClosing} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving || isFormClosing} className="tx-primary-btn rounded-xl bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 px-5 py-2 text-sm font-bold text-white shadow-md shadow-blue-950/20 disabled:opacity-50">
                                    {saving ? 'Saving…' : editingEntry ? 'Save Changes' : 'Create Receipt'}
                                </button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {receiptToView && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/55 p-4 backdrop-blur-xs animate-backdrop motion-reduce:animate-none">
                    <section role="dialog" aria-modal="true" aria-labelledby="receipt-preview-title" className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl animate-modal motion-reduce:animate-none">
                        <header className="flex items-center justify-between gap-4 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-900 px-6 py-4 text-white">
                            <div className="flex items-center gap-3">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/25 bg-white/10 text-sky-200">
                                    <FaReceipt className="tx-icon-pulse text-lg" aria-hidden="true" />
                                </span>
                                <div>
                                    <p className="text-[11px] font-bold uppercase tracking-widest text-sky-200">888 MDM · Accounting</p>
                                    <h2 id="receipt-preview-title" className="text-lg font-bold">Receipt Voucher</h2>
                                </div>
                            </div>
                            <button type="button" onClick={() => setReceiptToView(null)} aria-label="Close receipt preview" className="rounded-xl p-2 text-blue-100 transition hover:bg-white/15 hover:text-white">
                                <MdClose className="text-xl" />
                            </button>
                        </header>
                        <div className="space-y-3.5 p-6 text-sm">
                            <div className="flex items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                                <div>
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Amount</span>
                                    <p className={`mt-0.5 text-xl font-extrabold tabular-nums ${receiptToView.type === 'income' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                        {receiptToView.type === 'income' ? '+' : '−'}{formatMoney(receiptToView.amount, receiptToView.currency || 'USD')}
                                    </p>
                                </div>
                                <span className={`tx-type-badge ${
                                    receiptToView.type === 'income'
                                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-700'
                                        : 'border border-rose-200 bg-rose-50 text-rose-700'
                                }`}>
                                    {receiptToView.type === 'income'
                                        ? <FaArrowDown className="tx-icon-bounce-down text-[10px]" aria-hidden="true" />
                                        : <FaArrowUp className="tx-icon-bounce-up text-[10px]" aria-hidden="true" />}
                                    {receiptToView.type === 'income' ? 'Income · ប្រាក់ចូល' : 'Expense · ប្រាក់ចេញ'}
                                </span>
                            </div>
                            <div className="flex justify-between gap-4"><span className="text-slate-500">Receipt No.</span><strong className="font-bold text-slate-900">{receiptToView.receiptNumber}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-slate-500">Date / Time</span><strong className="tabular-nums">{formatDate(receiptToView.date)} {receiptToView.time || getTimeFromCreatedAt(receiptToView.createdAt) || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-slate-500">From Account</span><strong>{receiptToView.fromAccount || receiptToView.customer || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-slate-500">To Account</span><strong>{receiptToView.toAccount || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-slate-500">Payment Method</span><strong>{receiptToView.account || '—'}</strong></div>
                            <div className="border-y border-dashed border-slate-300 py-3.5">
                                <div className="flex justify-between gap-4"><span className="text-slate-500">Description</span><strong className="max-w-[65%] text-right">{receiptToView.description || '—'}</strong></div>
                                {receiptToView.reference && <div className="mt-2.5 flex justify-between gap-4"><span className="text-slate-500">Reference</span><strong>{receiptToView.reference}</strong></div>}
                            </div>
                            <p className="text-xs text-slate-500">Created by <span className="font-semibold text-slate-700">{receiptToView.submittedBy || '—'}</span></p>
                        </div>
                    </section>
                </div>
            )}

            {receiptToDelete && (
                <div className="fixed inset-0 z-[130] flex items-center justify-center bg-gray-950/55 p-4 backdrop-blur-xs animate-backdrop motion-reduce:animate-none">
                    <section role="dialog" aria-modal="true" aria-labelledby="delete-receipt-title" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl animate-modal motion-reduce:animate-none">
                        <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700">
                                <FaExclamationTriangle className="tx-icon-pulse text-base" aria-hidden="true" />
                            </span>
                            <div>
                                <h2 id="delete-receipt-title" className="text-lg font-bold text-slate-900">Delete Receipt?</h2>
                                <p className="mt-1.5 text-sm text-slate-600">លុប {receiptToDelete.receiptNumber} ចេញពី Transactions មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។</p>
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setReceiptToDelete(null)} disabled={deleting} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                            <button type="button" onClick={handleDelete} disabled={deleting} className="rounded-xl bg-rose-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-800 disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
