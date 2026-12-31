import { useEffect, useState } from 'react';
import { getMailConfigEditHistory } from '../../../../services/mailConfigs';

function displayValue(value) {
    if (Array.isArray(value)) return value.join(', ') || '—';
    if (value === '' || value === null || value === undefined) return '—';
    return String(value);
}

export default function MailConfigEditHistoryModal({ config, onClose }) {
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let current = true;
        setLoading(true);
        setError('');
        getMailConfigEditHistory(config._id)
            .then((rows) => {
                if (current) setHistory(rows);
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load edit history.');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [config._id]);

    return (
        <div className="fixed inset-0 z-[130] flex items-center justify-center bg-black/50 p-4">
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="mail-config-edit-history-title"
                className="max-h-[85vh] w-full max-w-5xl overflow-hidden rounded-lg bg-white shadow-xl"
            >
                <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
                    <div>
                        <h2 id="mail-config-edit-history-title" className="font-bold text-gray-800">Edit History</h2>
                        <p className="mt-1 text-xs text-gray-500">{config.configId} · {config.name}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded border border-gray-300 px-3 py-1.5 text-sm">Close</button>
                </header>
                {error && <p role="alert" className="p-4 text-sm text-rose-700">{error}</p>}
                <div className="max-h-[65vh] overflow-auto">
                    <table className="min-w-[700px] w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-100 text-slate-700">
                            <tr>
                                <th className="px-3 py-3">Edited At</th>
                                <th className="px-3 py-3">Edited By</th>
                                <th className="px-3 py-3">Changes</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading && <tr><td colSpan={3} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && !error && !history.length && <tr><td colSpan={3} className="p-6 text-center text-gray-500">No edit history found.</td></tr>}
                            {!loading && !error && history.map((entry) => (
                                <tr key={entry._id} className="align-top text-gray-800">
                                    <td className="whitespace-nowrap px-3 py-2">{entry.changedAt ? new Date(entry.changedAt).toLocaleString() : '—'}</td>
                                    <td className="px-3 py-2">{entry.changedBy || '—'}</td>
                                    <td className="px-3 py-2">
                                        <ul className="space-y-1">
                                            {entry.changes.map((change, index) => (
                                                <li key={`${change.field}-${index}`}>
                                                    <span className="font-semibold">{change.field}:</span>{' '}
                                                    {displayValue(change.before)} → {displayValue(change.after)}
                                                </li>
                                            ))}
                                        </ul>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
