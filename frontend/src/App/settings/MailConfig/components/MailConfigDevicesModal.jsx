import { useEffect, useState } from 'react';
import { getMailConfigDeviceHistory } from '../../../../services/mailConfigs';

export default function MailConfigDevicesModal({ config, onClose }) {
    const [devices, setDevices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let current = true;
        setLoading(true);
        setError('');
        getMailConfigDeviceHistory(config._id)
            .then((rows) => {
                if (current) setDevices(rows);
            })
            .catch((requestError) => {
                if (current) setError(requestError.message || 'Could not load device history.');
            })
            .finally(() => {
                if (current) setLoading(false);
            });
        return () => {
            current = false;
        };
    }, [config._id]);

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="mail-config-history-title"
                className="max-h-[85vh] w-full max-w-5xl overflow-hidden rounded-lg bg-white shadow-xl"
            >
                <header className="flex items-center justify-between gap-3 border-b border-gray-200 px-5 py-4">
                    <div>
                        <h2 id="mail-config-history-title" className="font-bold text-gray-800">History Device</h2>
                        <p className="mt-1 text-xs text-gray-500">{config.configId} · {config.name}</p>
                    </div>
                    <button type="button" onClick={onClose} className="rounded border border-gray-300 px-3 py-1.5 text-sm">Close</button>
                </header>
                {error && <p role="alert" className="p-4 text-sm text-rose-700">{error}</p>}
                <div className="max-h-[65vh] overflow-auto">
                    <table className="min-w-[850px] w-full text-left text-xs">
                        <thead className="sticky top-0 bg-slate-100 text-slate-700">
                            <tr>
                                <th className="px-3 py-3">Contract</th>
                                <th className="px-3 py-3">Device</th>
                                <th className="px-3 py-3">Serial Number</th>
                                <th className="px-3 py-3">IMEI</th>
                                <th className="px-3 py-3">Device Status</th>
                                <th className="px-3 py-3">Connected At</th>
                                <th className="px-3 py-3">Connected By</th>
                                <th className="px-3 py-3">Config Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading && <tr><td colSpan={8} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                            {!loading && !error && !devices.length && <tr><td colSpan={8} className="p-6 text-center text-gray-500">No device history found.</td></tr>}
                            {!loading && !error && devices.map((device) => (
                                <tr key={device.key} className="text-gray-800">
                                    <td className="px-3 py-2">{device.contractNumber || device.contractId || '—'}</td>
                                    <td className="px-3 py-2">{device.deviceModel || '—'}</td>
                                    <td className="px-3 py-2">{device.serialNumber || '—'}</td>
                                    <td className="px-3 py-2">{device.imei || '—'}</td>
                                    <td className="px-3 py-2">{device.deviceStatus || 'Unenrole'}</td>
                                    <td className="px-3 py-2">{device.linkedAt ? new Date(device.linkedAt).toLocaleString() : '—'}</td>
                                    <td className="px-3 py-2">{device.linkedBy || '—'}</td>
                                    <td className="px-3 py-2">{device.isAttached ? 'Active' : 'Disconnected'}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
