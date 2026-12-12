import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaArrowDown, FaArrowUp, FaEdit, FaEye, FaPlus, FaSearch, FaTrashAlt } from 'react-icons/fa';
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

const ROUTE = Route.accounting.transactions;
const FORM_INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100';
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
    const tableBodyRef = useRef(null);
    const formCloseTimerRef = useRef(null);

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

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-5 md:p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Accounting</p>
                    <h1 className="mt-1 text-2xl font-bold leading-tight text-gray-800">Transactions</h1>
                </div>
            </header>

            {successMessage && (
                <p role="status" className="mt-3 shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    {successMessage}
                </p>
            )}

            <section className="mt-4 grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto xl:grid-cols-[minmax(0,1fr)_310px] xl:overflow-hidden">
                <article className="flex min-h-[420px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm xl:min-h-0">
                    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
                        <div>
                            <h2 className="font-semibold text-slate-800">Transaction History</h2>
                            <p className="mt-1 text-xs text-slate-500">ប្រវត្តិប្រាក់ចូល និងប្រាក់ចេញ</p>
                        </div>
                        {canCreate && (
                            <button
                                type="button"
                                onClick={() => openCreateForm(selectedFromAccount)}
                                className="inline-flex shrink-0 items-center gap-2 rounded-md bg-blue-800 px-4 py-2 text-xs font-bold uppercase text-white shadow-sm transition hover:bg-blue-900"
                            >
                                <FaPlus aria-hidden="true" />
                                New Receipt
                            </button>
                        )}
                    </header>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3">
                        <div className="relative min-w-[190px] flex-1">
                            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="ស្វែងរកឈ្មោះ ឬ Receipt"
                                aria-label="Search transactions"
                                className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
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

                    <section aria-label="Transaction totals" className="grid shrink-0 grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 bg-slate-50/70">
                        <div className="px-4 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Income</p>
                            <p className="mt-0.5 text-sm font-bold text-emerald-700">{formatMoney(totals.income.USD)}</p>
                            <p className="text-xs font-semibold text-emerald-700">{formatMoney(totals.income.KHR, 'KHR')}</p>
                        </div>
                        <div className="px-4 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Expense</p>
                            <p className="mt-0.5 text-sm font-bold text-rose-700">{formatMoney(totals.expense.USD)}</p>
                            <p className="text-xs font-semibold text-rose-700">{formatMoney(totals.expense.KHR, 'KHR')}</p>
                        </div>
                        <div className="px-4 py-2">
                            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Net Balance</p>
                            <p className="mt-0.5 text-sm font-bold text-slate-800">{formatMoney(totals.income.USD - totals.expense.USD)}</p>
                            <p className="text-xs font-semibold text-slate-700">{formatMoney(totals.income.KHR - totals.expense.KHR, 'KHR')}</p>
                        </div>
                    </section>

                    {listError ? (
                        <p role="alert" className="p-5 text-sm text-red-600">{listError}</p>
                    ) : (
                        <div className="min-h-0 flex-1 overflow-auto">
                            <table className="min-w-full whitespace-nowrap text-left text-xs">
                                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[0_1px_0_0_#e2e8f0]">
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
                                        <tr key={entry._id} className="transition-colors hover:bg-blue-50/40">
                                            <td className="px-3 py-3">
                                                <span className={`inline-flex items-center gap-1.5 font-medium ${
                                                    entry.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                                                }`}>
                                                    {entry.type === 'income'
                                                        ? <FaArrowDown aria-hidden="true" />
                                                        : <FaArrowUp aria-hidden="true" />}
                                                    {entry.type === 'income' ? 'Income' : 'Expense'}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3">
                                                <button
                                                    type="button"
                                                    onClick={() => setReceiptToView(entry)}
                                                    className="font-semibold text-blue-700 hover:underline"
                                                >
                                                    {entry.receiptNumber}
                                                </button>
                                            </td>
                                            <td className={`px-3 py-3 text-right font-semibold ${
                                                entry.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                                            }`}>
                                                {entry.type === 'income' ? '+' : '−'}{formatMoney(entry.amount, entry.currency || 'USD')}
                                            </td>
                                            <td className="max-w-40 truncate px-3 py-3 font-medium" title={entry.fromAccount || entry.customer}>{entry.fromAccount || entry.customer || '—'}</td>
                                            <td className="max-w-40 truncate px-3 py-3" title={entry.toAccount}>{entry.toAccount || '—'}</td>
                                            <td className="max-w-40 truncate px-3 py-3" title={entry.reference || ''}>{entry.reference || '—'}</td>
                                            <td className="px-3 py-3">{formatDate(String(entry.createdAt || '').slice(0, 10))}</td>
                                            <td className="max-w-36 truncate px-3 py-3" title={entry.account}>{entry.account || '—'}</td>
                                            <td className="px-3 py-3">
                                                <span className="rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Recorded</span>
                                            </td>
                                            <td className="px-3 py-3">
                                                <span className="block">{formatDate(entry.date)}</span>
                                                <span className="mt-1 block text-[10px] text-slate-500">{entry.time || getTimeFromCreatedAt(entry.createdAt) || '—'}</span>
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="flex justify-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setReceiptToView(entry)}
                                                        className="rounded p-2 text-slate-600 hover:bg-slate-100"
                                                        aria-label={`View ${entry.receiptNumber}`}
                                                    >
                                                        <FaEye aria-hidden="true" />
                                                    </button>
                                                    {canPerform('edit') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openEditForm(entry)}
                                                            className="rounded p-2 text-blue-700 hover:bg-blue-50"
                                                            aria-label={`Edit ${entry.receiptNumber}`}
                                                        >
                                                            <FaEdit aria-hidden="true" />
                                                        </button>
                                                    )}
                                                    {canPerform('delete') && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setReceiptToDelete(entry)}
                                                            className="rounded p-2 text-rose-700 hover:bg-rose-50"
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

                <aside className="flex min-h-[260px] min-w-0 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm xl:min-h-0">
                    <header className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-4 py-4">
                        <div>
                            <h2 className="font-semibold text-slate-800">From Accounts</h2>
                            <p className="mt-1 text-[11px] text-slate-500">គណនីប្រភព</p>
                        </div>
                    </header>
                    <div className="shrink-0 border-b border-slate-100 p-3">
                        <div className="relative">
                            <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="search"
                                value={fromAccountSearch}
                                onChange={(event) => setFromAccountSearch(event.target.value)}
                                placeholder="Search by account name"
                                aria-label="Search from accounts"
                                className="w-full rounded-md border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                            />
                        </div>
                    </div>
                    <div className="min-h-0 flex-1 overflow-auto">
                        <button
                            type="button"
                            onClick={() => setSelectedFromAccount('')}
                            className={`flex w-full items-center justify-between border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${
                                selectedFromAccount ? 'text-slate-600' : 'bg-blue-50/70 text-blue-900'
                            }`}
                        >
                            <span className="text-xs font-semibold">All From Accounts</span>
                            <span className="text-[10px] text-slate-500">{fromAccounts.length}</span>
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
                                    className={`flex w-full items-start gap-3 border-b border-slate-100 px-4 py-3 text-left transition hover:bg-slate-50 ${
                                        isSelected ? 'bg-blue-50/70' : ''
                                    }`}
                                >
                                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-700">
                                        {fromAccount.name.slice(0, 1).toLocaleUpperCase()}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-xs font-semibold text-slate-800">{fromAccount.name}</span>
                                        <span className="mt-1 block truncate text-[10px] text-slate-500">{fromAccount.latestToAccount || 'គ្មាន To Account'}</span>
                                        <span className="mt-1 block truncate text-[10px] text-slate-400">
                                            {fromAccount.latestReceipt} · {formatDate(fromAccount.latestDate)}
                                        </span>
                                    </span>
                                    <span className="shrink-0 rounded-full bg-slate-100 px-2 py-1 text-[10px] font-semibold text-slate-600">
                                        {fromAccount.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </aside>
            </section>

            {isFormOpen && (
                <div className={`fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/50 p-4 motion-reduce:animate-none ${
                    isFormClosing ? 'animate-backdrop-out' : 'animate-backdrop'
                }`}>
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="accounting-receipt-title"
                        className={`flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl motion-reduce:animate-none ${
                            isFormClosing ? 'animate-modal-out' : 'animate-modal'
                        }`}
                    >
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="accounting-receipt-title" className="text-lg font-bold text-gray-900">
                                    {editingEntry ? 'Edit Receipt' : 'Create Receipt'}
                                </h2>
                                <p className="mt-1 text-xs text-gray-500">បង្កាន់ដៃត្រូវបានរក្សាទុកក្នុង Accounting Transactions</p>
                            </div>
                            <button type="button" onClick={closeForm} disabled={saving || isFormClosing} aria-label="Close form" className="rounded-md p-2 text-gray-500 hover:bg-gray-100">
                                <MdClose className="text-xl" />
                            </button>
                        </header>
                        <form onSubmit={handleSubmit} className={`min-h-0 overflow-y-auto p-5 ${isFormClosing ? 'pointer-events-none' : ''}`}>
                            {formError && <p role="alert" className="mb-4 rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="text-xs font-semibold text-gray-700">
                                    Date <span className="text-rose-600">*</span>
                                    <CustomDatePicker
                                        value={form.date}
                                        onChange={(value) => updateForm('date', value)}
                                        valueFormat="iso"
                                        placeholder="DD-MM-YYYY"
                                        ariaLabel="Receipt date"
                                        disabled={saving}
                                        className="mt-1"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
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
                                <label className="text-xs font-semibold text-gray-700">
                                    Receipt Number
                                    <input
                                        value={editingEntry?.receiptNumber || 'Auto-generated when saved'}
                                        readOnly
                                        className={`${FORM_INPUT_CLASS} bg-gray-50 text-gray-500`}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Transaction Type <span className="text-rose-600">*</span>
                                    <CustomSelect
                                        value={form.type}
                                        onChange={(value) => updateForm('type', value)}
                                        options={TYPE_OPTIONS}
                                        ariaLabel="Transaction type"
                                        disabled={saving}
                                        className="mt-1"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Currency <span className="text-rose-600">*</span>
                                    <CustomSelect
                                        value={form.currency}
                                        onChange={(value) => updateForm('currency', value)}
                                        options={CURRENCY_OPTIONS}
                                        ariaLabel="Transaction currency"
                                        disabled={saving}
                                        className="mt-1"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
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
                                        <span className="mt-1 block text-[11px] font-normal text-gray-500">បញ្ចូលជាចំនួនរៀលគត់</span>
                                    )}
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    From Account
                                    <input
                                        maxLength={160}
                                        value={form.fromAccount}
                                        onChange={(event) => updateForm('fromAccount', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    To Account
                                    <input
                                        maxLength={160}
                                        value={form.toAccount}
                                        onChange={(event) => updateForm('toAccount', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Account / Payment Method
                                    <CustomSelect
                                        value={form.account}
                                        onChange={(value) => updateForm('account', value)}
                                        options={accountOptions}
                                        ariaLabel="Account or payment method"
                                        placeholder={paymentMethodsLoading ? 'កំពុងផ្ទុក...' : 'ជ្រើសរើស Account / Payment Method'}
                                        disabled={saving || paymentMethodsLoading}
                                        className="mt-1"
                                    />
                                    {paymentMethodsError && (
                                        <span role="alert" className="mt-1 flex items-center justify-between gap-2 text-[11px] font-normal text-rose-700">
                                            <span>{paymentMethodsError}</span>
                                            <button type="button" onClick={loadPaymentMethods} className="shrink-0 font-semibold underline">
                                                Retry
                                            </button>
                                        </span>
                                    )}
                                    {!paymentMethodsLoading && !paymentMethodsError && paymentMethods.length === 0 && (
                                        <span className="mt-1 block text-[11px] font-normal text-amber-700">
                                            មិនទាន់មាន Payment Method ក្នុង Settings ទេ។
                                        </span>
                                    )}
                                </label>
                                <label className="text-xs font-semibold text-gray-700 sm:col-span-2">
                                    Description
                                    <input
                                        maxLength={500}
                                        value={form.description}
                                        onChange={(event) => updateForm('description', event.target.value)}
                                        disabled={saving}
                                        className={FORM_INPUT_CLASS}
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700 sm:col-span-2">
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
                            <footer className="mt-6 flex justify-end gap-2 border-t border-gray-100 pt-4">
                                <button type="button" onClick={closeForm} disabled={saving || isFormClosing} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                                    Cancel
                                </button>
                                <button type="submit" disabled={saving || isFormClosing} className="rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                                    {saving ? 'Saving…' : editingEntry ? 'Save Changes' : 'Create Receipt'}
                                </button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {receiptToView && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/50 p-4 animate-backdrop motion-reduce:animate-none">
                    <section role="dialog" aria-modal="true" aria-labelledby="receipt-preview-title" className="w-full max-w-xl rounded-xl bg-white p-6 shadow-2xl animate-modal motion-reduce:animate-none">
                        <header className="flex items-start justify-between gap-4 border-b border-gray-200 pb-4">
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-widest text-blue-700">888 MDM · Accounting</p>
                                <h2 id="receipt-preview-title" className="mt-1 text-xl font-bold text-gray-900">Receipt</h2>
                            </div>
                            <button type="button" onClick={() => setReceiptToView(null)} aria-label="Close receipt preview" className="rounded-md p-2 text-gray-500 hover:bg-gray-100">
                                <MdClose className="text-xl" />
                            </button>
                        </header>
                        <div className="space-y-4 py-5 text-sm">
                            <div className="flex justify-between gap-4"><span className="text-gray-500">Receipt No.</span><strong>{receiptToView.receiptNumber}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-gray-500">Date / Time</span><strong>{formatDate(receiptToView.date)} {receiptToView.time || getTimeFromCreatedAt(receiptToView.createdAt) || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-gray-500">Type</span><strong>{receiptToView.type === 'income' ? 'Income · ប្រាក់ចូល' : 'Expense · ប្រាក់ចេញ'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-gray-500">From Account</span><strong>{receiptToView.fromAccount || receiptToView.customer || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-gray-500">To Account</span><strong>{receiptToView.toAccount || '—'}</strong></div>
                            <div className="flex justify-between gap-4"><span className="text-gray-500">Payment Method</span><strong>{receiptToView.account || '—'}</strong></div>
                            <div className="border-y border-dashed border-gray-300 py-4">
                                <div className="flex justify-between gap-4"><span className="text-gray-500">Description</span><strong className="max-w-[65%] text-right">{receiptToView.description}</strong></div>
                                {receiptToView.reference && <div className="mt-3 flex justify-between gap-4"><span className="text-gray-500">Reference</span><strong>{receiptToView.reference}</strong></div>}
                            </div>
                            <div className="flex justify-between gap-4 text-base"><span className="font-semibold text-gray-700">Amount</span><strong className={receiptToView.type === 'income' ? 'text-emerald-700' : 'text-rose-700'}>{formatMoney(receiptToView.amount, receiptToView.currency || 'USD')}</strong></div>
                            <p className="text-xs text-gray-500">Created by {receiptToView.submittedBy || '—'}</p>
                        </div>
                    </section>
                </div>
            )}

            {receiptToDelete && (
                <div className="fixed inset-0 z-[130] flex items-center justify-center bg-gray-950/50 p-4 animate-backdrop motion-reduce:animate-none">
                    <section role="dialog" aria-modal="true" aria-labelledby="delete-receipt-title" className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl animate-modal motion-reduce:animate-none">
                        <h2 id="delete-receipt-title" className="text-lg font-bold text-gray-900">Delete Receipt?</h2>
                        <p className="mt-2 text-sm text-gray-600">លុប {receiptToDelete.receiptNumber} ចេញពី Transactions មែនទេ? សកម្មភាពនេះមិនអាចត្រឡប់វិញបានទេ។</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setReceiptToDelete(null)} disabled={deleting} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700">Cancel</button>
                            <button type="button" onClick={handleDelete} disabled={deleting} className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{deleting ? 'Deleting…' : 'Delete'}</button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
