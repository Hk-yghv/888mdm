import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { FaEdit, FaPlus, FaSearch, FaTrash, FaSave, FaTimes } from 'react-icons/fa';
import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import { listBrands } from '../../../../services/brands';
import { createName, deleteName, listNames, updateName } from '../../../../services/names';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import { PagePermissionsContext, usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId } from '../../../../utils/currentBrand';

const EMPTY_FORM = {
    brandIds: [],
    orderNum: '',
    name: '',
    secureName: '',
    position: '',
    description: '',
    displayMode: 'normal',
};

function getId(value) {
    return String(value?._id || value || '');
}

function getNameBrandIds(item) {
    const assignedBrands = [item.brandId, ...(Array.isArray(item.brandIds) ? item.brandIds : [])];
    return [...new Set(assignedBrands.filter(Boolean).map(getId))];
}

function isNameAssignedToBrand(item, brandId) {
    return getNameBrandIds(item).includes(String(brandId || ''));
}

function getNameBrandLabel(item, brands) {
    const seenBrandIds = new Set();
    const assignedBrands = [item.brandId, ...(Array.isArray(item.brandIds) ? item.brandIds : [])]
        .filter((brand) => {
            if (!brand) return false;
            const brandId = getId(brand);
            if (seenBrandIds.has(brandId)) return false;
            seenBrandIds.add(brandId);
            return true;
        });
    return assignedBrands.map((brand) => (
        brand?.name || brands.find((option) => getId(option) === getId(brand))?.name
    )).filter(Boolean).join(', ');
}

const Name = () => {
    const canPerform = usePageActionPermissions('/settings/name/list');
    const { isSuperAdmin } = useContext(PagePermissionsContext);
    const currentBrandId = getCurrentBrandId();
    const [names, setNames] = useState([]);
    const [brands, setBrands] = useState([]);
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [nameRows, brandRows] = await Promise.all([
                listNames({ includeAllBrands: true, order: 'desc' }),
                listBrands({ includeAllBrands: isSuperAdmin }),
            ]);
            setNames(nameRows);
            setBrands(brandRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Names');
        } finally {
            setLoading(false);
        }
    }, [isSuperAdmin]);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [search]);

    const filteredNames = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return names.filter((item) => !query || [
            item.nameId, ...getNameBrandIds(item).map((id) => brands.find((brand) => getId(brand) === id)?.name),
            item.name, item.secureName,
            item.position, item.description,
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [brands, names, search]);

    const pageSize = 10;
    const pageCount = Math.max(1, Math.ceil(filteredNames.length / pageSize));
    const pageRows = filteredNames.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const firstItem = filteredNames.length ? (currentPage - 1) * pageSize + 1 : 0;
    const lastItem = Math.min(currentPage * pageSize, filteredNames.length);

    useEffect(() => setCurrentPage((page) => Math.min(page, pageCount)), [pageCount]);

    const selectableBrands = isSuperAdmin ? brands : filterCurrentBrandRecords(brands, currentBrandId);
    const canEditName = (item) => canPerform('edit')
        && (isSuperAdmin || (
            isNameAssignedToBrand(item, currentBrandId)
            && getNameBrandIds(item).length === 1
        ));
    const canDeleteName = (item) => canPerform('delete')
        && (isSuperAdmin || (
            isNameAssignedToBrand(item, currentBrandId)
            && getNameBrandIds(item).length === 1
        ));

    const openCreate = () => {
        const selectableBrands = isSuperAdmin ? brands : filterCurrentBrandRecords(brands, currentBrandId);
        const defaultBrandId = selectableBrands.some((brand) => getId(brand) === currentBrandId)
            ? currentBrandId
            : getId(selectableBrands[0]);
        setEditing(null);
        const highestOrderNum = names.reduce((highest, item) => Math.max(highest, Number(item.orderNum) || 0), 0);
        setForm({ ...EMPTY_FORM, orderNum: highestOrderNum + 1, brandIds: defaultBrandId ? [defaultBrandId] : [] });
        setError('');
        setFormOpen(true);
    };

    const openEdit = (item) => {
        setEditing(item);
        setForm({
            brandIds: getNameBrandIds(item),
            orderNum: item.orderNum || '',
            name: item.name || '',
            secureName: item.secureName || '',
            position: item.position || '',
            description: item.description || '',
            displayMode: item.displayMode === 'secure' ? 'secure' : 'normal',
        });
        setError('');
        setFormOpen(true);
    };

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setError('');
    };

    const saveName = async (event) => {
        event.preventDefault();
        if (!form.brandIds.length || !form.name.trim()) {
            setError('សូមជ្រើស Brand មួយ ឬច្រើន និងបំពេញ Name។');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const saved = editing
                ? await updateName(editing._id, form)
                : await createName(form);
            setNames((current) => editing
                ? current.map((item) => item._id === editing._id ? saved : item)
                    .sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0))
                : [saved, ...current].sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0)));
            setMessage(`${editing ? 'បានកែប្រែ' : 'បានបង្កើត'} Name ${saved.nameId} ដោយជោគជ័យ។`);
            setFormOpen(false);
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចរក្សាទុក Name បានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setError('');
        try {
            await deleteName(deleteTarget._id);
            setNames((current) => current.filter((item) => item._id !== deleteTarget._id));
            setMessage(`បានលុប Name ${deleteTarget.nameId} ដោយជោគជ័យ។`);
            setDeleteTarget(null);
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចលុប Name បានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Name</h1>
                    <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-64 sm:flex-none">
                            <FaSearch className="shrink-0 text-gray-400" />
                            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
                        </label>
                        {canPerform('create') && (
                            <button type="button" onClick={openCreate} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                                <FaPlus /> Create Name
                            </button>
                        )}
                    </div>
                </header>

                {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
                {error && !formOpen && <div className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><span>{error}</span><button type="button" onClick={refresh} className="font-semibold underline">Try again</button></div>}

                <section className="mt-4 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                            <tr>
                                <th className="px-3 py-3">ID</th><th className="px-3 py-3">Order num</th><th className="px-3 py-3">Brand</th><th className="px-3 py-3">Name</th>
                                <th className="px-3 py-3">Scurate Name</th><th className="px-3 py-3">Position</th><th className="px-3 py-3">Description</th>
                                <th className="px-3 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan="8" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && pageRows.map((item) => (
                                <tr key={item._id} className="hover:bg-gray-100">
                                    <td className="px-3 py-2 font-mono">{item.nameId}</td>
                                    <td className="px-3 py-2">{item.orderNum ?? '—'}</td>
                                    <td className="px-3 py-2">{getNameBrandLabel(item, brands) || '—'}</td>
                                    <td className="px-3 py-2 font-semibold">{item.name}</td>
                                    <td className="px-3 py-2">{item.secureName || '—'}</td>
                                    <td className="px-3 py-2">{item.position || '—'}</td>
                                    <td className="max-w-xs truncate px-3 py-2" title={item.description}>{item.description || '—'}</td>
                                    <td className="px-3 py-2">
                                        <div className="flex justify-end gap-2">
                                            {canEditName(item) && <button type="button" onClick={() => openEdit(item)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${item.name}`}><FaEdit /></button>}
                                            {canDeleteName(item) && <button type="button" onClick={() => setDeleteTarget(item)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100" aria-label={`Delete ${item.name}`}><FaTrash /></button>}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && !pageRows.length && <tr><td colSpan="8" className="p-6 text-center text-gray-500">No Names found</td></tr>}
                        </tbody>
                    </table>
                </section>

                <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500 select-none">
                    <p>Total Names: <span className="ml-2">{filteredNames.length}</span></p>
                    <div className="flex items-center gap-3">
                        <p>{firstItem} - {lastItem} of {filteredNames.length}</p>
                        <div className="flex items-center gap-1">
                            <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => page - 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Previous page"><MdKeyboardArrowLeft /></button>
                            <button type="button" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Next page"><MdKeyboardArrowRight /></button>
                        </div>
                    </div>
                </footer>
            </div>

            {formOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4">
                    <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-[5px] bg-white shadow-2xl">
                        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                            <h2 className="text-lg font-bold text-gray-800">{editing ? 'Edit Name' : 'Create Name'}</h2>
                            <button type="button" onClick={() => setFormOpen(false)} className="rounded p-2 text-gray-500 hover:bg-gray-100" aria-label="Close"><FaTimes /></button>
                        </header>
                        <form onSubmit={saveName} className="min-h-0 overflow-y-auto p-5">
                            {error && <p className="mb-4 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">ID Name</label>
                                    <input value={editing?.nameId || 'បង្កើតដោយស្វ័យប្រវត្តិ'} readOnly className="w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3.5 py-2 font-mono text-sm text-gray-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</label>
                                    <input type="number" min="1" step="1" required value={form.orderNum} onChange={updateField('orderNum')} readOnly={!editing} className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Brand <span className="text-red-500">*</span></label>
                                    <CustomSelect
                                        value={isSuperAdmin ? form.brandIds : form.brandIds[0] || ''}
                                        onChange={(value) => setForm((current) => ({
                                            ...current,
                                            brandIds: isSuperAdmin ? value : value ? [value] : [],
                                        }))}
                                        options={selectableBrands.map((brand) => ({ value: brand._id, label: brand.name }))}
                                        placeholder="-- ជ្រើសរើស Brand --"
                                        disabled={!selectableBrands.length}
                                        ariaRequired
                                        multiple={isSuperAdmin}
                                        clearable={isSuperAdmin}
                                    />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Name <span className="text-red-500">*</span></label>
                                    <input value={form.name} onChange={updateField('name')} maxLength="120" required placeholder="បញ្ចូលឈ្មោះ Name" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Scurate Name</label>
                                    <input value={form.secureName} onChange={updateField('secureName')} maxLength="120" placeholder="បញ្ចូល Scurate Name (optional)" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                                </div>
                                <div>
                                    <label className="mb-1.5 block text-xs font-semibold text-gray-700">Position</label>
                                    <input value={form.position} onChange={updateField('position')} maxLength="120" placeholder="បញ្ចូល Position" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                                </div>
                                <div className="flex flex-col justify-end">
                                    <span className="mb-1.5 block text-xs font-semibold text-gray-700">Name to display</span>
                                    <div className="flex items-center gap-3">
                                        <span className={`text-xs ${form.displayMode === 'normal' ? 'font-bold text-gray-800' : 'text-gray-400'}`}>Name</span>
                                        <button type="button" role="switch" aria-checked={form.displayMode === 'secure'} onClick={() => setForm((current) => ({ ...current, displayMode: current.displayMode === 'secure' ? 'normal' : 'secure' }))} className={`relative h-7 w-12 rounded-full transition ${form.displayMode === 'secure' ? 'bg-blue-700' : 'bg-gray-300'}`}>
                                            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition ${form.displayMode === 'secure' ? 'left-6' : 'left-1'}`} />
                                        </button>
                                        <span className={`text-xs ${form.displayMode === 'secure' ? 'font-bold text-gray-800' : 'text-gray-400'}`}>Scurate Name</span>
                                    </div>
                                </div>
                            </div>
                            <div className="mt-4">
                                <label className="mb-1.5 block text-xs font-semibold text-gray-700">Description</label>
                                <textarea value={form.description} onChange={updateField('description')} maxLength="1000" rows="4" placeholder="បញ្ចូលពិពណ៌នា" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                            </div>
                            <div className="mt-5 flex justify-end gap-2 border-t border-gray-200 pt-4">
                                <button type="button" onClick={() => setFormOpen(false)} className="rounded-[5px] border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                                {canPerform(editing ? 'edit' : 'create') && <button type="submit" disabled={saving || !brands.length} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><FaSave /> {saving ? 'Saving…' : 'Save'}</button>}
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true">
                    <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <h2 className="text-lg font-bold text-gray-800">បញ្ជាក់ការលុប Name</h2>
                        <p className="mt-2 text-sm text-gray-600">តើអ្នកប្រាកដថាចង់លុប <strong>{deleteTarget.displayName || deleteTarget.name}</strong> មែនទេ?</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setDeleteTarget(null)} disabled={Boolean(deletingId)} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700">បោះបង់</button>
                            {canPerform('delete') && <button type="button" onClick={handleDelete} disabled={Boolean(deletingId)} className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{deletingId ? 'កំពុងលុប…' : 'លុប'}</button>}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
};

export default Name;