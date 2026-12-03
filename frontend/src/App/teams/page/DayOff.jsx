import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    createTeamDayOff,
    deleteTeamDayOff,
    listTeamDayOffs,
    updateTeamDayOff,
} from '../../../services/teamDayOffs';
import { listTeamMembers } from '../../../services/teamMembers';
import { addDaysToIsoDate, getLocalIsoDate } from '../../../utils/dayOffDates';
import PaginationFooter from '../../components/PaginationFooter';
import ConfirmDeleteDayOff from '../components/ConfirmDeleteDayOff';
import DayOffForm from '../components/DayOffForm';
import DayOffHeader from '../components/DayOffHeader';
import DayOffTable from '../components/DayOffTable';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';

const EMPTY_DAY_OFF = {
    teamMemberId: '',
    days: '1',
    fromDate: '',
    reason: '',
};
const DEFAULT_PAGE_SIZE = 10;

const DayOff = () => {
    const canPerform = usePageActionPermissions('/team/dayoff/list');
    const [dayOffs, setDayOffs] = useState([]);
    const [members, setMembers] = useState([]);
    const [today, setToday] = useState(() => getLocalIsoDate());
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(DEFAULT_PAGE_SIZE);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [formError, setFormError] = useState('');
    const [form, setForm] = useState(EMPTY_DAY_OFF);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [dayOffRows, memberRows] = await Promise.all([listTeamDayOffs(), listTeamMembers()]);
            setDayOffs(dayOffRows);
            setMembers(memberRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load Day Off records');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [itemsPerPage, search]);
    useEffect(() => {
        const timer = window.setInterval(() => setToday(getLocalIsoDate()), 60_000);
        return () => window.clearInterval(timer);
    }, []);

    const filteredDayOffs = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return dayOffs.filter((dayOff) => (
            !query || [
                dayOff.dayOffId,
                dayOff.createdAt,
                dayOff.memberName,
                dayOff.teamMemberId?.name,
                dayOff.days,
                dayOff.fromDate,
                dayOff.toDate,
                dayOff.reason,
            ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query))
        ));
    }, [dayOffs, search]);

    const pageCount = Math.max(1, Math.ceil(filteredDayOffs.length / itemsPerPage));
    const pageRows = filteredDayOffs.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_DAY_OFF);
        setFormError('');
        setError('');
        setMessage('');
        setFormOpen(true);
    };

    const openEdit = (dayOff) => {
        setEditing(dayOff);
        setForm({
            teamMemberId: dayOff.teamMemberId?._id || dayOff.teamMemberId || '',
            days: String(dayOff.days || 1),
            fromDate: dayOff.fromDate || '',
            reason: dayOff.reason || '',
        });
        setFormError('');
        setError('');
        setMessage('');
        setFormOpen(true);
    };

    const updateField = (field) => (change) => {
        const value = typeof change === 'string' ? change : change.target.value;
        setForm((current) => ({ ...current, [field]: value }));
        setFormError('');
    };

    const saveDayOff = async (event) => {
        event.preventDefault();
        const days = Number(form.days);
        if (!form.teamMemberId || !Number.isSafeInteger(days) || days < 1 || !form.fromDate || !form.reason.trim()) {
            setFormError('Please select a Name and complete Day Off count, date, and Reason.');
            return;
        }
        const toDate = addDaysToIsoDate(form.fromDate, days);
        if (!toDate) {
            setFormError('Please select a valid start date and day count.');
            return;
        }

        setSaving(true);
        setFormError('');
        try {
            const values = {
                teamMemberId: form.teamMemberId,
                days,
                fromDate: form.fromDate,
                toDate,
                reason: form.reason.trim(),
            };
            if (editing) await updateTeamDayOff(editing._id, values);
            else await createTeamDayOff(values);
            setFormOpen(false);
            setMessage(editing ? 'Day Off updated successfully.' : 'Day Off created successfully.');
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not save Day Off record.');
        } finally {
            setSaving(false);
        }
    };

    const deleteDayOff = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setError('');
        try {
            await deleteTeamDayOff(deleteTarget._id);
            setMessage(`Deleted ${deleteTarget.dayOffId}.`);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete Day Off record.');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <DayOffHeader
                    search={search}
                    message={message}
                    error={formOpen ? '' : error}
                    canCreate={canPerform('create')}
                    onSearchChange={(event) => setSearch(event.target.value)}
                    onCreate={openCreate}
                    onRetry={refresh}
                />
                <DayOffTable
                    loading={loading}
                    error={error}
                    rows={pageRows}
                    today={today}
                    deletingId={deletingId}
                    canEdit={canPerform('edit')}
                    canDelete={canPerform('delete')}
                    onEdit={openEdit}
                    onDelete={setDeleteTarget}
                />
                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total Day Off:"
                    onItemsPerPageChange={setItemsPerPage}
                    onPageChange={setCurrentPage}
                    totalCount={filteredDayOffs.length}
                />
            </div>
            {formOpen && (
                <DayOffForm
                    members={members}
                    editing={editing}
                    form={form}
                    formError={formError}
                    saving={saving}
                    canSave={canPerform(editing ? 'edit' : 'create')}
                    onClose={() => setFormOpen(false)}
                    onFieldChange={updateField}
                    onMemberChange={(teamMemberId) => {
                        setForm((current) => ({ ...current, teamMemberId }));
                        setFormError('');
                    }}
                    onSubmit={saveDayOff}
                />
            )}
            {deleteTarget && (
                <ConfirmDeleteDayOff
                    dayOff={deleteTarget}
                    deleting={Boolean(deletingId)}
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={deleteDayOff}
                />
            )}
        </main>
    );
};

export default DayOff;
