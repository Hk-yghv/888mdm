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

function emptyForm() {
    const today = todayIso();
    return { itemId: '', fromDate: today, toDate: today, currency: 'USD', amount: '' };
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

export default function BusinessEntries({ type }) {
    const route = type === 'income' ? Route.accounting.businessIncome : Route.accounting.businessExpense;
    const title = type === 'income' ? 'Business Income' : 'Business Expense';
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
    const [form, setForm] = useState(emptyForm);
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
        ].some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [entries, search]);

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
        } : emptyForm());
        setFormError('');
        setSuccessMessage('');
        setIsFormOpen(true);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving || isClosing) return;
        const amount = Number(form.amount);
        if (!form.itemId || !form.fromDate || !form.toDate || form.fromDate > form.toDate
            || !Number.isFinite(amount) || amount <= 0
            || (form.currency === 'KHR' && !Number.isSafeInteger(amount))) {
            setFormError('សូមពិនិត្យ Item, From Date, To Date និងទឹកប្រាក់។ ប្រាក់រៀលត្រូវបញ្ចូលជាចំនួនគត់ ហើយ From Date មិនអាចលើស To Date បានទេ។');
            return;
        }
        setSaving(true);
        setFormError('');
        try {
            const values = { ...form, amount };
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
                            <tbody ref={tableBodyRef} className="divide-y divide-slate-100 text-slate-800">
                                {loading ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-500">Loading records...</td></tr>
                                ) : visibleEntries.length === 0 ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-500">No records found.</td></tr>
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
                        </table>
                    </div>
                )}
            </section>

            {isFormOpen && (
                <div className={`fixed inset-0 z-[120] flex items-center justify-center bg-gray-950/50 p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}>
                    <section role="dialog" aria-modal="true" aria-labelledby="accounting-business-title" className={`w-full max-w-2xl overflow-hidden rounded-xl bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}>
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="accounting-business-title" className="text-lg font-bold text-gray-900">{editingEntry ? `Edit ${title}` : `Create ${title}`}</h2>
                                <p className="mt-1 text-xs text-gray-500">Set the Item, From Date, To Date, and amount</p>
                            </div>
                            <button type="button" onClick={beginFormClose} disabled={saving} aria-label="Close form" className="rounded-md p-2 text-gray-500 hover:bg-gray-100"><MdClose className="text-xl" /></button>
                        </header>
                        <form onSubmit={handleSubmit} className={`space-y-4 p-5 ${isClosing ? 'pointer-events-none' : ''}`}>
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
                                <label className="text-xs font-semibold text-gray-700">
                                    Amount <span className="text-rose-600">*</span>
                                    <input type="number" min={form.currency === 'KHR' ? '1' : '0.01'} step={form.currency === 'KHR' ? '1' : '0.01'} required value={form.amount} onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value }))} disabled={saving} className={INPUT_CLASS} />
                                    {form.currency === 'KHR' && <span className="mt-1 block text-[11px] font-normal text-gray-500">បញ្ចូលជាចំនួនរៀលគត់</span>}
                                </label>
                            </div>
                            <footer className="flex justify-end gap-2 border-t border-gray-100 pt-4">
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
