import { FaEdit, FaTrash } from 'react-icons/fa';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';

const BotStatusSwitch = ({ item, updating, onToggle }) => {
    const isActive = item.isActive !== false;

    return (
        <div className="flex items-center justify-center gap-2">
            <span className={`min-w-9 text-center text-[11px] font-semibold ${isActive ? 'text-emerald-700' : 'text-gray-500'}`}>
                {isActive ? 'Active' : 'Off'}
            </span>
            <button
                type="button"
                role="switch"
                aria-checked={isActive}
                aria-label={`Turn ${isActive ? 'off' : 'on'} ${item.botSettingId}`}
                disabled={updating}
                onClick={onToggle}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${isActive ? 'bg-emerald-600' : 'bg-gray-300'}`}
            >
                <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${isActive ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
        </div>
    );
};

const LostModeSettingsTable = ({
    activeTab,
    tabOrder,
    loading,
    error,
    rows,
    deletingId,
    updatingBotStatusId,
    canEdit,
    canDelete,
    canToggleBotStatus,
    onEdit,
    onDelete,
    onToggleBotStatus,
}) => (
    <HorizontalTabPanel
        as="section"
        activeKey={activeTab}
        tabOrder={tabOrder}
        className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm"
    >
        <table className="min-w-full whitespace-nowrap text-left text-xs">
            <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                {activeTab === 'lost' ? (
                    <tr><th className="px-3 py-3">ID</th><th className="px-3 py-3">Order num</th><th className="px-3 py-3">Code</th><th className="px-3 py-3">Brand</th><th className="px-3 py-3">Description</th><th className="px-3 py-3">Phone Number</th><th className="px-3 py-3 text-right">Actions</th></tr>
                ) : activeTab === 'bot' ? (
                    <tr><th className="px-3 py-3">ID</th><th className="px-3 py-3">Order num</th><th className="px-3 py-3">Code Alert/Send Code</th><th className="px-3 py-3">Brand</th><th className="px-3 py-3">Telegram Bot</th><th className="px-3 py-3">Telegram ID</th><th className="px-3 py-3">Topic ID</th><th className="px-3 py-3">Send Time</th><th className="px-3 py-3 text-center">Status</th><th className="px-3 py-3 text-right">Actions</th></tr>
                ) : (
                    <tr><th className="px-3 py-3">ID</th><th className="px-3 py-3">Order num</th><th className="px-3 py-3">Brand</th><th className="px-3 py-3">Name</th><th className="px-3 py-3">Username</th><th className="px-3 py-3">Token</th><th className="px-3 py-3">Description</th><th className="px-3 py-3 text-right">Actions</th></tr>
                )}
            </thead>
            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                {loading && <tr><td colSpan={activeTab === 'lost' ? 7 : activeTab === 'bot' ? 10 : 8} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                {!loading && error && <tr><td colSpan={activeTab === 'lost' ? 7 : activeTab === 'bot' ? 10 : 8} role="alert" className="p-6 text-center text-red-600">Could not load settings.</td></tr>}
                {!loading && !error && !rows.length && <tr><td colSpan={activeTab === 'lost' ? 7 : activeTab === 'bot' ? 10 : 8} className="p-6 text-center text-gray-500">No settings found</td></tr>}
                {!loading && rows.map((item) => (
                    <tr key={item._id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono">{activeTab === 'lost' ? item.lostModeId : activeTab === 'bot' ? item.botSettingId : item.telegramBotId}</td>
                        <td className="px-3 py-2">{item.orderNum ?? '—'}</td>
                        {activeTab === 'lost' ? (
                            <>
                                <td className="px-3 py-2 font-semibold">{item.code}</td>
                                <td className="px-3 py-2">{item.brandId?.name || '—'}</td>
                                <td className="px-3 py-2">{item.description || '—'}</td>
                                <td className="px-3 py-2">{item.phoneNumber || '—'}</td>
                            </>
                        ) : activeTab === 'bot' ? (
                            <>
                                <td className="px-3 py-2 font-semibold">{item.lostModeSettingId?.code || '—'}</td>
                                <td className="px-3 py-2">{item.brandId?.name || item.lostModeSettingId?.brandId?.name || '—'}</td>
                                <td className="px-3 py-2">{item.botId?.name || item.botId?.username || 'Legacy Token'}</td>
                                <td className="px-3 py-2 font-mono">{item.telegramId}</td>
                                <td className="px-3 py-2 font-mono">{item.topicId || '—'}</td>
                                <td className="px-3 py-2 font-mono">{item.sendTime || '08:00'}</td>
                                <td className="px-3 py-2">
                                    {canToggleBotStatus(item) && (
                                        <BotStatusSwitch
                                            item={item}
                                            updating={updatingBotStatusId === item._id}
                                            onToggle={() => onToggleBotStatus(item)}
                                        />
                                    )}
                                </td>
                            </>
                        ) : (
                            <>
                                <td className="px-3 py-2">{item.brandId?.name || '—'}</td>
                                <td className="px-3 py-2 font-semibold">{item.name}</td>
                                <td className="px-3 py-2 font-mono">{item.username}</td>
                                <td className="px-3 py-2">{item.tokenConfigured ? 'Configured' : 'Missing'}</td>
                                <td className="px-3 py-2">{item.description || '—'}</td>
                            </>
                        )}
                        <td className="px-3 py-2">
                            <div className="flex justify-end gap-2">
                                {canEdit(item) && <button type="button" onClick={() => onEdit(item)} className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100" aria-label={`Edit ${activeTab === 'lost' ? item.code : activeTab === 'bot' ? item.botSettingId : item.name}`}><FaEdit /></button>}
                                {canDelete(item) && <button type="button" onClick={() => onDelete(item)} disabled={Boolean(deletingId)} className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50" aria-label="Delete setting"><FaTrash /></button>}
                            </div>
                        </td>
                    </tr>
                ))}
            </tbody>
        </table>
    </HorizontalTabPanel>
);

export default LostModeSettingsTable;
