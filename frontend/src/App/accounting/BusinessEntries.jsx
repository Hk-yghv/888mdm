import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaEdit, FaPlus, FaSearch, FaTrashAlt } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import {
    createAccountingBusinessEntry,
    deleteAccountingBusinessEntry,
    listAccountingBusinessEntries,
    listAccountingItems,
    updateAccountingBusinessEntry,
} from '../../services/accountingBusiness';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { animateTableRows } from '../../utils/tableRowAnimation';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import {
    INCOME_BREAKDOWN_FIELDS,
    computeIncomeBreakdownTotal,
    computeIncomeOtherTotal,
    createEmptyIncomeBreakdown,
    getEntryOtherRows,
    hydrateIncomeBreakdown,
    summarizeBusinessEntries,
    validateIncomeForm,
} from './businessIncomeUtils';

const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100';
const CURRENCY_OPTIONS = [
    { value: 'USD', label: 'USD · ដុល្លារអាមេរិក' },
    { value: 'KHR', label: 'KHR · ប្រាក់រៀល' },
];

function todayIso() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function emptyForm(type) {
    const today = todayIso();
    return {
        itemId: '',
        fromDate: today,
        toDate: today,
        currency: 'USD',
        amount: '',
        ...(type === 'income' ? createEmptyIncomeBreakdown() : {}),
    };
}

function itemName(item) {
    if (!item || typeof item !== 'object') return '—';
    return [item.nameEn, item.nameKh].filter(Boolean).join(' · ') || '—';
}

function formatDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '—';
}

function formatAmount(value, currency) {
    const amount = Number(value || 0);
    return currency === 'KHR'
        ? `៛${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`
        : `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatBreakdownCell(value, currency) {
    const numeric = Number(value || 0);
    return numeric > 0 ? formatAmount(numeric, currency) : '—';
}

function renderTotalCell(currencyTotals, activeCurrencies) {
    return (
        <div className="flex flex-col items-end leading-tight tabular-nums">
            {activeCurrencies.map((currency) => (
                <span key={currency}>{formatAmount(currencyTotals?.[currency] || 0, currency)}</span>
            ))}
        </div>
    );
}

export default function BusinessEntries({ type }) {
    const isIncome = type === 'income';
    const route = isIncome ? Route.accounting.businessIncome : Route.accounting.businessExpense;
    const title = isIncome ? 'Business Income' : 'Business Expense';
    const canPerform = usePageActionPermissions(route);
    const [entries, setEntries] = useState([]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [itemsLoading, setItemsLoading] = useState(true);
    const [listError, setListError] = useState('');
    const [itemsError, setItemsError] = useState('');
    const [search, setSearch] = useState('');
    const [reloadVersion, setReloadVersion] = useState(0);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const [editingEntry, setEditingEntry] = useState(null);
    const [form, setForm] = useState(() => emptyForm(type));
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const closeTimerRef = useRef(null);
    const tableBodyRef = useRef(null);

    useEffect(() => {
        let current = true;
        setLoading(true);
        setItemsLoading(true);
        setListError('');
        setItemsError('');
        Promise.allSettled([listAccountingBusinessEntries(type), listAccountingItems()])
            .then(([entryResult, itemResult]) => {
                if (!current) return;
                if (entryResult.status === 'fulfilled') setEntries(entryResult.value);
                else setListError(entryResult.reason?.message || `Could not load ${title} records`);
                if (itemResult.status === 'fulfilled') setItems(itemResult.value);
                else setItemsError(itemResult.reason?.message || 'Could not load Accounting Items');
            })
            .finally(() => {
                if (current) {
                    setLoading(false);
                    setItemsLoading(false);
                }
            });
        return () => { current = false; };
    }, [type, title, reloadVersion]);

    useEffect(() => () => {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    }, []);

    const itemOptions = useMemo(() => items.map((item) => ({
        value: item._id,
        label: itemName(item),
    })), [items]);

    const visibleEntries = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return entries.filter((entry) => [
            itemName(entry.itemId),
            entry.createdBy,
            entry.fromDate,
            entry.toDate,
            entry.currency,
            ...(Array.isArray(entry.otherItems) ? entry.otherItems.map((other) => other?.name) : []),
        ].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [entries, search]);

    const autoIncomeTotal = useMemo(
        () => (isIncome ? computeIncomeBreakdownTotal(form) : 0),
        [isIncome, form],
    );

    const otherSubtotal = useMemo(
        () => (isIncome ? computeIncomeOtherTotal(form.otherItems, form.currency) : 0),
        [isIncome, form.otherItems, form.currency],
    );

    const tableSummary = useMemo(
        () => summarizeBusinessEntries(visibleEntries),
        [visibleEntries],
    );

    useEffect(() => {
        if (!loading && tableBodyRef.current && visibleEntries.length) {
            animateTableRows(tableBodyRef.current, 'from-right');
        }
    }, [loading, visibleEntries]);

    const refresh = useCallback(() => setReloadVersion((version) => version + 1), []);

    const finishFormClose = useCallback(() => {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
        setIsFormOpen(false);
        setEditingEntry(null);
        setIsClosing(false);
        setFormError('');
    }, []);

    const beginFormClose = useCallback(() => {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        setIsClosing(true);
        closeTimerRef.current = setTimeout(finishFormClose, 180);
    }, [finishFormClose]);

    const openForm = (entry = null) => {
        if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
        setIsClosing(false);
        setEditingEntry(entry);
        setForm(entry ? {
            itemId: typeof entry.itemId === 'object' ? entry.itemId?._id || '' : entry.itemId || '',
            fromDate: entry.fromDate || todayIso(),
            toDate: entry.toDate || todayIso(),
            currency: entry.currency || 'USD',
            amount: String(entry.amount ?? ''),
            ...(isIncome ? hydrateIncomeBreakdown(entry) : {}),
        } : emptyForm(type));
        setFormError('');
        setSuccessMessage('');
        setIsFormOpen(true);
    };

    const addOtherItemRow = () => {
        setForm((current) => ({
            ...current,
            otherItems: [...(current.otherItems || []), { name: '', amount: '' }],
        }));
    };

    const updateOtherItemRow = (index, field, value) => {
        setForm((current) => ({
            ...current,
            otherItems: (current.otherItems || []).map((row, rowIndex) => (
                rowIndex === index ? { ...row, [field]: value } : row
            )),
        }));
    };

    const removeOtherItemRow = (index) => {
        setForm((current) => ({
            ...current,
            otherItems: (current.otherItems || []).filter((_, rowIndex) => rowIndex !== index),
        }));
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving || isClosing) return;

        if (!form.itemId || !form.fromDate || !form.toDate || form.fromDate > form.toDate) {
            setFormError('សូមពិនិត្យ Item, From Date និង To Date។ From Date មិនអាចលើស To Date បានទេ។');
            return;
        }

        let values;
        if (isIncome) {
            const validation = validateIncomeForm(form);
            if (validation.error) {
                setFormError(validation.error);
                return;
            }
            values = {
                itemId: form.itemId,
                fromDate: form.fromDate,
                toDate: form.toDate,
                currency: form.currency,
                ...validation.values,
            };
        } else {
            const amount = Number(form.amount);
            if (!Number.isFinite(amount) || amount <= 0
                || (form.currency === 'KHR' && !Number.isSafeInteger(amount))) {
                setFormError('សូមពិនិត្យ Item, From Date, To Date និងទឹកប្រាក់។ ប្រាក់រៀលត្រូវបញ្ចូលជាចំនួនគត់ ហើយ From Date មិនអាចលើស To Date បានទេ។');
                return;
            }
            values = {
                itemId: form.itemId,
                fromDate: form.fromDate,
                toDate: form.toDate,
                currency: form.currency,
                amount,
            };
        }

        setSaving(true);
        setFormError('');
        try {
            await (editingEntry
                ? updateAccountingBusinessEntry(type, editingEntry._id, values)
                : createAccountingBusinessEntry(type, values));
            setSuccessMessage(`${title} record saved successfully.`);
            beginFormClose();
            refresh();
        } catch (error) {
            setFormError(error.message || `Could not save this ${title} record`);
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!pendingDelete) return;
        setDeleting(true);
        setListError('');
        try {
            await deleteAccountingBusinessEntry(type, pendingDelete._id);
            setSuccessMessage(`${title} record deleted successfully.`);
            setPendingDelete(null);
            refresh();
        } catch (error) {
            setListError(error.message || `Could not delete this ${title} record`);
            setPendingDelete(null);
        } finally {
            setDeleting(false);
        }
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-5 md:p-6">
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Accounting</p>
                    <h1 className="mt-1 text-2xl font-bold leading-tight text-gray-800">{title}</h1>
                    <p className="mt-1 text-xs text-gray-500">Each record stores its own date range and currency-specific amount</p>
                </div>
                {canPerform('create') && (
                    <button type="button" onClick={() => openForm()} disabled={itemsLoading || items.length === 0} className="inline-flex items-center gap-2 rounded-md bg-blue-800 px-4 py-2 text-xs font-bold uppercase text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50">
                        <FaPlus aria-hidden="true" /> Create
                    </button>
                )}
            </header>

            {successMessage && <p role="status" className="mt-3 shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{successMessage}</p>}

            {itemsError && <p role="alert" className="mt-3 shrink-0 rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{itemsError}</p>}
            {!itemsLoading && !itemsError && items.length === 0 && (
                <p className="mt-3 shrink-0 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                    Create an Item before adding a {type} record. <Link className="font-semibold underline" to={Route.accounting.items}>Open Items</Link>
                </p>
            )}

            <section className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 p-4">
                    <div>
                        <h2 className="font-semibold text-slate-800">{title} History</h2>
                        <p className="mt-1 text-xs text-slate-500">{entries.length} record{entries.length === 1 ? '' : 's'}</p>
                    </div>
                    <div className="relative min-w-[180px] max-w-sm flex-1">
                        <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search records" aria-label={`Search ${title}`} className="w-full rounded-md border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                    </div>
                </div>
                {listError ? (
                    <div className="p-5">
                        <p role="alert" className="text-sm text-red-600">{listError}</p>
                        <button type="button" onClick={refresh} className="mt-3 rounded bg-blue-800 px-3 py-2 text-xs font-semibold text-white">Retry</button>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 overflow-auto">
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            {isIncome ? (
                                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[0_1px_0_0_#e2e8f0]">
                                    <tr className="border-b border-slate-200 uppercase tracking-wide">
                                        <th rowSpan={2} className="px-4 py-3 align-middle">Item</th>
                                        <th rowSpan={2} className="px-4 py-3 align-middle">From Date</th>
                                        <th rowSpan={2} className="px-4 py-3 align-middle">To Date</th>
                                        <th rowSpan={2} className="px-4 py-3 align-middle">Currency</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">ប្រាក់ដើម</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">ការប្រាក់</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">ពិន័យយឺត</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">ពិន័យធ្វើខុសលក្ខណ្ឌ</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">System Fee</th>
                                        <th colSpan={2} className="border-x border-b border-slate-200 bg-slate-100/70 px-4 py-2 text-center">ផ្សេងៗ</th>
                                        <th rowSpan={2} className="px-4 py-3 text-right align-middle">Amount</th>
                                        <th rowSpan={2} className="px-4 py-3 align-middle">Created By</th>
                                        <th rowSpan={2} className="px-4 py-3 text-center align-middle">Actions</th>
                                    </tr>
                                    <tr className="uppercase tracking-wide">
                                        <th className="border-l border-slate-200 bg-slate-100/70 px-4 py-2">ឈ្មោះ</th>
                                        <th className="border-r border-slate-200 bg-slate-100/70 px-4 py-2 text-right">ទឹកលុយ</th>
                                    </tr>
                                </thead>
                            ) : (
                                <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[0_1px_0_0_#e2e8f0]">
                                    <tr className="uppercase tracking-wide">
                                        <th className="px-4 py-3">Item</th>
                                        <th className="px-4 py-3">From Date</th>
                                        <th className="px-4 py-3">To Date</th>
                                        <th className="px-4 py-3">Currency</th>
                                        <th className="px-4 py-3 text-right">Amount</th>
                                        <th className="px-4 py-3">Created By</th>
                                        <th className="px-4 py-3 text-center">Actions</th>
                                    </tr>
                                </thead>
                            )}
                            <tbody ref={tableBodyRef} className="divide-y divide-slate-100 text-slate-800">
                                {loading ? (
                                    <tr><td colSpan={isIncome ? 14 : 7} className="p-8 text-center text-slate-500">Loading records...</td></tr>
                                ) : visibleEntries.length === 0 ? (
                                    <tr><td colSpan={isIncome ? 14 : 7} className="p-8 text-center text-slate-500">No records found.</td></tr>
                                ) : isIncome ? (
                                    visibleEntries.flatMap((entry) => {
                                        const currency = entry.currency || 'USD';
                                        const otherRows = getEntryOtherRows(entry);
                                        const span = otherRows.length > 1 ? otherRows.length : undefined;

                                        return otherRows.map((otherRow, otherIndex) => (
                                            <tr key={`${entry._id}-${otherIndex}`} className="transition-colors hover:bg-blue-50/40">
                                                {otherIndex === 0 && (
                                                    <>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle font-medium">{itemName(entry.itemId)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle">{formatDate(entry.fromDate)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle">{formatDate(entry.toDate)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle">{currency}</td>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle">{formatBreakdownCell(entry.principal, currency)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle">{formatBreakdownCell(entry.interest, currency)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle">{formatBreakdownCell(entry.latePenalty, currency)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle">{formatBreakdownCell(entry.nonCompliancePenalty, currency)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle">{formatBreakdownCell(entry.systemFee, currency)}</td>
                                                    </>
                                                )}
                                                <td className="border-l border-slate-100 bg-slate-50/40 px-4 py-2.5 text-slate-700">{otherRow.name || '—'}</td>
                                                <td className="border-r border-slate-100 bg-slate-50/40 px-4 py-2.5 text-right font-medium text-slate-700">
                                                    {otherRow.amount != null ? formatAmount(otherRow.amount, currency) : '—'}
                                                </td>
                                                {otherIndex === 0 && (
                                                    <>
                                                        <td rowSpan={span} className="px-4 py-3 text-right align-middle font-bold text-slate-900">{formatAmount(entry.amount, currency)}</td>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle">{entry.createdBy || '—'}</td>
                                                        <td rowSpan={span} className="px-4 py-3 align-middle">
                                                            <div className="flex justify-center gap-1">
                                                                {canPerform('edit') && <button type="button" onClick={() => openForm(entry)} className="rounded p-2 text-blue-700 hover:bg-blue-50" aria-label={`Edit ${itemName(entry.itemId)}`}><FaEdit aria-hidden="true" /></button>}
                                                                {canPerform('delete') && <button type="button" onClick={() => setPendingDelete(entry)} className="rounded p-2 text-rose-700 hover:bg-rose-50" aria-label={`Delete ${itemName(entry.itemId)}`}><FaTrashAlt aria-hidden="true" /></button>}
                                                            </div>
                                                        </td>
                                                    </>
                                                )}
                                            </tr>
                                        ));
                                    })
                                ) : visibleEntries.map((entry) => (
                                    <tr key={entry._id} className="transition-colors hover:bg-blue-50/40">
                                        <td className="px-4 py-3 font-medium">{itemName(entry.itemId)}</td>
                                        <td className="px-4 py-3">{formatDate(entry.fromDate)}</td>
                                        <td className="px-4 py-3">{formatDate(entry.toDate)}</td>
                                        <td className="px-4 py-3">{entry.currency || 'USD'}</td>
                                        <td className="px-4 py-3 text-right font-semibold">{formatAmount(entry.amount, entry.currency || 'USD')}</td>
                                        <td className="px-4 py-3">{entry.createdBy || '—'}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex justify-center gap-1">
                                                {canPerform('edit') && <button type="button" onClick={() => openForm(entry)} className="rounded p-2 text-blue-700 hover:bg-blue-50" aria-label={`Edit ${itemName(entry.itemId)}`}><FaEdit aria-hidden="true" /></button>}
                                                {canPerform('delete') && <button type="button" onClick={() => setPendingDelete(entry)} className="rounded p-2 text-rose-700 hover:bg-rose-50" aria-label={`Delete ${itemName(entry.itemId)}`}><FaTrashAlt aria-hidden="true" /></button>}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            {!loading && visibleEntries.length > 0 && (
                                <tfoot className="sticky bottom-0 z-10 bg-slate-100 font-bold text-slate-900 shadow-[0_-1px_0_0_#cbd5e1]">
                                    {isIncome ? (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-3 uppercase tracking-wide text-slate-700">Total</td>
                                            <td className="px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.principal, tableSummary.activeCurrencies)}</td>
                                            <td className="px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.interest, tableSummary.activeCurrencies)}</td>
                                            <td className="px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.latePenalty, tableSummary.activeCurrencies)}</td>
                                            <td className="px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.nonCompliancePenalty, tableSummary.activeCurrencies)}</td>
                                            <td className="px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.systemFee, tableSummary.activeCurrencies)}</td>
                                            <td className="border-l border-slate-200 px-4 py-3 text-slate-400">—</td>
                                            <td className="border-r border-slate-200 px-4 py-3 text-right">{renderTotalCell(tableSummary.totals.other, tableSummary.activeCurrencies)}</td>
                                            <td className="px-4 py-3 text-right text-blue-900">{renderTotalCell(tableSummary.totals.amount, tableSummary.activeCurrencies)}</td>
                                            <td colSpan={2} className="px-4 py-3" />
                                        </tr>
                                    ) : (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-3 uppercase tracking-wide text-slate-700">Total</td>
                                            <td className="px-4 py-3 text-right text-blue-900">{renderTotalCell(tableSummary.totals.amount, tableSummary.activeCurrencies)}</td>
                                            <td colSpan={2} className="px-4 py-3" />
                                        </tr>
                                    )}
                                </tfoot>
                            )}
                        </table>
                    </div>
                )}
            </section>

            {isFormOpen && (
                <div className={`fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/50 p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}>
                    <section role="dialog" aria-modal="true" aria-labelledby="accounting-business-title" className={`flex max-h-[90vh] w-full ${isIncome ? 'max-w-3xl' : 'max-w-2xl'} flex-col overflow-hidden rounded-xl bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}>
                        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="accounting-business-title" className="text-lg font-bold text-gray-900">{editingEntry ? `Edit ${title}` : `Create ${title}`}</h2>
                                <p className="mt-1 text-xs text-gray-500">
                                    {isIncome
                                        ? 'បញ្ចូលតាមប្រភេទចំណូលនីមួយៗ ហើយទឹកប្រាក់សរុប (Amount) នឹងបូកដោយស្វ័យប្រវត្តិ'
                                        : 'Set the Item, From Date, To Date, and amount'}
                                </p>
                            </div>
                            <button type="button" onClick={beginFormClose} disabled={saving} aria-label="Close form" className="rounded-md p-2 text-gray-500 hover:bg-gray-100"><MdClose className="text-xl" /></button>
                        </header>
                        <form onSubmit={handleSubmit} className={`flex min-h-0 flex-1 flex-col ${isClosing ? 'pointer-events-none' : ''}`}>
                            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                                {formError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
                                <label className="block text-xs font-semibold text-gray-700">
                                    Item <span className="text-rose-600">*</span>
                                    <CustomSelect
                                        value={form.itemId}
                                        onChange={(value) => setForm((current) => ({ ...current, itemId: value }))}
                                        options={itemOptions}
                                        ariaLabel="Select Item"
                                        placeholder={itemsLoading ? 'Loading Items...' : 'Select Item'}
                                        disabled={saving || itemsLoading || items.length === 0}
                                        className="mt-1"
                                    />
                                </label>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <label className="text-xs font-semibold text-gray-700">
                                        From Date <span className="text-rose-600">*</span>
                                        <CustomDatePicker value={form.fromDate} onChange={(value) => setForm((current) => ({ ...current, fromDate: value }))} valueFormat="iso" ariaLabel="Business entry From Date" disabled={saving} className="mt-1" />
                                    </label>
                                    <label className="text-xs font-semibold text-gray-700">
                                        To Date <span className="text-rose-600">*</span>
                                        <CustomDatePicker value={form.toDate} onChange={(value) => setForm((current) => ({ ...current, toDate: value }))} valueFormat="iso" ariaLabel="Business entry To Date" disabled={saving} className="mt-1" />
                                    </label>
                                    <label className="text-xs font-semibold text-gray-700">
                                        Currency <span className="text-rose-600">*</span>
                                        <CustomSelect value={form.currency} onChange={(value) => setForm((current) => ({ ...current, currency: value }))} options={CURRENCY_OPTIONS} ariaLabel="Business entry currency" disabled={saving} className="mt-1" />
                                    </label>
                                    {isIncome ? (
                                        <div className="text-xs font-semibold text-gray-700">
                                            <span>Amount (Auto Total)</span>
                                            <div className="mt-1 flex h-[38px] items-center justify-between rounded-md border border-blue-200 bg-blue-50/70 px-3 text-sm font-bold text-blue-900">
                                                <span className="tabular-nums">{formatAmount(autoIncomeTotal, form.currency)}</span>
                                            </div>
                                        </div>
                                    ) : (
                                        <label className="text-xs font-semibold text-gray-700">
                                            Amount <span className="text-rose-600">*</span>
                                            <input type="number" min={form.currency === 'KHR' ? '1' : '0.01'} step={form.currency === 'KHR' ? '1' : '0.01'} required value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} disabled={saving} className={INPUT_CLASS} />
                                            {form.currency === 'KHR' && <span className="mt-1 block text-[11px] font-normal text-gray-500">បញ្ចូលជាចំនួនរៀលគត់</span>}
                                        </label>
                                    )}
                                </div>

                                {isIncome && (
                                    <>
                                        <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                                            <div className="mb-3 flex items-center justify-between">
                                                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">ប្រភេទទឹកប្រាក់ចំណូល</h3>
                                                {form.currency === 'KHR' && <span className="text-[11px] text-slate-500">បញ្ចូលជាចំនួនរៀលគត់</span>}
                                            </div>
                                            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                                                {INCOME_BREAKDOWN_FIELDS.map(({ key, label }) => (
                                                    <label key={key} className="text-xs font-semibold text-gray-700">
                                                        {label}
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            step={form.currency === 'KHR' ? '1' : '0.01'}
                                                            placeholder={form.currency === 'KHR' ? '0' : '0.00'}
                                                            value={form[key] ?? ''}
                                                            onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                                                            disabled={saving}
                                                            className={INPUT_CLASS}
                                                        />
                                                    </label>
                                                ))}
                                            </div>
                                        </div>

                                        <div className="rounded-lg border border-slate-200 bg-white p-4">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div>
                                                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">ផ្សេងៗ</h3>
                                                    {form.otherItems?.length > 0 && (
                                                        <p className="mt-0.5 text-[11px] text-slate-500">
                                                            សរុបផ្សេងៗ: <span className="font-semibold text-slate-700">{formatAmount(otherSubtotal, form.currency)}</span>
                                                        </p>
                                                    )}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={addOtherItemRow}
                                                    disabled={saving}
                                                    className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 transition hover:bg-blue-100 disabled:opacity-50"
                                                >
                                                    <FaPlus className="text-[10px]" aria-hidden="true" /> បន្ថែមផ្សេងៗ
                                                </button>
                                            </div>

                                            {(!form.otherItems || form.otherItems.length === 0) ? (
                                                <p className="mt-3 rounded-md border border-dashed border-slate-200 bg-slate-50 px-3 py-3 text-center text-xs text-slate-500">
                                                    ចុចប៊ូតុង &quot;+ បន្ថែមផ្សេងៗ&quot; ដើម្បីបញ្ចូលឈ្មោះ និងទឹកលុយបន្ថែម។
                                                </p>
                                            ) : (
                                                <div className="mt-3 space-y-2.5">
                                                    {form.otherItems.map((otherRow, index) => (
                                                        <div key={index} className="grid items-end gap-2.5 rounded-md border border-slate-200 bg-slate-50/60 p-2.5 sm:grid-cols-[1fr_160px_auto]">
                                                            <label className="text-xs font-semibold text-gray-700">
                                                                ឈ្មោះ <span className="text-rose-600">*</span>
                                                                <input
                                                                    type="text"
                                                                    maxLength={120}
                                                                    placeholder="បញ្ចូលឈ្មោះផ្សេងៗ..."
                                                                    value={otherRow.name}
                                                                    onChange={(event) => updateOtherItemRow(index, 'name', event.target.value)}
                                                                    disabled={saving}
                                                                    className={INPUT_CLASS}
                                                                />
                                                            </label>
                                                            <label className="text-xs font-semibold text-gray-700">
                                                                ទឹកលុយ <span className="text-rose-600">*</span>
                                                                <input
                                                                    type="number"
                                                                    min={form.currency === 'KHR' ? '1' : '0.01'}
                                                                    step={form.currency === 'KHR' ? '1' : '0.01'}
                                                                    placeholder={form.currency === 'KHR' ? '0' : '0.00'}
                                                                    value={otherRow.amount}
                                                                    onChange={(event) => updateOtherItemRow(index, 'amount', event.target.value)}
                                                                    disabled={saving}
                                                                    className={INPUT_CLASS}
                                                                />
                                                            </label>
                                                            <button
                                                                type="button"
                                                                onClick={() => removeOtherItemRow(index)}
                                                                disabled={saving}
                                                                aria-label={`Remove other item ${index + 1}`}
                                                                className="inline-flex h-[38px] items-center justify-center rounded-md border border-rose-200 bg-white px-3 text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                                                            >
                                                                <FaTrashAlt aria-hidden="true" />
                                                            </button>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </>
                                )}
                            </div>
                            <footer className="flex shrink-0 justify-end gap-2 border-t border-gray-100 bg-white px-5 py-4">
                                <button type="button" onClick={beginFormClose} disabled={saving} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                                <button type="submit" disabled={saving} className="rounded-md bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60">{saving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Create'}</button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {pendingDelete && (
                <div className="fixed inset-0 z-[121] flex items-center justify-center bg-gray-950/50 p-4">
                    <section role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
                        <h2 className="text-lg font-bold text-gray-900">Delete {title} record?</h2>
                        <p className="mt-2 text-sm text-gray-600">Delete the record for {itemName(pendingDelete.itemId)} dated {formatDate(pendingDelete.fromDate)} to {formatDate(pendingDelete.toDate)}?</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setPendingDelete(null)} disabled={deleting} className="rounded-md border border-gray-300 px-4 py-2 text-sm">Cancel</button>
                            <button type="button" onClick={handleDelete} disabled={deleting} className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">{deleting ? 'Deleting...' : 'Delete'}</button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
