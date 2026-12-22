import { useMemo, useState } from 'react';
import { FaSearch } from 'react-icons/fa';
import { MdKeyboardArrowDown } from 'react-icons/md';
import Route from '../../../../routes/Routes.json';
import { getSubpagePermissionKey } from '../../../../utils/pageTabPermissions';
import { PERMISSION_ACTIONS, PERMISSION_GROUPS, PERMISSION_ROUTES } from '../permissionEditorConfig';

export default function PermissionMatrix({ permissions, onToggle, disabled = false }) {
    const [search, setSearch] = useState('');
    const [expandedGroups, setExpandedGroups] = useState({});
    const groups = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        const filteredRoutes = PERMISSION_ROUTES.filter((route) => {
            const groupLabel = PERMISSION_GROUPS.find((group) => group.id === route.groupId)?.label || '';
            return !query
                || groupLabel.toLocaleLowerCase().includes(query)
                || route.path.toLocaleLowerCase().includes(query)
                || route.permissionKey.toLocaleLowerCase().includes(query)
                || route.label.toLocaleLowerCase().includes(query);
        });
        return PERMISSION_GROUPS.map((group) => ({
            ...group,
            routes: filteredRoutes.filter((route) => route.groupId === group.id),
        })).filter((group) => group.routes.length);
    }, [search]);

    return (
        <div className="min-h-0 flex-1 overflow-auto">
            <div className="sticky top-0 z-10 border-b border-gray-200 bg-white p-3">
                <form onSubmit={(event) => event.preventDefault()} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 focus-within:border-blue-500">
                    <FaSearch className="text-gray-400" />
                    <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search page or route..."
                        className="w-full bg-transparent text-sm outline-none"
                        disabled={disabled}
                    />
                </form>
            </div>
            <div className="space-y-2 p-4">
                {groups.map((group) => {
                    const expanded = Boolean(search.trim()) || Boolean(expandedGroups[group.id]);
                    return (
                        <section key={group.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                            <button
                                type="button"
                                onClick={() => setExpandedGroups((current) => ({
                                    ...current,
                                    [group.id]: !current[group.id],
                                }))}
                                aria-expanded={expanded}
                                className="flex w-full items-center justify-between gap-3 bg-gray-50 px-4 py-3 text-left transition hover:bg-blue-50"
                            >
                                <span className="font-semibold text-gray-800">{group.label}</span>
                                <span className="flex items-center gap-2 text-xs text-gray-500">
                                    {group.routes.length} permissions
                                    <MdKeyboardArrowDown className={`text-lg transition-transform ${expanded ? 'rotate-180' : ''}`} />
                                </span>
                            </button>
                            {expanded && (
                                <div className="divide-y divide-gray-100 border-t border-gray-200">
                                    {group.routes.map((route) => (
                                        <div key={route.permissionKey} className={`grid gap-3 px-4 py-3 lg:grid-cols-[minmax(12rem,0.8fr)_9rem_minmax(16rem,1.8fr)] ${route.isSubpage ? 'bg-slate-50/70' : ''}`}>
                                            <div className={route.isSubpage ? 'pl-4' : ''}>
                                                <p className="font-semibold text-gray-800">{route.label}</p>
                                                <p className="mt-0.5 break-all font-mono text-[10px] text-gray-500">
                                                    {route.path}{route.isSubpage ? ` · ${route.permissionKey.split('::tab:')[1]}` : ''}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    type="button"
                                                    role="switch"
                                                    aria-checked={Boolean(permissions[route.permissionKey]?.read)}
                                                    aria-label={`Read ${route.label}`}
                                                    onClick={() => onToggle(route.permissionKey, 'read')}
                                                    disabled={disabled}
                                                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:opacity-50 ${permissions[route.permissionKey]?.read ? 'bg-blue-800' : 'bg-gray-300'}`}
                                                >
                                                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${permissions[route.permissionKey]?.read ? 'translate-x-6' : 'translate-x-1'}`} />
                                                </button>
                                                <span className="text-[10px] font-semibold text-gray-600">Read</span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                                                {route.actions.length ? route.actions.map((actionId) => {
                                                    const action = PERMISSION_ACTIONS.find((item) => item.id === actionId);
                                                    if (!action) return null;
                                                    const actionLabel = route.permissionKey === getSubpagePermissionKey(Route.contract.approval, 'schedule')
                                                        && action.id === 'edit'
                                                        ? 'Set Schedule'
                                                        : action.label;
                                                    return (
                                                        <label key={action.id} className="inline-flex items-center gap-1.5 text-xs">
                                                            <input
                                                                type="checkbox"
                                                                checked={Boolean(permissions[route.permissionKey]?.[action.id])}
                                                                onChange={() => onToggle(route.permissionKey, action.id)}
                                                                aria-label={`${actionLabel} ${route.label}`}
                                                                disabled={disabled || !permissions[route.permissionKey]?.read}
                                                                className="h-4 w-4 accent-blue-900"
                                                            />
                                                            <span>{actionLabel}</span>
                                                        </label>
                                                    );
                                                }) : <span className="text-xs text-gray-400">No additional actions</span>}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    );
                })}
                {!groups.length && <p className="p-6 text-center text-sm text-gray-500">No pages match this search.</p>}
            </div>
        </div>
    );
}
