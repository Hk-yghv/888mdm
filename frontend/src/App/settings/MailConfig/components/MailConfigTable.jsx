import { useEffect, useRef, useState } from 'react';
import { FaEdit, FaHistory, FaTrashAlt } from 'react-icons/fa';
import { MdMoreVert } from 'react-icons/md';

function MailConfigActions({
    config,
    canEdit,
    canDelete,
    canViewHistory,
    onEdit,
    onDelete,
    onHistory,
    onEditHistory,
}) {
    const [open, setOpen] = useState(false);
    const menuRef = useRef(null);
    const isInUse = config.attachedDeviceCount > 0 || config.status === 'Active';
    const hasActions = canEdit || canDelete || canViewHistory;

    useEffect(() => {
        if (!open) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!menuRef.current?.contains(event.target)) setOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        return () => document.removeEventListener('mousedown', closeOnOutsideClick);
    }, [open]);

    const run = (callback) => {
        setOpen(false);
        callback(config);
    };

    return (
        <div className="flex items-center justify-end gap-1">
            {canViewHistory && <button
                type="button"
                onClick={() => onEditHistory(config)}
                aria-label={`Edit history for ${config.configId}`}
                title="Edit History"
                className="rounded p-2 text-blue-700 hover:bg-blue-50"
            ><FaHistory /></button>}
            {hasActions && <div ref={menuRef} className="relative">
                <button
                    type="button"
                    onClick={() => setOpen((value) => !value)}
                    aria-label={`Actions for ${config.configId}`}
                    aria-expanded={open}
                    className="rounded p-2 text-gray-600 hover:bg-gray-100"
                ><MdMoreVert /></button>
                {open && (
                    <div role="menu" className="absolute right-0 top-full z-30 min-w-44 rounded-lg border border-gray-200 bg-white p-1 shadow-lg">
                        {canEdit && <button type="button" role="menuitem" onClick={() => run(onEdit)} className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-blue-50">
                            <FaEdit className="text-blue-700" /> Edit
                        </button>}
                        {canViewHistory && <button type="button" role="menuitem" onClick={() => run(onHistory)} className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm hover:bg-blue-50">
                            <FaHistory className="text-blue-700" /> History Device
                        </button>}
                        {canDelete && <button
                            type="button"
                            role="menuitem"
                            disabled={isInUse}
                            title={isInUse ? 'Remove or unenrole the connected device before deleting this config.' : undefined}
                            onClick={() => run(onDelete)}
                            className="flex w-full items-center gap-2 rounded px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-40"
                        ><FaTrashAlt /> Delete</button>}
                    </div>
                )}
            </div>}
        </div>
    );
}

function maskedValue(isConfigured) {
    return isConfigured ? <span aria-label="Stored value">••••••••</span> : '—';
}

export default function MailConfigTable({
    type,
    rows,
    loading,
    error,
    canEdit,
    canDelete,
    canViewHistory,
    onEdit,
    onDelete,
    onHistory,
    onEditHistory,
}) {
    return (
        <div className="mt-4 min-h-0 flex-1 overflow-auto rounded border border-gray-200 bg-white shadow-sm">
            <table className="min-w-[1900px] w-full border-collapse text-left text-xs">
                <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700">
                    <tr>
                        <th className="px-3 py-3">ID Auto Create</th>
                        <th className="px-3 py-3">Order num</th>
                        <th className="px-3 py-3 text-center">Status</th>
                        <th className="px-3 py-3">Name</th>
                        <th className="px-3 py-3">{type}</th>
                        <th className="px-3 py-3">Old Password</th>
                        <th className="px-3 py-3">New Password</th>
                        <th className="px-3 py-3">Phone number</th>
                        <th className="px-3 py-3">Two Factor</th>
                        <th className="px-3 py-3">Pin</th>
                        <th className="px-3 py-3">Description</th>
                        <th className="px-3 py-3">Create At</th>
                        <th className="px-3 py-3">Create By</th>
                        <th className="px-3 py-3 text-center">Connected Devices</th>
                        <th className="px-3 py-3 text-center">Devices Ever Connected</th>
                        <th className="px-3 py-3 text-right">Actions</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-800">
                    {loading && <tr><td colSpan={16} className="p-6 text-center text-gray-500">Loading Mail Config…</td></tr>}
                    {!loading && error && <tr><td colSpan={16} role="alert" className="p-6 text-center text-rose-600">{error}</td></tr>}
                    {!loading && !error && !rows.length && <tr><td colSpan={16} className="p-6 text-center text-gray-500">No {type} Config found.</td></tr>}
                    {!loading && !error && rows.map((config) => (
                        <tr key={config._id} className="hover:bg-slate-50">
                            <td className="px-3 py-2 font-semibold">{config.configId}</td>
                            <td className="px-3 py-2">{config.orderNum ?? '—'}</td>
                            <td className="px-3 py-2">
                                <span className={`rounded-full px-10 py-2 font-semibold select-none ${config.status === 'Active'
                                    ? 'bg-blue-600 text-white'
                                    : 'bg-slate-100 text-slate-600'}`}
                                >{config.status || 'None'}</span>
                            </td>
                            <td className="px-3 py-2">{config.name || '—'}</td>
                            <td className="px-3 py-2">{config.account || '—'}</td>
                            <td className="px-3 py-2">{maskedValue(config.oldPasswordConfigured)}</td>
                            <td className="px-3 py-2">{maskedValue(config.newPasswordConfigured)}</td>
                            <td className="px-3 py-2">{config.phoneNumbers?.join(', ') || '—'}</td>
                            <td className="px-3 py-2">{maskedValue(config.twoFactorConfigured)}</td>
                            <td className="px-3 py-2">{maskedValue(config.pinConfigured)}</td>
                            <td className="max-w-64 whitespace-normal px-3 py-2">{config.description || '—'}</td>
                            <td className="px-3 py-2">{config.createdAt ? new Date(config.createdAt).toLocaleString() : '—'}</td>
                            <td className="px-3 py-2">{config.createBy || '—'}</td>
                            <td className="px-3 py-2 text-center">{config.activeDeviceCount ?? 0}</td>
                            <td className="px-3 py-2 text-center">{config.historicalDeviceCount ?? 0}</td>
                            <td className="px-3 py-2">
                                <MailConfigActions
                                    config={config}
                                    canEdit={canEdit}
                                    canDelete={canDelete}
                                    canViewHistory={canViewHistory}
                                    onEdit={onEdit}
                                    onDelete={onDelete}
                                    onHistory={onHistory}
                                    onEditHistory={onEditHistory}
                                />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
