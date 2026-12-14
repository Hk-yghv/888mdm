import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { FaArrowLeft, FaEdit, FaPlus, FaTrash } from 'react-icons/fa';
import DateFilterDropdown from '../components/DateFilterDropdown';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import Route from '../../routes/Routes.json';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import {
    createEventDetail,
    createEventRecord,
    deleteEventDetail,
    deleteEventRecord,
    getEventRecord,
    listEventRecords,
    updateEventDetail,
    updateEventRecord,
} from '../../services/eventRecords';

const ROUTE = Route.dataManagement.eventManagement;
const INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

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

function getCurrentMonthRange() {
    const [year, month] = getToday().split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return {
        fromDate: `${year}-${String(month).padStart(2, '0')}-01`,
        toDate: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    };
}

function formatDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '—';
}

function formatTimeRange(detail) {
    return detail.endTime ? `${detail.startTime} - ${detail.endTime}` : detail.startTime;
}

function emptyRecordForm(date = getToday()) {
    return { date, title: '' };
}

function emptyDetailForm() {
    return {
        startTime: '',
        endTime: '',
        title: '',
        process: '',
        completion: '',
    };
}

function RecordForm({ form, setForm, onSubmit, onCancel, saving, error, submitLabel }) {
    return (
        <form onSubmit={onSubmit} className="w-full max-w-lg rounded-xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">{submitLabel}</h2>
            <div className="mt-4 grid gap-4">
                <label className="text-sm font-medium text-slate-700">
                    Event Date
                    <CustomDatePicker
                        value={form.date}
                        onChange={(value) => setForm((current) => ({ ...current, date: value }))}
                        valueFormat="iso"
                        ariaLabel="Event date"
                        className="mt-1"
                    />
                </label>
                <label className="text-sm font-medium text-slate-700">
                    Event Title
                    <input
                        type="text"
                        required
                        maxLength={2000}
                        value={form.title}
                        onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
            </div>
            {error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={saving} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                    {saving ? 'Saving…' : submitLabel}
                </button>
            </div>
        </form>
    );
}

function DetailForm({ form, setForm, onSubmit, onCancel, saving, error, submitLabel }) {
    return (
        <form onSubmit={onSubmit} className="w-full max-w-3xl rounded-xl bg-white p-5 shadow-2xl">
            <h2 className="text-lg font-bold text-slate-900">{submitLabel}</h2>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
                <label className="text-sm font-medium text-slate-700">
                    From Time
                    <input
                        type="time"
                        required
                        value={form.startTime}
                        onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="text-sm font-medium text-slate-700">
                    To Time (optional)
                    <input
                        type="time"
                        value={form.endTime}
                        min={form.startTime}
                        onChange={(event) => setForm((current) => ({ ...current, endTime: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="text-sm font-medium text-slate-700 md:col-span-2">
                    Event Title
                    <input
                        type="text"
                        required
                        maxLength={2000}
                        value={form.title}
                        onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="text-sm font-medium text-slate-700">
                    Event Process
                    <textarea
                        required
                        rows={4}
                        maxLength={2000}
                        value={form.process}
                        onChange={(event) => setForm((current) => ({ ...current, process: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
                <label className="text-sm font-medium text-slate-700">
                    Event Completion
                    <textarea
                        required
                        rows={4}
                        maxLength={2000}
                        value={form.completion}
                        onChange={(event) => setForm((current) => ({ ...current, completion: event.target.value }))}
                        className={INPUT_CLASS}
                    />
                </label>
            </div>
            {error && <p role="alert" className="mt-4 rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            <div className="mt-5 flex justify-end gap-2">
                <button type="button" onClick={onCancel} disabled={saving} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                    Cancel
                </button>
                <button type="submit" disabled={saving} className="rounded-md bg-blue-900 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                    {saving ? 'Saving…' : submitLabel}
                </button>
            </div>
        </form>
    );
}

export default function EventManagement() {
    const navigate = useNavigate();
    const { recordId } = useParams();
    const canPerform = usePageActionPermissions(ROUTE);
    const [initialRange] = useState(getCurrentMonthRange);
    const [fromDate, setFromDate] = useState(initialRange.fromDate);
    const [toDate, setToDate] = useState(initialRange.toDate);
    const [records, setRecords] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');
    const [recordCreateOpen, setRecordCreateOpen] = useState(false);
    const [recordForm, setRecordForm] = useState(emptyRecordForm);
    const [editingRecord, setEditingRecord] = useState(null);
    const [deletingRecord, setDeletingRecord] = useState(null);
    const [detailCreateOpen, setDetailCreateOpen] = useState(false);
    const [detailForm, setDetailForm] = useState(emptyDetailForm);
    const [editingDetail, setEditingDetail] = useState(null);
    const [deletingDetail, setDeletingDetail] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formError, setFormError] = useState('');

    const loadRecords = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const result = recordId
                ? [await getEventRecord(recordId)]
                : await listEventRecords({ fromDate, toDate });
            setRecords(result);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Event Records');
        } finally {
            setLoading(false);
        }
    }, [fromDate, recordId, toDate]);

    useEffect(() => {
        loadRecords();
    }, [loadRecords]);

    const dateGroups = useMemo(() => {
        const groups = new Map();
        records.forEach((record) => {
            const group = groups.get(record.date) || { date: record.date, records: [] };
            group.records.push(record);
            groups.set(record.date, group);
        });
        return [...groups.values()].sort((left, right) => right.date.localeCompare(left.date));
    }, [records]);

    const selectedRecord = recordId ? records[0] : null;
    const details = selectedRecord?.details || [];

    const handleRecordCreate = async (event) => {
        event.preventDefault();
        if (saving) return;
        setSaving(true);
        setFormError('');
        try {
            await createEventRecord(recordForm);
            setRecordCreateOpen(false);
            setRecordForm(emptyRecordForm());
            setSuccessMessage('Event created successfully.');
            await loadRecords();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not create this Event');
        } finally {
            setSaving(false);
        }
    };

    const handleRecordUpdate = async (event) => {
        event.preventDefault();
        if (!editingRecord || saving) return;
        setSaving(true);
        setFormError('');
        try {
            await updateEventRecord(editingRecord._id, recordForm);
            setEditingRecord(null);
            setRecordForm(emptyRecordForm());
            setSuccessMessage('Event updated successfully.');
            await loadRecords();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not update this Event');
        } finally {
            setSaving(false);
        }
    };

    const confirmDeleteRecord = async () => {
        if (!deletingRecord || saving) return;
        setSaving(true);
        setError('');
        try {
            await deleteEventRecord(deletingRecord._id);
            setDeletingRecord(null);
            setSuccessMessage('Event deleted successfully.');
            if (recordId) navigate(ROUTE);
            else await loadRecords();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete this Event');
        } finally {
            setSaving(false);
        }
    };

    const openRecordEdit = (record) => {
        setEditingRecord(record);
        setRecordForm({ date: record.date, title: record.title });
        setFormError('');
    };

    const handleDetailCreate = async (event) => {
        event.preventDefault();
        if (!selectedRecord || saving) return;
        setSaving(true);
        setFormError('');
        try {
            await createEventDetail(selectedRecord._id, detailForm);
            setDetailCreateOpen(false);
            setDetailForm(emptyDetailForm());
            setSuccessMessage('Event Detail created successfully.');
            await loadRecords();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not create this Event Detail');
        } finally {
            setSaving(false);
        }
    };

    const handleDetailUpdate = async (event) => {
        event.preventDefault();
        if (!selectedRecord || !editingDetail || saving) return;
        setSaving(true);
        setFormError('');
        try {
            await updateEventDetail(selectedRecord._id, editingDetail._id, detailForm);
            setEditingDetail(null);
            setDetailForm(emptyDetailForm());
            setSuccessMessage('Event Detail updated successfully.');
            await loadRecords();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not update this Event Detail');
        } finally {
            setSaving(false);
        }
    };

    const confirmDeleteDetail = async () => {
        if (!selectedRecord || !deletingDetail || saving) return;
        setSaving(true);
        setError('');
        try {
            await deleteEventDetail(selectedRecord._id, deletingDetail._id);
            setDeletingDetail(null);
            setSuccessMessage('Event Detail deleted successfully.');
            await loadRecords();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete this Event Detail');
        } finally {
            setSaving(false);
        }
    };

    const openDetailEdit = (detail) => {
        setEditingDetail(detail);
        setDetailForm({
            startTime: detail.startTime,
            endTime: detail.endTime || '',
            title: detail.title,
            process: detail.process,
            completion: detail.completion,
        });
        setFormError('');
    };

    const handleDateFilter = ({ start, end }) => {
        const toDateKey = (date) => {
            if (!date) return '';
            return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        };
        setFromDate(toDateKey(start));
        setToDate(toDateKey(end));
    };

    if (!canPerform('read')) {
        return <main className="p-6"><p role="alert" className="rounded border border-amber-200 bg-amber-50 p-4 text-amber-900">You do not have permission to view Event Management.</p></main>;
    }

    const isDateRangeValid = !fromDate || !toDate || fromDate <= toDate;

    return (
        <main className="min-w-0 flex-1 space-y-5 p-4 md:p-6">
            <header className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    {recordId && (
                        <button type="button" onClick={() => navigate(ROUTE)} className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
                            <FaArrowLeft /> Back to Event Management
                        </button>
                    )}
                    <h1 className="text-2xl font-bold text-slate-900">
                        {recordId ? `Event Details · ${selectedRecord ? formatDate(selectedRecord.date) : ''}` : 'Event Management'}
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {recordId ? selectedRecord?.title || 'Event details' : 'Create Event Titles and review them by date.'}
                    </p>
                </div>
                {recordId ? (
                    <div className="flex flex-wrap gap-2">
                        {canPerform('create') && (
                            <button
                                type="button"
                                onClick={() => {
                                    setDetailForm(emptyDetailForm());
                                    setFormError('');
                                    setDetailCreateOpen(true);
                                }}
                                className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-900 px-4 text-sm font-semibold text-white hover:bg-blue-800"
                            >
                                <FaPlus /> Create Detail
                            </button>
                        )}
                        {selectedRecord && canPerform('edit') && (
                            <button type="button" onClick={() => openRecordEdit(selectedRecord)} className="inline-flex h-10 items-center gap-2 rounded-md border border-blue-200 px-4 text-sm font-semibold text-blue-800 hover:bg-blue-50">
                                <FaEdit /> Edit Event
                            </button>
                        )}
                        {selectedRecord && canPerform('delete') && (
                            <button type="button" onClick={() => setDeletingRecord(selectedRecord)} className="inline-flex h-10 items-center gap-2 rounded-md border border-rose-200 px-4 text-sm font-semibold text-rose-700 hover:bg-rose-50">
                                <FaTrash /> Delete Event
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="flex flex-wrap items-end gap-3">
                        {canPerform('create') && (
                            <button
                                type="button"
                                onClick={() => {
                                    setRecordForm(emptyRecordForm());
                                    setFormError('');
                                    setRecordCreateOpen(true);
                                }}
                                className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-900 px-4 text-sm font-semibold text-white hover:bg-blue-800"
                            >
                                <FaPlus /> Create
                            </button>
                        )}
                        <div className="text-xs font-semibold text-slate-700">
                            <p>Event date range</p>
                            <DateFilterDropdown align="right" initialRange={initialRange} onFilter={handleDateFilter} />
                        </div>
                    </div>
                )}
            </header>

            {error && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
            {successMessage && <p role="status" className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{successMessage}</p>}
            {!isDateRangeValid && <p role="alert" className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">The From date must be on or before the To date.</p>}

            {recordId ? (
                <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {loading ? (
                        <p className="rounded border border-slate-200 bg-white p-6 text-center text-slate-500 md:col-span-full">Loading Event Details…</p>
                    ) : details.map((detail) => (
                        <article key={detail._id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">{formatTimeRange(detail)}</p>
                                    <h2 className="mt-1 text-lg font-bold text-slate-900">{detail.title}</h2>
                                </div>
                                <div className="flex gap-2">
                                    {canPerform('edit') && (
                                        <button type="button" onClick={() => openDetailEdit(detail)} aria-label={`Edit ${detail.title}`} className="rounded border border-blue-200 p-2 text-blue-800 hover:bg-blue-50">
                                            <FaEdit />
                                        </button>
                                    )}
                                    {canPerform('delete') && (
                                        <button type="button" onClick={() => setDeletingDetail(detail)} aria-label={`Delete ${detail.title}`} className="rounded border border-rose-200 p-2 text-rose-700 hover:bg-rose-50">
                                            <FaTrash />
                                        </button>
                                    )}
                                </div>
                            </div>
                            <dl className="mt-4 space-y-4 text-sm">
                                <div>
                                    <dt className="font-semibold text-slate-600">Event Process</dt>
                                    <dd className="mt-1 whitespace-pre-wrap text-slate-800">{detail.process}</dd>
                                </div>
                                <div>
                                    <dt className="font-semibold text-slate-600">Event Completion</dt>
                                    <dd className="mt-1 whitespace-pre-wrap text-slate-800">{detail.completion}</dd>
                                </div>
                            </dl>
                        </article>
                    ))}
                    {!loading && details.length === 0 && (
                        <p className="rounded border border-slate-200 bg-white p-6 text-center text-slate-500 md:col-span-full">No Event Details found.</p>
                    )}
                </section>
            ) : (
                <section className="overflow-x-auto rounded-lg border border-slate-300 bg-white shadow-sm">
                    <table className="min-w-[750px] w-full text-left text-sm">
                        <thead className="bg-[#f7deb0] text-slate-900">
                            <tr>
                                <th className="border border-black px-3 py-3 text-center">Date</th>
                                <th className="border border-black px-3 py-3">Event Title</th>
                                <th className="border border-black px-3 py-3 text-center">Total Events</th>
                                <th className="border border-black px-3 py-3 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={4} className="p-6 text-center text-slate-500">Loading Events…</td></tr>
                            ) : dateGroups.flatMap((group) => group.records.map((record, index) => (
                                <tr key={record._id} className="hover:bg-amber-50">
                                    {index === 0 && (
                                        <td rowSpan={group.records.length} className="border border-black px-3 py-3 text-center align-middle">
                                            {formatDate(group.date)}
                                        </td>
                                    )}
                                    <td className="border border-black px-3 py-3">{record.title}</td>
                                    <td className="border border-black px-3 py-3 text-center">{record.details?.length || 0}</td>
                                    <td className="border border-black px-3 py-3 text-center">
                                        <div className="flex justify-center gap-2">
                                            <button type="button" onClick={() => navigate(Route.dataManagement.eventDetail.replace(':recordId', encodeURIComponent(record._id)))} className="rounded border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50">
                                                Detail
                                            </button>
                                            {canPerform('edit') && (
                                                <button type="button" onClick={() => openRecordEdit(record)} className="rounded border border-blue-200 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-50">
                                                    Edit
                                                </button>
                                            )}
                                            {canPerform('delete') && (
                                                <button type="button" onClick={() => setDeletingRecord(record)} className="rounded border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">
                                                    Delete
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            )))}
                            {!loading && dateGroups.length === 0 && (
                                <tr><td colSpan={4} className="p-6 text-center text-slate-500">No Events found.</td></tr>
                            )}
                        </tbody>
                    </table>
                </section>
            )}

            {(recordCreateOpen || editingRecord) && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4">
                    <RecordForm
                        form={recordForm}
                        setForm={setRecordForm}
                        onSubmit={editingRecord ? handleRecordUpdate : handleRecordCreate}
                        onCancel={() => {
                            setRecordCreateOpen(false);
                            setEditingRecord(null);
                            setRecordForm(emptyRecordForm());
                            setFormError('');
                        }}
                        saving={saving}
                        error={formError}
                        submitLabel={editingRecord ? 'Save Changes' : 'Create Event'}
                    />
                </div>
            )}

            {(detailCreateOpen || editingDetail) && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/50 p-4">
                    <DetailForm
                        form={detailForm}
                        setForm={setDetailForm}
                        onSubmit={editingDetail ? handleDetailUpdate : handleDetailCreate}
                        onCancel={() => {
                            setDetailCreateOpen(false);
                            setEditingDetail(null);
                            setDetailForm(emptyDetailForm());
                            setFormError('');
                        }}
                        saving={saving}
                        error={formError}
                        submitLabel={editingDetail ? 'Save Changes' : 'Create Detail'}
                    />
                </div>
            )}

            {(deletingRecord || deletingDetail) && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true">
                    <section className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
                        <h2 className="text-lg font-bold text-slate-900">Delete {deletingRecord ? 'Event' : 'Event Detail'}</h2>
                        <p className="mt-2 text-sm text-slate-600">This cannot be undone.</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => {
                                setDeletingRecord(null);
                                setDeletingDetail(null);
                            }} disabled={saving} className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50">
                                Cancel
                            </button>
                            <button type="button" onClick={deletingRecord ? confirmDeleteRecord : confirmDeleteDetail} disabled={saving} className="rounded-md bg-rose-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                                {saving ? 'Deleting…' : 'Delete'}
                            </button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}
