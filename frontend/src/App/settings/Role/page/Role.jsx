import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { FaEdit, FaPlus, FaSearch, FaTrash, FaUserShield } from 'react-icons/fa';
import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import Route from '../../../../routes/Routes.json';
import { deleteRole, listRoles, updateRolePermissions } from '../../../../services/roles';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { getCurrentBrandId, isCurrentBrandRecord } from '../../../../utils/currentBrand';
import RolePermissionsModal from '../components/RolePermissionsModal';

const Role = () => {
    const canPerform = usePageActionPermissions(Route.settings.role);
    const currentBrandId = getCurrentBrandId();
    const navigate = useNavigate();
    const location = useLocation();
    const [roles, setRoles] = useState([]);
    const [search, setSearch] = useState('');
    const [currentPage, setCurrentPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [deletingId, setDeletingId] = useState('');
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [permissionTarget, setPermissionTarget] = useState(null);
    const [error, setError] = useState('');
    const [message, setMessage] = useState(location.state?.message || '');

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            setRoles(await listRoles({ includeAccountCounts: true, includeAllBrands: true, order: 'desc' }));
        } catch (requestError) {
            setError(requestError.message || 'Could not load Roles');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    useEffect(() => setCurrentPage(1), [search]);

    const filteredRoles = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return roles.filter((role) => !query || [
            role.roleId,
            role.brandId?.name,
            role.code,
            role.name,
            role.userLimit,
            role.description,
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [roles, search]);

    const pageSize = 10;
    const pageCount = Math.max(1, Math.ceil(filteredRoles.length / pageSize));
    const pageRows = filteredRoles.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const firstItem = filteredRoles.length ? (currentPage - 1) * pageSize + 1 : 0;
    const lastItem = Math.min(currentPage * pageSize, filteredRoles.length);

    useEffect(() => {
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [pageCount]);

    const handleDelete = async () => {
        if (!deleteTarget) return;
        setDeletingId(deleteTarget._id);
        setError('');
        setMessage('');
        try {
            await deleteRole(deleteTarget._id);
            setRoles((current) => current.filter((role) => role._id !== deleteTarget._id));
            setMessage(`បានលុប Role ${deleteTarget.roleId} ដោយជោគជ័យ។`);
            setDeleteTarget(null);
        } catch (requestError) {
            setError(requestError.message || 'មិនអាចលុប Role បានទេ។');
            setDeleteTarget(null);
        } finally {
            setDeletingId('');
        }
    };

    const handleSavePermissions = async (role, defaultPermissions) => {
        const updatedRole = await updateRolePermissions(role._id, defaultPermissions);
        setRoles((current) => current.map((item) => item._id === updatedRole._id ? updatedRole : item));
        setMessage(`Default Permissions saved for ${updatedRole.name}.`);
    };

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Role</h1>
                    <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                        <form
                            className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 sm:w-64 sm:flex-none"
                            onSubmit={(event) => event.preventDefault()}
                        >
                            <FaSearch className="shrink-0 text-gray-400" />
                            <input
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                                placeholder="Search role..."
                                className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                            />
                        </form>
                        {canPerform('create') && <button
                            type="button"
                            onClick={() => navigate(Route.settings.createRole)}
                            className="flex shrink-0 items-center justify-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                        >
                            <FaPlus /> Create Role
                        </button>}
                    </div>
                </header>

                {message && (
                    <div className="mt-3 shrink-0 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
                        {message}
                    </div>
                )}
                {error && (
                    <div className="mt-3 flex shrink-0 items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={refresh} className="shrink-0 font-semibold underline">Try again</button>
                    </div>
                )}

                <section className="mt-4 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
                    <table className="min-w-full whitespace-nowrap text-left text-xs">
                        <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                            <tr>
                                <th className="px-3 py-3">ID Role</th>
                                <th className="px-3 py-3">Order num</th>
                                <th className="px-3 py-3">Brand</th>
                                <th className="px-3 py-3">Code</th>
                                <th className="px-3 py-3">Role</th>
                                <th className="px-3 py-3">Users Allowed</th>
                                <th className="px-3 py-3 text-center">Accounts Used</th>
                                <th className="px-3 py-3">Description</th>
                                <th className="px-3 py-3 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                            {loading && <tr><td colSpan="9" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && !error && pageRows.map((role) => (
                                <tr key={role._id} className="hover:bg-gray-100">
                                    <td className="px-3 py-2 font-mono">{role.roleId}</td>
                                    <td className="px-3 py-2">{role.orderNum ?? '—'}</td>
                                    <td className="px-3 py-2">{role.brandId?.name || '—'}</td>
                                    <td className="px-3 py-2 font-mono">{role.code}</td>
                                    <td className="px-3 py-2 font-semibold">{role.name}</td>
                                    <td className="px-3 py-2">{role.userLimit}</td>
                                    <td className="px-3 py-2 text-center">{role.accountCount ?? '—'}</td>
                                    <td className="max-w-xs truncate px-3 py-2" title={role.description}>{role.description || '—'}</td>
                                    <td className="px-3 py-2">
                                        <div className="flex justify-end gap-2">
                                            {canPerform('permissions') && isCurrentBrandRecord(role, currentBrandId) && <button
                                                type="button"
                                                onClick={() => setPermissionTarget(role)}
                                                className="flex items-center gap-1.5 rounded border border-indigo-200 bg-indigo-50 px-2 py-2 text-xs text-indigo-700 hover:bg-indigo-100"
                                                aria-label={`Default Permissions for ${role.name}`}
                                                title="Default Permissions"
                                            >
                                                <FaUserShield /> Permissions
                                            </button>}
                                            {canPerform('edit') && isCurrentBrandRecord(role, currentBrandId) && <button
                                                type="button"
                                                onClick={() => navigate(Route.settings.editRole.replace(':roleId', encodeURIComponent(role._id)))}
                                                className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
                                                aria-label={`Edit ${role.name}`}
                                            >
                                                <FaEdit />
                                            </button>}
                                            {canPerform('delete') && isCurrentBrandRecord(role, currentBrandId) && <button
                                                type="button"
                                                onClick={() => setDeleteTarget(role)}
                                                disabled={Boolean(deletingId)}
                                                className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                                aria-label={`Delete ${role.name}`}
                                            >
                                                <FaTrash />
                                            </button>}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                            {!loading && !error && !filteredRoles.length && (
                                <tr><td colSpan="9" className="p-6 text-center text-gray-500">No Roles found</td></tr>
                            )}
                        </tbody>
                    </table>
                </section>

                <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500 select-none">
                    <p>Total Roles: <span className="ml-2">{filteredRoles.length}</span></p>
                    <div className="flex items-center gap-3">
                        <p>{firstItem} - {lastItem} of {filteredRoles.length}</p>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                disabled={currentPage <= 1}
                                onClick={() => setCurrentPage((page) => page - 1)}
                                className="cursor-pointer rounded-full p-1 text-2xl transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Previous page"
                            >
                                <MdKeyboardArrowLeft />
                            </button>
                            <button
                                type="button"
                                disabled={currentPage >= pageCount}
                                onClick={() => setCurrentPage((page) => page + 1)}
                                className="cursor-pointer rounded-full p-1 text-2xl transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                                aria-label="Next page"
                            >
                                <MdKeyboardArrowRight />
                            </button>
                        </div>
                    </div>
                </footer>
            </div>
            {deleteTarget && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="confirm-delete-role-title"
                >
                    <div className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <div className="flex items-start gap-3">
                            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-100 text-rose-700">
                                <FaTrash />
                            </span>
                            <div>
                                <h2 id="confirm-delete-role-title" className="text-lg font-bold text-gray-800">បញ្ជាក់ការលុប Role</h2>
                                <p className="mt-2 text-sm text-gray-600">
                                    តើអ្នកប្រាកដថាចង់លុប <strong>{deleteTarget.name}</strong> មែនទេ?
                                </p>
                                <p className="mt-1 text-xs text-gray-500">សកម្មភាពនេះមិនអាចត្រឡប់ក្រោយបានទេ។</p>
                            </div>
                        </div>
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(null)}
                                disabled={Boolean(deletingId)}
                                className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                            >
                                បោះបង់
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={Boolean(deletingId)}
                                className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {deletingId ? 'កំពុងលុប…' : 'លុប'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {permissionTarget && (
                <RolePermissionsModal
                    role={permissionTarget}
                    onClose={() => setPermissionTarget(null)}
                    onSave={handleSavePermissions}
                />
            )}
        </main>
    );
};

export default Role;
