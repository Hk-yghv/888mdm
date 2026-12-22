import { useState } from 'react';
import { FaUserShield } from 'react-icons/fa';
import PermissionMatrix from '../../account/components/PermissionMatrix';
import { PERMISSION_ACTIONS } from '../../account/permissionEditorConfig';

export default function RolePermissionsModal({ role, onClose, onSave }) {
    const [permissions, setPermissions] = useState(role.defaultPermissions || {});
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const togglePermission = (path, action) => {
        setPermissions((current) => ({
            ...current,
            [path]: {
                ...(action === 'read' && current[path]?.read
                    ? Object.fromEntries(PERMISSION_ACTIONS.map((item) => [item.id, false]))
                    : current[path]),
                [action]: !current[path]?.[action],
            },
        }));
        setError('');
    };

    const save = async () => {
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            await onSave(role, permissions);
            onClose();
        } catch (requestError) {
            setError(requestError.message || 'Could not save Role permissions');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4">
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="role-permissions-title"
                className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[5px] bg-white shadow-2xl"
            >
                <header className="flex shrink-0 items-center justify-between gap-4 border-b border-gray-200 px-5 py-4">
                    <div className="flex items-start gap-3">
                        <FaUserShield className="mt-1 text-blue-800" />
                        <div>
                            <h2 id="role-permissions-title" className="font-bold text-gray-800">Default Permissions · {role.name}</h2>
                            <p className="mt-1 text-xs text-gray-500">
                                New Accounts assigned this Role inherit these permissions. Empty permissions keep unrestricted access.
                            </p>
                        </div>
                    </div>
                    <button type="button" onClick={onClose} disabled={saving} className="rounded border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50">
                        Close
                    </button>
                </header>
                {error && <p className="shrink-0 border-b border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                <PermissionMatrix permissions={permissions} onToggle={togglePermission} disabled={saving} />
                <footer className="flex shrink-0 justify-end gap-2 border-t border-gray-200 px-5 py-4">
                    <button type="button" onClick={onClose} disabled={saving} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="button" onClick={save} disabled={saving} className="rounded-[5px] bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                        {saving ? 'Saving…' : 'Save Default Permissions'}
                    </button>
                </footer>
            </section>
        </div>
    );
}
