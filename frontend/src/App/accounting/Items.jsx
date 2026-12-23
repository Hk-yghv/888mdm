import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FaEdit, FaPlus, FaSearch, FaTrashAlt } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import {
    createAccountingItem,
    deleteAccountingItem,
    listAccountingItems,
    updateAccountingItem,
} from '../../services/accountingBusiness';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import { animateTableRows } from '../../utils/tableRowAnimation';

const ROUTE = Route.accounting.items;
const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100';

function emptyForm() {
    return { nameEn: '', nameKh: '' };
}

function brandLabel(brand) {
    if (!brand || typeof brand !== 'object') return '—';
    return [brand.name, brand.code].filter(Boolean).join(' · ') || '—';
}

function renderCurrencyTotals(totals, toneClass) {
    const usd = Number(totals?.USD || 0);
    const khr = Number(totals?.KHR || 0);
    const parts = [];
    if (usd > 0) {
        parts.push(`$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
    }
    if (khr > 0) {
        parts.push(`៛${khr.toLocaleString('en-US', { maximumFractionDigits: 0 })}`);
    }
    if (!parts.length) {
        return <span className="font-normal text-slate-400">—</span>;
    }
    return (
        <div className={`flex flex-col items-end leading-tight font-semibold tabular-nums ${toneClass}`}>
            {parts.map((value) => <span key={value}>{value}</span>)}
        </div>
    );
}

export default function Items() {
    const canPerform = usePageActionPermissions(ROUTE);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [listError, setListError] = useState('');
    const [search, setSearch] = useState('');
    const [reloadVersion, setReloadVersion] = useState(0);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [form, setForm] = useState(emptyForm);
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
    const [pendingDelete, setPendingDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [successMessage, setSuccessMessage] = useState('');
    const [closeTimer, setCloseTimer] = useState(null);
    const tableBodyRef = useRef(null);

    const loadItems = useCallback(() => {
        let current = true;
        setLoading(true);
        setListError('');
        listAccountingItems()
            .then((result) => { if (current) setItems(result); })
            .catch((error) => { if (current) setListError(error.message || 'Could not load Accounting Items'); })
            .finally(() => { if (current) setLoading(false); });
        return () => { current = false; };
    }, [reloadVersion]);

    useEffect(() => loadItems(), [loadItems]);
    useEffect(() => () => { if (closeTimer) clearTimeout(closeTimer); }, [closeTimer]);

    const visibleItems = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return items.filter((item) => [item.nameEn, item.nameKh, item.createdBy, brandLabel(item.brandId)]
            .some((value) => String(value || '').toLocaleLowerCase().includes(query)));
    }, [items, search]);

    useEffect(() => {
        if (!loading && tableBodyRef.current && visibleItems.length) {
            animateTableRows(tableBodyRef.current, 'from-right');
        }
    }, [loading, visibleItems]);

    const closeForm = useCallback(() => {
        if (saving || isClosing) return;
        setIsClosing(true);
        const timer = setTimeout(() => {
            setIsFormOpen(false);
            setEditingItem(null);
            setIsClosing(false);
            setFormError('');
        }, 180);
        setCloseTimer(timer);
    }, [saving, isClosing]);

    const openForm = (item = null) => {
        if (closeTimer) clearTimeout(closeTimer);
        setIsClosing(false);
        setEditingItem(item);
        setForm(item ? { nameEn: item.nameEn || '', nameKh: item.nameKh || '' } : emptyForm());
        setFormError('');
        setSuccessMessage('');
        setIsFormOpen(true);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (saving || isClosing) return;
        const values = { nameEn: form.nameEn.trim(), nameKh: form.nameKh.trim() };
        if (!values.nameEn || !values.nameKh) {
            setFormError('សូមបញ្ចូលឈ្មោះជាភាសាអង់គ្លេស និងភាសាខ្មែរ។');
            return;
        }
        setSaving(true);
        setFormError('');
        try {
            if (editingItem) await updateAccountingItem(editingItem._id, values);
            else await createAccountingItem(values);
            setSuccessMessage(`បាន ${editingItem ? 'កែប្រែ' : 'បង្កើត'} Item ដោយជោគជ័យ។`);
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsFormOpen(false);
                setEditingItem(null);
                setIsClosing(false);
            }, 180);
            setCloseTimer(timer);
            setReloadVersion((version) => version + 1);
        } catch (error) {
            setFormError(error.message || 'Could not save this Item');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!pendingDelete) return;
        setDeleting(true);
        setListError('');
        try {
            await deleteAccountingItem(pendingDelete._id);
            setSuccessMessage(`បានលុប Item "${pendingDelete.nameEn}" ដោយជោគជ័យ។`);
            setPendingDelete(null);
            setReloadVersion((version) => version + 1);
        } catch (error) {
            setListError(error.message || 'Could not delete this Item');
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
                    <h1 className="mt-1 text-2xl font-bold leading-tight text-gray-800">Items</h1>
                    <p className="mt-1 text-xs text-gray-500">Manage the items used by Business Expense and Income</p>
                </div>
                {canPerform('create') && (
                    <button type="button" onClick={() => openForm()} className="inline-flex items-center gap-2 rounded-md bg-blue-800 px-4 py-2 text-xs font-bold uppercase text-white shadow-sm transition hover:bg-blue-900">
                        <FaPlus aria-hidden="true" /> Create Item
                    </button>
                )}
            </header>

            {successMessage && <p role="status" className="mt-3 shrink-0 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">{successMessage}</p>}

            <section className="mt-4 flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
                <div className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-100 p-4">
                    <div>
                        <h2 className="font-semibold text-slate-800">Accounting Items</h2>
                        <p className="mt-1 text-xs text-slate-500">Brand-specific list of bilingual items</p>
                    </div>
                    <div className="relative min-w-[180px] max-w-sm flex-1">
                        <FaSearch aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Items" aria-label="Search Items" className="w-full rounded-md border border-slate-200 py-2 pl-9 pr-3 text-xs outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
                    </div>
                </div>
                {listError ? (
                    <div className="p-5">
                        <p role="alert" className="text-sm text-red-600">{listError}</p>
                        <button type="button" onClick={() => setReloadVersion((version) => version + 1)} className="mt-3 rounded bg-blue-800 px-3 py-2 text-xs font-semibold text-white">Retry</button>
                    </div>
                ) : (
                    <div className="min-h-0 flex-1 overflow-auto">
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 shadow-[0_1px_0_0_#e2e8f0]">
                                <tr className="uppercase tracking-wide">
                                    <th className="px-4 py-3">English Name</th>
                                    <th className="px-4 py-3">Khmer Name</th>
                                    <th className="px-4 py-3 text-right">Amount Expense</th>
                                    <th className="px-4 py-3 text-right">Amount Income</th>
                                    <th className="px-4 py-3">Created By</th>
                                    <th className="px-4 py-3">Brand</th>
                                    <th className="px-4 py-3 text-center">Actions</th>
                                </tr>
                            </thead>
                            <tbody ref={tableBodyRef} className="divide-y divide-slate-100 text-slate-800">
                                {loading ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-500">Loading Items...</td></tr>
                                ) : visibleItems.length === 0 ? (
                                    <tr><td colSpan={7} className="p-8 text-center text-slate-500">No Items found.</td></tr>
                                ) : visibleItems.map((item) => (
                                    <tr key={item._id} className="transition-colors hover:bg-blue-50/40">
                                        <td className="px-4 py-3 font-medium">{item.nameEn}</td>
                                        <td className="px-4 py-3">{item.nameKh}</td>
                                        <td className="px-4 py-3 text-right">{renderCurrencyTotals(item.expenseTotals, 'text-rose-700')}</td>
                                        <td className="px-4 py-3 text-right">{renderCurrencyTotals(item.incomeTotals, 'text-emerald-700')}</td>
                                        <td className="px-4 py-3">{item.createdBy || '—'}</td>
                                        <td className="px-4 py-3">{brandLabel(item.brandId)}</td>
                                        <td className="px-4 py-3">
                                            <div className="flex justify-center gap-1">
                                                {canPerform('edit') && <button type="button" onClick={() => openForm(item)} className="rounded p-2 text-blue-700 hover:bg-blue-50" aria-label={`Edit ${item.nameEn}`}><FaEdit aria-hidden="true" /></button>}
                                                {canPerform('delete') && <button type="button" onClick={() => setPendingDelete(item)} className="rounded p-2 text-rose-700 hover:bg-rose-50" aria-label={`Delete ${item.nameEn}`}><FaTrashAlt aria-hidden="true" /></button>}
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
                    <section role="dialog" aria-modal="true" aria-labelledby="accounting-item-title" className={`w-full max-w-lg overflow-hidden rounded-xl bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}>
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="accounting-item-title" className="text-lg font-bold text-gray-900">{editingItem ? 'Edit Item' : 'Create Item'}</h2>
                                <p className="mt-1 text-xs text-gray-500">Enter the English and Khmer names</p>
                            </div>
                            <button type="button" onClick={closeForm} disabled={saving} aria-label="Close form" className="rounded-md p-2 text-gray-500 hover:bg-gray-100"><MdClose className="text-xl" /></button>
                        </header>
                        <form onSubmit={handleSubmit} className={`space-y-4 p-5 ${isClosing ? 'pointer-events-none' : ''}`}>
                            {formError && <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
                            <label className="block text-xs font-semibold text-gray-700">
                                English Name <span className="text-rose-600">*</span>
                                <input required maxLength={120} value={form.nameEn} onChange={(event) => setForm((current) => ({ ...current, nameEn: event.target.value }))} disabled={saving} className={INPUT_CLASS} />
                            </label>
                            <label className="block text-xs font-semibold text-gray-700">
                                Khmer Name <span className="text-rose-600">*</span>
                                <input required maxLength={120} value={form.nameKh} onChange={(event) => setForm((current) => ({ ...current, nameKh: event.target.value }))} disabled={saving} className={INPUT_CLASS} />
                            </label>
                            <footer className="flex justify-end gap-2 border-t border-gray-100 pt-4">
                                <button type="button" onClick={closeForm} disabled={saving} className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                                <button type="submit" disabled={saving} className="rounded-md bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900 disabled:opacity-60">{saving ? 'Saving...' : editingItem ? 'Save Changes' : 'Create Item'}</button>
                            </footer>
                        </form>
                    </section>
                </div>
            )}

            {pendingDelete && (
                <div className="fixed inset-0 z-[121] flex items-center justify-center bg-gray-950/50 p-4">
                    <section role="alertdialog" aria-modal="true" className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
                        <h2 className="text-lg font-bold text-gray-900">Delete Item?</h2>
                        <p className="mt-2 text-sm text-gray-600">Delete “{pendingDelete.nameEn}”? Items already used by Business Expense or Income cannot be deleted.</p>
                        {listError && <p role="alert" className="mt-3 text-sm text-rose-700">{listError}</p>}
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
