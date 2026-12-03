import { FaEdit, FaTrash } from 'react-icons/fa';

const MemberTable = ({ loading, error, rows, deletingId, canEdit, canDelete, onEdit, onDelete }) => (
    <section className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full whitespace-nowrap text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                <tr>
                    <th className="px-3 py-3">ID</th>
                    <th className="px-3 py-3">Brand</th>
                    <th className="px-3 py-3">Name</th>
                    <th className="px-3 py-3">Position</th>
                    <th className="px-3 py-3">Phone Number</th>
                    <th className="px-3 py-3">Username</th>
                    <th className="px-3 py-3">Description</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {loading && <tr><td colSpan={8} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                {!loading && error && <tr><td colSpan={8} role="alert" className="p-6 text-center text-red-600">Could not load team members.</td></tr>}
                {!loading && !error && !rows.length && <tr><td colSpan={8} className="p-6 text-center text-gray-500">No team members found</td></tr>}
                {!loading && !error && rows.map((member) => (
                    <tr key={member._id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono">{member.memberId}</td>
                        <td className="px-3 py-2">{member.brandId?.name || '—'}</td>
                        <td className="px-3 py-2 font-semibold">{member.name}</td>
                        <td className="px-3 py-2">{member.position}</td>
                        <td className="px-3 py-2">{member.phoneNumber}</td>
                        <td className="px-3 py-2">{member.username}</td>
                        <td className="max-w-md whitespace-normal break-words px-3 py-2">{member.description || '—'}</td>
                        <td className="px-3 py-2">
                            <div className="flex justify-end gap-2">
                                {canEdit && <button type="button" onClick={() => onEdit(member)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${member.name}`}><FaEdit /></button>}
                                {canDelete && <button type="button" onClick={() => onDelete(member)} disabled={Boolean(deletingId)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50" aria-label={`Delete ${member.name}`}><FaTrash /></button>}
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    </section>
);

export default MemberTable;
