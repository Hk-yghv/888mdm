import { useCallback, useEffect, useMemo, useState } from 'react';
import { listBrands } from '../../../services/brands';
import {
    createTeamMember,
    deleteTeamMember,
    listTeamMembers,
    updateTeamMember,
} from '../../../services/teamMembers';
import PaginationFooter from '../../components/PaginationFooter';
import ConfirmDeleteMember from '../components/ConfirmDeleteMember';
import MemberForm from '../components/MemberForm';
import MemberHeader from '../components/MemberHeader';
import MemberTable from '../components/MemberTable';
import { usePageActionPermissions } from '../../../utils/pageTabPermissions';

const EMPTY_MEMBER = {
    brandId: '',
    name: '',
    position: '',
    phoneNumber: '',
    username: '',
    description: '',
};
const DEFAULT_PAGE_SIZE = 10;

const Member = () => {
    const canPerform = usePageActionPermissions('/team/member/list');
    const [members, setMembers] = useState([]);
    const [brands, setBrands] = useState([]);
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
    const [form, setForm] = useState(EMPTY_MEMBER);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [memberRows, brandRows] = await Promise.all([listTeamMembers(), listBrands()]);
            setMembers(memberRows);
            setBrands(brandRows);
        } catch (requestError) {
            setError(requestError.message || 'Could not load team members');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { refresh(); }, [refresh]);
    useEffect(() => setCurrentPage(1), [itemsPerPage, search]);

    const filteredMembers = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return members.filter((member) => (
            !query || [
                member.memberId,
                member.brandId?.name,
                member.name,
                member.position,
                member.phoneNumber,
                member.username,
                member.description,
            ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query))
        ));
    }, [members, search]);

    const pageCount = Math.max(1, Math.ceil(filteredMembers.length / itemsPerPage));
    const pageRows = filteredMembers.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const openCreate = () => {
        setEditing(null);
        setForm(EMPTY_MEMBER);
        setFormError('');
        setError('');
        setMessage('');
        setFormOpen(true);
    };

    const openEdit = (member) => {
        setEditing(member);
        setForm({
            brandId: member.brandId?._id || member.brandId || '',
            name: member.name || '',
            position: member.position || '',
            phoneNumber: member.phoneNumber || '',
            username: member.username || '',
            description: member.description || '',
        });
        setFormError('');
        setError('');
        setMessage('');
        setFormOpen(true);
    };

    const updateField = (field) => (event) => {
        setForm((current) => ({ ...current, [field]: event.target.value }));
        setFormError('');
    };

    const saveMember = async (event) => {
        event.preventDefault();
        const values = {
            brandId: form.brandId,
            name: form.name.trim(),
            position: form.position.trim(),
            phoneNumber: form.phoneNumber.trim(),
            username: form.username.trim(),
            description: form.description.trim(),
        };
        if (!values.brandId || !values.name || !values.position || !values.phoneNumber || !values.username) {
            setFormError('Please select a Brand and complete Name, Position, Phone Number, and Username.');
            return;
        }

        setSaving(true);
        setFormError('');
        try {
            if (editing) await updateTeamMember(editing._id, values);
            else await createTeamMember(values);
            setFormOpen(false);
            setMessage(editing ? 'Team Member updated successfully.' : 'Team Member created successfully.');
            await refresh();
        } catch (requestError) {
            setFormError(requestError.message || 'Could not save Team Member.');
        } finally {
            setSaving(false);
        }
    };

    const deleteMember = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setError('');
        try {
            await deleteTeamMember(deleteTarget._id);
            setMessage(`Deleted ${deleteTarget.memberId} — ${deleteTarget.name}.`);
            setDeleteTarget(null);
            await refresh();
        } catch (requestError) {
            setError(requestError.message || 'Could not delete Team Member.');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <MemberHeader
                    search={search}
                    message={message}
                    error={formOpen ? '' : error}
                    canCreate={canPerform('create')}
                    onSearchChange={(event) => setSearch(event.target.value)}
                    onCreate={openCreate}
                    onRetry={refresh}
                />
                <MemberTable
                    loading={loading}
                    error={error}
                    rows={pageRows}
                    deletingId={deletingId}
                    canEdit={canPerform('edit')}
                    canDelete={canPerform('delete')}
                    onEdit={openEdit}
                    onDelete={setDeleteTarget}
                />
                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total Members:"
                    onItemsPerPageChange={setItemsPerPage}
                    onPageChange={setCurrentPage}
                    totalCount={filteredMembers.length}
                />
            </div>
            {formOpen && (
                <MemberForm
                    brands={brands}
                    editing={editing}
                    form={form}
                    formError={formError}
                    saving={saving}
                    canSave={canPerform(editing ? 'edit' : 'create')}
                    onClose={() => setFormOpen(false)}
                    onFieldChange={updateField}
                    onBrandChange={(brandId) => {
                        setForm((current) => ({ ...current, brandId }));
                        setFormError('');
                    }}
                    onSubmit={saveMember}
                />
            )}
            {deleteTarget && (
                <ConfirmDeleteMember
                    member={deleteTarget}
                    deleting={Boolean(deletingId)}
                    onCancel={() => setDeleteTarget(null)}
                    onConfirm={deleteMember}
                />
            )}
        </main>
    );
};

export default Member;
