import { FaEdit, FaTrash } from 'react-icons/fa';
import { formatCreatedAt, formatIsoDate, isDayOffLocked } from '../../../utils/dayOffDates';

const DayOffTable = ({ loading, error, rows, today, deletingId, canEdit, canDelete, onEdit, onDelete }) => (
    <section className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
        <table className="min-w-full whitespace-nowrap text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                <tr>
                    <th className="px-3 py-3">ID</th>
                    <th className="px-3 py-3">Create At</th>
                    <th className="px-3 py-3">Name</th>
                    <th className="px-3 py-3">Day Off</th>
                    <th className="px-3 py-3">From / Date</th>
                    <th className="px-3 py-3">To</th>
                    <th className="px-3 py-3">Reason</th>
                    <th className="px-3 py-3 text-right">Actions</th>
                </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {loading && <tr><td colSpan={8} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                {!loading && error && <tr><td colSpan={8} role="alert" className="p-6 text-center text-red-600">Could not load Day Off records.</td></tr>}
                {!loading && !error && !rows.length && <tr><td colSpan={8} className="p-6 text-center text-gray-500">No Day Off records found</td></tr>}
                {!loading && !error && rows.map((dayOff) => (
                    <tr key={dayOff._id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono">{dayOff.dayOffId}</td>
                        <td className="px-3 py-2">{formatCreatedAt(dayOff.createdAt)}</td>
                        <td className="px-3 py-2 font-semibold">{dayOff.memberName || dayOff.teamMemberId?.name || '—'}</td>
                        <td className="px-3 py-2">{dayOff.days} {dayOff.days === 1 ? 'day' : 'days'}</td>
                        <td className="px-3 py-2">{formatIsoDate(dayOff.fromDate)}</td>
                        <td className="px-3 py-2">{dayOff.days > 1 ? formatIsoDate(dayOff.toDate) : '—'}</td>
                        <td className="max-w-md whitespace-normal break-words px-3 py-2">{dayOff.reason}</td>
                        <td className="px-3 py-2">
                            {!isDayOffLocked(dayOff.fromDate, today) && (
                                <div className="flex justify-end gap-2">
                                    {canEdit && <button type="button" onClick={() => onEdit(dayOff)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${dayOff.dayOffId}`}><FaEdit /></button>}
                                    {canDelete && <button type="button" onClick={() => onDelete(dayOff)} disabled={Boolean(deletingId)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50" aria-label={`Delete ${dayOff.dayOffId}`}><FaTrash /></button>}
                                </div>
                            )}
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    </section>
);

export default DayOffTable;
