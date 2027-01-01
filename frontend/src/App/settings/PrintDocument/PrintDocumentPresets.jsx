import { useCallback, useEffect, useMemo, useState } from 'react';
import { FaEdit, FaFilePdf, FaPlus, FaSearch, FaSave, FaTimes, FaTrash } from 'react-icons/fa';
import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import {
    createPrintDocumentPreset,
    deletePrintDocumentPreset,
    listPrintDocumentPresets,
    updatePrintDocumentPreset,
} from '../../../services/printDocumentPresets';
import { MAX_PRINT_COPIES, PRINT_DOCUMENTS } from '../../print/components/printDocuments';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';

const EMPTY_FORM = { title: '', documents: {}, orderNum: '' };
const PAGE_SIZE = 10;

const PrintDocumentPresets = () => {
    const canPerform = usePageActionPermissions('/settings/print_document/list');
    const [presets, setPresets] = useState([]);
    const [search, setSearch] = useState('');
    const [pdfSearch, setPdfSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [pageError, setPageError] = useState('');
    const [formError, setFormError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);

    const refresh = useCallback(async () => {
        setLoading(true);
        setPageError('');
        try {
            setPresets(await listPrintDocumentPresets({ order: 'desc' }));
        } catch (requestError) {
            setPageError(requestError.message || 'Could not load print presets');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
        window.addEventListener('active-brand-changed', refresh);
        return () => window.removeEventListener('active-brand-changed', refresh);
    }, [refresh]);

    const filteredPresets = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return presets.filter((preset) => !query || [
            preset.presetId,
            preset.title,
            ...preset.documents.map((document) => document.fileName),
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [presets, search]);
    const filteredDocuments = useMemo(() => {
        const query = pdfSearch.trim().toLocaleLowerCase();
        return PRINT_DOCUMENTS.filter((document) => document.fileName.toLocaleLowerCase().includes(query));
    }, [pdfSearch]);

    const pageCount = Math.max(1, Math.ceil(filteredPresets.length / PAGE_SIZE));
    const pageRows = filteredPresets.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
    const firstItem = filteredPresets.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0;
    const lastItem = Math.min(currentPage * PAGE_SIZE, filteredPresets.length);

    useEffect(() => setCurrentPage(1), [search]);
    useEffect(() => setCurrentPage((page) => Math.min(page, pageCount)), [pageCount]);

    const openCreate = () => {
        setEditing(null);
        const nextOrderNum = presets.reduce((highest, preset) => Math.max(highest, Number(preset.orderNum) || 0), 0) + 1;
        setForm({ ...EMPTY_FORM, orderNum: nextOrderNum });
        setPdfSearch('');
        setFormError('');
        setFormOpen(true);
    };

    const openEdit = (preset) => {
        const documents = Object.fromEntries(
            preset.documents.map((document) => [document.fileName, document.copies]),
        );
        setEditing(preset);
        setForm({ title: preset.title, documents, orderNum: preset.orderNum || '' });
        setPdfSearch('');
        setFormError('');
        setFormOpen(true);
    };

    const updateCopies = (fileName, copies) => {
        const boundedCopies = copies === ''
            ? ''
            : Math.min(MAX_PRINT_COPIES, Math.max(0, Math.trunc(Number(copies) || 0)));
        setForm((current) => ({
            ...current,
            documents: { ...current.documents, [fileName]: boundedCopies },
        }));
        setFormError('');
    };

    const toggleDocument = (fileName, selected) => {
        updateCopies(fileName, selected ? 1 : 0);
    };

    const savePreset = async (event) => {
        event.preventDefault();
        const documents = PRINT_DOCUMENTS
            .map(({ fileName }) => ({ fileName, copies: Number(form.documents[fileName]) || 0 }))
            .filter((document) => document.copies > 0);
        if (!form.title.trim()) {
            setFormError('សូមបញ្ចូលឈ្មោះចំណងជើង។');
            return;
        }
        if (!documents.length) {
            setFormError('សូមជ្រើសឯកសារ PDF យ៉ាងហោចណាស់មួយ។');
            return;
        }

        setSaving(true);
        setFormError('');
        try {
            const values = { title: form.title, documents, orderNum: form.orderNum };
            const saved = editing
                ? await updatePrintDocumentPreset(editing._id, values)
                : await createPrintDocumentPreset(values);
            setPresets((current) => editing
                ? current.map((preset) => preset._id === editing._id ? saved : preset)
                    .sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0))
                : [saved, ...current].sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0)));
            setMessage(`បាន${editing ? 'កែប្រែ' : 'បង្កើត'} "${saved.title}" ដោយជោគជ័យ។`);
            setFormOpen(false);
        } catch (requestError) {
            setFormError(requestError.message || 'មិនអាចរក្សាទុក Print preset បានទេ។');
        } finally {
            setSaving(false);
        }
    };

    const removePreset = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setPageError('');
        try {
            await deletePrintDocumentPreset(deleteTarget._id);
            setPresets((current) => current.filter((preset) => preset._id !== deleteTarget._id));
            setMessage(`បានលុប "${deleteTarget.title}" ដោយជោគជ័យ។`);
            setDeleteTarget(null);
        } catch (requestError) {
            setPageError(requestError.message || 'មិនអាចលុប Print preset បានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="flex items-center gap-2 text-2xl font-bold text-gray-800">
                            <FaFilePdf className="text-rose-600" /> Print Document
                        </h1>
                        <p className="mt-1 text-sm text-gray-500">បង្កើតបញ្ជីឯកសារ PDF និងចំនួនច្បាប់សម្រាប់ជ្រើសប្រើនៅទំព័រ Print Documents។</p>
                    </div>
                    <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-64 sm:flex-none">
                            <FaSearch className="shrink-0 text-gray-400" />
                            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ស្វែងរក ID ឬឈ្មោះ..." className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
                        </label>
                        {canPerform('create') && (
                            <button type="button" onClick={openCreate} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                                <FaPlus /> Create Print Set
                            </button>
                        )}
                    </div>
                </header>

                {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
                {pageError && <div role="alert" className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><span>{pageError}</span><button type="button" onClick={refresh} className="font-semibold underline">Try again</button></div>}

                <section className="mt-4 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                            <tr>
                                <th className="px-3 py-3">ID</th>
                                <th className="px-3 py-3">Order num</th>
                                <th className="px-3 py-3">Name</th>
                                <th className="px-3 py-3 text-center">PDF Files</th>
                                <th className="px-3 py-3 text-center">Total Copies</th>
                                <th className="px-3 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan="6" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && pageRows.map((preset) => (
                                <tr key={preset._id} className="hover:bg-gray-50">
                                    <td className="px-3 py-2 font-mono">{preset.presetId}</td>
                                    <td className="px-3 py-2">{preset.orderNum ?? '—'}</td>
                                    <td className="px-3 py-2 font-semibold">{preset.title}</td>
                                    <td className="px-3 py-2 text-center">{preset.documents.length}</td>
                                    <td className="px-3 py-2 text-center">{preset.documents.reduce((total, document) => total + document.copies, 0)}</td>
                                    <td className="px-3 py-2">
                                        <div className="flex justify-end gap-2">
                                            {canPerform('edit') && <button type="button" onClick={() => openEdit(preset)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${preset.title}`}><FaEdit /></button>}
                                            {canPerform('delete') && <button type="button" onClick={() => setDeleteTarget(preset)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100" aria-label={`Delete ${preset.title}`}><FaTrash /></button>}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && !pageRows.length && <tr><td colSpan="6" className="p-6 text-center text-gray-500">មិនទាន់មាន Print Set ទេ</td></tr>}
                        </tbody>
                    </table>
                </section>

                <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500">
                    <p>Total Print Sets: <span className="ml-2">{filteredPresets.length}</span></p>
                    <div className="flex items-center gap-3">
                        <p>{firstItem} - {lastItem} of {filteredPresets.length}</p>
                        <div className="flex items-center gap-1">
                            <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => page - 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Previous page"><MdKeyboardArrowLeft /></button>
                            <button type="button" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Next page"><MdKeyboardArrowRight /></button>
                        </div>
                    </div>
                </footer>
            </div>

            {formOpen && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="print-preset-title">
                    <form onSubmit={savePreset} className="flex max-h-[92vh] w-full max-w-5xl flex-col rounded-lg bg-white shadow-2xl">
                        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                            <h2 id="print-preset-title" className="text-lg font-bold text-gray-800">{editing ? 'Edit Print Set' : 'Create Print Set'}</h2>
                            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close"><FaTimes /></button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-y-auto p-5">
                            {formError && <p role="alert" className="mb-3 rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{formError}</p>}
                            <label className="mb-4 block max-w-xl">
                                <span className="mb-1.5 block text-xs font-semibold text-gray-700">Title <span className="text-red-500">*</span></span>
                                <input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} maxLength="120" required placeholder="ឧ. Contract Pack" className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500" />
                            </label>
                            <label className="mb-4 block max-w-xl">
                                <span className="mb-1.5 block text-xs font-semibold text-gray-700">Order num</span>
                                <input type="number" min="1" step="1" required value={form.orderNum} onChange={(event) => setForm((current) => ({ ...current, orderNum: event.target.value }))} readOnly={!editing} className="w-full rounded-[5px] border border-gray-200 bg-gray-50 px-3.5 py-2 text-sm outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                            </label>
                            <label className="mb-3 flex max-w-md items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2">
                                <FaSearch className="shrink-0 text-gray-400" />
                                <input value={pdfSearch} onChange={(event) => setPdfSearch(event.target.value)} placeholder="Filter PDF files..." className="min-w-0 flex-1 text-sm outline-none" />
                            </label>
                            <div className="overflow-auto rounded border border-gray-200">
                                <table className="min-w-full text-left text-sm">
                                    <thead className="sticky top-0 bg-slate-50 text-xs uppercase text-slate-600">
                                        <tr><th className="px-3 py-2">Select PDF</th><th className="px-3 py-2 text-right">Copies</th></tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {filteredDocuments.map((document) => {
                                            const copies = Number(form.documents[document.fileName]) || 0;
                                            return (
                                                <tr key={document.fileName} className="hover:bg-slate-50">
                                                    <td className="px-3 py-2">
                                                        <label className="flex cursor-pointer items-center gap-2">
                                                            <input type="checkbox" checked={copies > 0} onChange={(event) => toggleDocument(document.fileName, event.target.checked)} className="h-4 w-4 accent-blue-700" />
                                                            <FaFilePdf className="shrink-0 text-rose-500" />
                                                            <span className="break-all">{document.fileName}</span>
                                                        </label>
                                                    </td>
                                                    <td className="w-36 px-3 py-2">
                                                        <input type="number" min="0" max={MAX_PRINT_COPIES} step="1" value={form.documents[document.fileName] ?? 0} disabled={copies === 0} onChange={(event) => updateCopies(document.fileName, event.target.value)} aria-label={`Copies for ${document.fileName}`} className="w-full rounded border border-gray-300 px-2 py-1.5 text-right disabled:bg-gray-100" />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {!filteredDocuments.length && <tr><td colSpan="2" className="p-5 text-center text-sm text-gray-500">No matching PDF files</td></tr>}
                                    </tbody>
                                </table>
                            </div>
                            <p className="mt-2 text-xs text-gray-500">Selected PDFs: {PRINT_DOCUMENTS.filter((document) => Number(form.documents[document.fileName]) > 0).length} · Total copies: {PRINT_DOCUMENTS.reduce((total, document) => total + (Number(form.documents[document.fileName]) || 0), 0)}</p>
                        </div>
                        <footer className="flex shrink-0 justify-end gap-2 border-t border-gray-200 px-5 py-4">
                            <button type="button" onClick={() => setFormOpen(false)} disabled={saving} className="rounded border border-gray-300 px-5 py-2 text-sm text-gray-700 hover:bg-gray-50">Cancel</button>
                            {canPerform(editing ? 'edit' : 'create') && <button type="submit" disabled={saving} className="flex items-center gap-2 rounded bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"><FaSave />{saving ? 'Saving…' : 'Save Print Set'}</button>}
                        </footer>
                    </form>
                </div>
            )}

            {deleteTarget && (
                <div className="fixed inset-0 z-[130] flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-print-preset-title">
                    <div className="w-full max-w-md rounded-lg bg-white p-5 shadow-2xl">
                        <h2 id="delete-print-preset-title" className="text-lg font-bold text-gray-800">Delete Print Set</h2>
                        <p className="mt-2 text-sm text-gray-600">តើអ្នកប្រាកដថាចង់លុប <strong>{deleteTarget.title}</strong> មែនទេ?</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setDeleteTarget(null)} disabled={Boolean(deletingId)} className="rounded border border-gray-300 px-4 py-2 text-sm text-gray-700">Cancel</button>
                            {canPerform('delete') && <button type="button" onClick={removePreset} disabled={Boolean(deletingId)} className="rounded bg-rose-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{deletingId ? 'Deleting…' : 'Delete'}</button>}
                        </div>
                    </div>
                </div>
            )}
        </main>
    );
};

export default PrintDocumentPresets;
