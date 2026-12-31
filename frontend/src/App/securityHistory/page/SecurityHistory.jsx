import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    FaBan,
    FaCheckCircle,
    FaFilter,
    FaHistory,
    FaSearch,
    FaShieldAlt,
    FaSyncAlt,
    FaTelegramPlane,
    FaTimesCircle,
} from 'react-icons/fa';
import {
    getSecurityAlertConfig,
    getSecurityEvents,
    getSecurityIpRules,
    releaseSecurityIpRule,
    saveSecurityAlertConfig,
    saveSecurityIpRule,
    testSecurityAlertConfig,
} from '../../../services/securityMonitor';

const TABS = [
    { id: 'all', label: 'History Log' },
    { id: 'login', label: 'History IP Log in' },
    { id: 'block', label: 'History Block' },
    { id: 'count', label: 'History Count' },
    { id: 'api', label: 'History API' },
];

function formatDate(value) {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : date.toLocaleString();
}

function formatLockCountdown(blockedUntil, nowMs) {
    const remainingSeconds = Math.max(
        0,
        Math.ceil((new Date(blockedUntil).getTime() - nowMs) / 1000),
    );
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function eventLabel(type) {
    return ({
        login_success: 'Login success',
        login_failure: 'Login failed',
        login_blocked: 'Login blocked',
        ip_rule_added: 'IP rule added',
        ip_rule_released: 'IP rule released',
        login_count_alert: 'Count alert',
        api_scan: 'API scan detected',
        telegram_test: 'Telegram test',
    })[type] || type || '—';
}

function statusColor(status) {
    if (status === 'sent' || status === 'login_success') return 'text-emerald-700 bg-emerald-50';
    if (status === 'failed' || status === 'login_failure' || status === 'api_scan') return 'text-rose-700 bg-rose-50';
    if (status === 'not_configured' || status === 'login_blocked') return 'text-amber-700 bg-amber-50';
    return 'text-slate-700 bg-slate-100';
}

function SecurityAlertSettings({ onStatus }) {
    const [config, setConfig] = useState(null);
    const [botToken, setBotToken] = useState('');
    const [chatIds, setChatIds] = useState('');
    const [enabled, setEnabled] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    const loadConfig = useCallback(async () => {
        setLoading(true);
        try {
            const result = await getSecurityAlertConfig();
            setConfig(result.config);
            setChatIds((result.config?.chatIds || []).join('\n'));
            setEnabled(Boolean(result.config?.enabled));
            setError('');
        } catch (requestError) {
            setError(requestError.message || 'Could not load Telegram Security Alert settings.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void loadConfig();
    }, [loadConfig]);

    const save = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        try {
            const result = await saveSecurityAlertConfig({
                enabled,
                botToken,
                chatIds,
            });
            setConfig(result.config);
            setBotToken('');
            setChatIds(result.config.chatIds.join('\n'));
            onStatus('Security Telegram settings saved.');
        } catch (requestError) {
            setError(requestError.message || 'Could not save Security Telegram settings.');
        } finally {
            setSaving(false);
        }
    };

    const testBot = async () => {
        setSaving(true);
        setError('');
        try {
            await testSecurityAlertConfig();
            await loadConfig();
            onStatus('Telegram test message was sent.');
        } catch (requestError) {
            setError(requestError.message || 'Telegram test failed.');
            await loadConfig();
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <FaTelegramPlane className="text-sky-600" aria-hidden="true" />
                        Security Telegram Bot
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                        Tokens are encrypted in storage and are never returned to this page.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`rounded-full px-2.5 py-1 font-semibold ${config?.enabled && config?.hasToken ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                        Bot: {config?.enabled && config?.hasToken ? 'Enabled' : 'Not configured'}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 font-semibold text-slate-600">
                        System: {loading ? 'Checking' : error ? 'Needs attention' : 'Online'}
                    </span>
                </div>
            </div>

            <form onSubmit={save} className="mt-4 grid gap-3 md:grid-cols-2">
                <label className="text-xs font-semibold text-slate-700">
                    Bot Token
                    <input
                        type="password"
                        autoComplete="new-password"
                        value={botToken}
                        onChange={(event) => setBotToken(event.target.value)}
                        placeholder={config?.hasToken ? 'Saved token — enter only to replace it' : 'Enter Telegram Bot Token'}
                        maxLength={200}
                        disabled={saving || loading}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                    />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                    Telegram Chat / Account IDs
                    <textarea
                        value={chatIds}
                        onChange={(event) => setChatIds(event.target.value)}
                        placeholder="One ID per line, or comma separated"
                        rows={2}
                        disabled={saving || loading}
                        className="mt-1.5 w-full resize-y rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-100"
                    />
                </label>
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                    <input
                        type="checkbox"
                        checked={enabled}
                        onChange={(event) => setEnabled(event.target.checked)}
                        disabled={saving || loading}
                        className="h-4 w-4 accent-blue-800"
                    />
                    Enable Security Alerts
                </label>
                <div className="flex flex-wrap gap-2 md:justify-end">
                    <button
                        type="submit"
                        disabled={saving || loading}
                        className="rounded-lg bg-blue-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50"
                    >
                        {saving ? 'Saving…' : 'Save Settings'}
                    </button>
                    <button
                        type="button"
                        onClick={testBot}
                        disabled={saving || loading || !config?.enabled || !config?.hasToken}
                        className="rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-800 hover:bg-sky-100 disabled:opacity-50"
                    >
                        Test Bot
                    </button>
                </div>
            </form>

            {config?.lastTestAt && (
                <p className="mt-3 text-xs text-slate-600">
                    Last Bot test: {formatDate(config.lastTestAt)} · {config.lastTestStatus || 'Unknown'}
                    {config.lastTestError ? ` — ${config.lastTestError}` : ''}
                </p>
            )}
            {config?.lastAlertAt && (
                <p className="mt-1 text-xs text-slate-600">
                    Last alert: {formatDate(config.lastAlertAt)} · {config.lastAlertStatus || 'Unknown'}
                    {config.lastAlertError ? ` — ${config.lastAlertError}` : ''}
                </p>
            )}
            {error && <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">{error}</p>}
        </section>
    );
}

function EventTable({ events, activeTab, onSetRule, busyIp }) {
    if (!events.length) {
        return <div className="p-8 text-center text-sm text-slate-500">No matching Security History records.</div>;
    }

    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                        <th className="whitespace-nowrap px-3 py-2.5">Date / Time</th>
                        <th className="whitespace-nowrap px-3 py-2.5">IP Address</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Event / Status</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Username / API</th>
                        <th className="min-w-64 px-3 py-2.5">Description</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Alert</th>
                        {activeTab === 'login' && <th className="whitespace-nowrap px-3 py-2.5">IP Actions</th>}
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                    {events.map((event) => (
                        <tr key={event._id} className="align-top hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-3 py-3 text-slate-600">{formatDate(event.createdAt)}</td>
                            <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-800">{event.ip || '—'}</td>
                            <td className="whitespace-nowrap px-3 py-3">
                                <span className={`rounded-full px-2 py-1 font-semibold ${statusColor(event.type)}`}>
                                    {eventLabel(event.type)}
                                </span>
                            </td>
                            <td className="max-w-64 break-all px-3 py-3 text-slate-700">
                                {event.username && <div>{event.username}</div>}
                                {event.method && <div className="mt-1 font-mono">{event.method}</div>}
                                {event.apiPaths?.map((path) => (
                                    <div key={path} className="mt-1 break-all font-mono text-slate-500">{path}</div>
                                ))}
                                {!event.username && !event.method && !event.apiPaths?.length && '—'}
                            </td>
                            <td className="px-3 py-3 text-slate-600">
                                {event.description || '—'}
                                {event.count !== null && event.count !== undefined && (
                                    <span className="ml-2 font-semibold text-slate-800">
                                        {event.count}{event.threshold ? ` / ${event.threshold}` : ''}
                                    </span>
                                )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3">
                                {event.alertStatus ? (
                                    <span className={`rounded-full px-2 py-1 font-semibold ${statusColor(event.alertStatus)}`}>
                                        {event.alertStatus}
                                    </span>
                                ) : '—'}
                            </td>
                            {activeTab === 'login' && (
                                <td className="whitespace-nowrap px-3 py-3">
                                    {event.ip ? (
                                        <div className="flex gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => onSetRule(event.ip, 'block')}
                                                disabled={busyIp === event.ip}
                                                className="rounded-md bg-rose-50 px-2 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                            >
                                                <FaBan className="mr-1 inline" aria-hidden="true" />Block
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => onSetRule(event.ip, 'count')}
                                                disabled={busyIp === event.ip}
                                                className="rounded-md bg-amber-50 px-2 py-1.5 font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                                            >
                                                <FaHistory className="mr-1 inline" aria-hidden="true" />Count
                                            </button>
                                        </div>
                                    ) : '—'}
                                </td>
                            )}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function RuleTable({ rules, mode, busyRule, onRelease }) {
    if (!rules.length) {
        return <div className="p-8 text-center text-sm text-slate-500">No matching IP rules.</div>;
    }
    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                        <th className="whitespace-nowrap px-3 py-2.5">IP Address</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Status</th>
                        {mode === 'count' && <th className="whitespace-nowrap px-3 py-2.5">Live Failed Count</th>}
                        <th className="px-3 py-2.5">Reason</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Last Updated</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                    {rules.map((rule) => (
                        <tr key={rule._id} className="align-top hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-800">{rule.ip}</td>
                            <td className="px-3 py-3">
                                <span className={`rounded-full px-2 py-1 font-semibold ${rule.isActive ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                                    {rule.isActive ? (mode === 'block' ? 'Blocked' : 'Counting') : 'Released'}
                                </span>
                            </td>
                            {mode === 'count' && (
                                <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-800">
                                    {rule.isActive ? rule.liveFailureCount : 0} / {rule.countThreshold} per {rule.windowSeconds}s
                                </td>
                            )}
                            <td className="px-3 py-3 text-slate-600">{rule.reason || '—'}</td>
                            <td className="whitespace-nowrap px-3 py-3 text-slate-600">{formatDate(rule.updatedAt)}</td>
                            <td className="px-3 py-3">
                                {rule.isActive ? (
                                    <button
                                        type="button"
                                        onClick={() => onRelease(rule)}
                                        disabled={busyRule === rule._id}
                                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                                    >
                                        {busyRule === rule._id ? 'Please wait…' : mode === 'block' ? 'Release Block' : 'Remove Count'}
                                    </button>
                                ) : '—'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function ActiveLockTable({ locks, busyIp, onRelease, nowMs }) {
    if (!locks.length) {
        return (
            <div className="p-6 text-center text-sm text-slate-500">
                No IP addresses are currently waiting due to Count or login rate limits.
            </div>
        );
    }

    return (
        <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                    <tr>
                        <th className="whitespace-nowrap px-3 py-2.5">IP Address</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Lock Type</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Time Remaining</th>
                        <th className="whitespace-nowrap px-3 py-2.5">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                    {locks.map((lock) => (
                        <tr key={lock.ip} className="hover:bg-slate-50/70">
                            <td className="whitespace-nowrap px-3 py-3 font-mono font-semibold text-slate-800">{lock.ip}</td>
                            <td className="px-3 py-3 text-slate-600">
                                {lock.source === 'count_rule'
                                    ? 'Automatic Count'
                                    : lock.source === 'request_limit'
                                        ? 'Request rate limit'
                                        : 'Failed-login cooldown'}
                            </td>
                            <td className="whitespace-nowrap px-3 py-3 font-mono font-bold text-amber-700">
                                {formatLockCountdown(lock.blockedUntil, nowMs)}
                            </td>
                            <td className="px-3 py-3">
                                <button
                                    type="button"
                                    onClick={() => onRelease(lock)}
                                    disabled={busyIp === lock.ip}
                                    className="rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1.5 font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                >
                                    {busyIp === lock.ip ? 'Please wait…' : 'Disconnect'}
                                </button>
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function CountRuleModal({ ip, busy, error, onClose, onSave }) {
    const [threshold, setThreshold] = useState(5);
    const save = (event) => {
        event.preventDefault();
        const countThreshold = Number(threshold);
        if (!Number.isInteger(countThreshold) || countThreshold < 1 || countThreshold > 50) return;
        onSave(countThreshold);
    };

    if (!ip) return null;
    return (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="count-rule-title">
            <form onSubmit={save} className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
                <h2 id="count-rule-title" className="text-lg font-bold text-slate-900">Set Automatic Count</h2>
                <p className="mt-1 text-sm text-slate-600">
                    Apply to <span className="font-mono font-semibold">{ip}</span>.
                    Sign-in will pause after the configured number of failed attempts.
                </p>
                <label className="mt-4 block text-xs font-semibold text-slate-700">
                    Failed sign-ins within 60 seconds
                    <input
                        type="number"
                        min="1"
                        max="50"
                        step="1"
                        required
                        value={threshold}
                        onChange={(event) => setThreshold(event.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                </label>
                <p className="mt-2 text-xs text-slate-500">
                    Cooldown starts at 30 seconds and doubles on each later Count lock, up to 15 minutes.
                </p>
                {error && <p role="alert" className="mt-3 text-xs font-semibold text-rose-700">{error}</p>}
                <div className="mt-5 flex justify-end gap-2">
                    <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">
                        Cancel
                    </button>
                    <button type="submit" disabled={busy} className="rounded-lg bg-amber-600 px-3.5 py-2 text-sm font-bold text-white hover:bg-amber-700 disabled:opacity-50">
                        {busy ? 'Please wait…' : 'Enable Count'}
                    </button>
                </div>
            </form>
        </div>
    );
}

export default function SecurityHistory() {
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedTab = searchParams.get('tab') || 'all';
    const activeTab = TABS.some((tab) => tab.id === requestedTab) ? requestedTab : 'all';
    const [ipInput, setIpInput] = useState('');
    const [fromInput, setFromInput] = useState('');
    const [toInput, setToInput] = useState('');
    const [filters, setFilters] = useState({ ip: '', from: '', to: '' });
    const [page, setPage] = useState(1);
    const [events, setEvents] = useState([]);
    const [rules, setRules] = useState([]);
    const [locks, setLocks] = useState([]);
    const [total, setTotal] = useState(0);
    const [pages, setPages] = useState(1);
    const [loading, setLoading] = useState(true);
    const [systemOnline, setSystemOnline] = useState(false);
    const [busyIp, setBusyIp] = useState('');
    const [busyLockIp, setBusyLockIp] = useState('');
    const [busyRule, setBusyRule] = useState('');
    const [countRuleIp, setCountRuleIp] = useState('');
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [notice, setNotice] = useState('');
    const [error, setError] = useState('');
    const [reloadVersion, setReloadVersion] = useState(0);
    const activeTabInfo = useMemo(() => TABS.find((tab) => tab.id === activeTab), [activeTab]);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                if (activeTab === 'block' || activeTab === 'count') {
                    const result = await getSecurityIpRules({ mode: activeTab, ...filters });
                    if (!mounted) return;
                    setRules(result.rules || []);
                    if (activeTab === 'count') {
                        const lockResult = await getSecurityIpLocks({ ip: filters.ip });
                        if (!mounted) return;
                        setLocks(lockResult.locks || []);
                    } else {
                        setLocks([]);
                    }
                } else {
                    const category = activeTab === 'login' || activeTab === 'api' ? activeTab : 'all';
                    const result = await getSecurityEvents({ category, page, ...filters });
                    if (!mounted) return;
                    setEvents(result.events || []);
                    setTotal(result.total || 0);
                    setPages(Math.max(1, result.pages || 1));
                }
                if (mounted) {
                    setSystemOnline(true);
                    setError('');
                }
            } catch (requestError) {
                if (mounted) {
                    setSystemOnline(false);
                    setError(requestError.message || 'Could not load Security History.');
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        setLoading(true);
        void load();
        const intervalId = window.setInterval(load, 5000);
        return () => {
            mounted = false;
            window.clearInterval(intervalId);
        };
    }, [activeTab, filters, page, reloadVersion]);

    useEffect(() => {
        if (activeTab !== 'count' || !locks.length) return undefined;
        const intervalId = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(intervalId);
    }, [activeTab, locks.length]);

    const applyFilters = (event) => {
        event.preventDefault();
        setFilters({ ip: ipInput.trim(), from: fromInput, to: toInput });
        setPage(1);
    };

    const clearFilters = () => {
        setIpInput('');
        setFromInput('');
        setToInput('');
        setFilters({ ip: '', from: '', to: '' });
        setPage(1);
    };

    const handleSetRule = async (ip, mode, countThreshold) => {
        if (mode === 'count' && countThreshold === undefined) {
            setCountRuleIp(ip);
            setError('');
            return;
        }
        if (mode === 'block' && !window.confirm(`Block ${ip} from signing in?`)) return;
        setBusyIp(ip);
        setError('');
        setNotice('');
        try {
            await saveSecurityIpRule(
                ip,
                mode,
                mode === 'count' ? { countThreshold } : undefined,
            );
            setNotice(mode === 'block'
                ? `${ip} is blocked from signing in.`
                : `${ip} will be paused after ${countThreshold} failed sign-ins in 60 seconds.`);
            if (mode === 'count') setCountRuleIp('');
            setReloadVersion((value) => value + 1);
        } catch (requestError) {
            setError(requestError.message || 'Could not update this IP rule.');
        } finally {
            setBusyIp('');
        }
    };

    const handleReleaseLock = async (lock) => {
        if (!window.confirm(`Disconnect ${lock.ip}? This releases the active cooldown and disables its automatic Count rule.`)) return;
        setBusyLockIp(lock.ip);
        setError('');
        setNotice('');
        try {
            await releaseSecurityIpLock(lock.ip);
            setNotice(`The active cooldown for ${lock.ip} was released.`);
            setReloadVersion((value) => value + 1);
        } catch (requestError) {
            setError(requestError.message || 'Could not release this IP cooldown.');
        } finally {
            setBusyLockIp('');
        }
    };

    const handleRelease = async (rule) => {
        const action = rule.mode === 'block' ? 'release this block' : 'remove this count rule';
        if (!window.confirm(`Are you sure you want to ${action} for ${rule.ip}?`)) return;
        setBusyRule(rule._id);
        setError('');
        setNotice('');
        try {
            await releaseSecurityIpRule(rule._id);
            setNotice(`The ${rule.mode} rule for ${rule.ip} was removed.`);
            setReloadVersion((value) => value + 1);
        } catch (requestError) {
            setError(requestError.message || 'Could not remove this IP rule.');
        } finally {
            setBusyRule('');
        }
    };

    return (
        <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 sm:p-6">
            <header className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="flex items-center gap-2 text-2xl font-extrabold text-slate-900">
                        <FaShieldAlt className="text-blue-800" aria-hidden="true" />
                        History Log
                    </h1>
                    <p className="mt-1 text-sm text-slate-500">
                        Security events are retained for 30 days. Pages refresh every 5 seconds.
                    </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                    <span className={`rounded-full px-3 py-1.5 font-semibold ${systemOnline ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>
                        System: {systemOnline ? 'Online' : 'Unavailable'}
                    </span>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1.5 font-semibold text-slate-600">
                        <FaSyncAlt className={loading ? 'animate-spin' : ''} aria-hidden="true" />
                        Live · 5s
                    </span>
                </div>
            </header>

            <nav className="flex flex-wrap gap-2" aria-label="Security History pages">
                {TABS.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                            setPage(1);
                            setSearchParams({ tab: tab.id });
                        }}
                        aria-current={activeTab === tab.id ? 'page' : undefined}
                        className={`rounded-lg border px-3 py-2 text-xs font-bold transition ${activeTab === tab.id ? 'border-blue-900 bg-blue-900 text-white shadow-sm' : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300 hover:text-blue-900'}`}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            {activeTab === 'all' && <SecurityAlertSettings onStatus={setNotice} />}

            <form onSubmit={applyFilters} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
                <label className="min-w-52 flex-1 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Search IP
                    <span className="relative mt-1 block">
                        <FaSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                        <input
                            value={ipInput}
                            onChange={(event) => setIpInput(event.target.value)}
                            placeholder="IPv4 or IPv6"
                            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                    </span>
                </label>
                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    From
                    <input
                        type="date"
                        value={fromInput}
                        onChange={(event) => setFromInput(event.target.value)}
                        className="mt-1 block rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                </label>
                <label className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    To
                    <input
                        type="date"
                        value={toInput}
                        onChange={(event) => setToInput(event.target.value)}
                        className="mt-1 block rounded-lg border border-slate-300 px-2.5 py-2 text-sm font-normal text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    />
                </label>
                <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-blue-800 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-blue-700">
                    <FaFilter aria-hidden="true" />Apply Filter
                </button>
                <button type="button" onClick={clearFilters} className="rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-600 hover:bg-slate-50">
                    Clear
                </button>
            </form>

            {activeTab === 'count' && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                    Count rules pause sign-in after the configured number of failed attempts within 60 seconds. Cooldowns grow from 30 seconds up to 15 minutes.
                </p>
            )}
            {activeTab === 'api' && (
                <p className="rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                    An API scan is recorded when one IP requests 10 or more unknown API paths within 60 seconds.
                </p>
            )}
            {notice && (
                <p role="status" className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
                    <FaCheckCircle aria-hidden="true" />{notice}
                </p>
            )}
            {error && (
                <p role="alert" className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">
                    <FaTimesCircle aria-hidden="true" />{error}
                </p>
            )}

            <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                    <div>
                        <h2 className="text-sm font-bold text-slate-900">{activeTabInfo?.label}</h2>
                        {activeTab !== 'block' && activeTab !== 'count' && (
                            <p className="mt-0.5 text-[11px] text-slate-500">
                                {total.toLocaleString()} record{total === 1 ? '' : 's'}
                            </p>
                        )}
                    </div>
                    {activeTab !== 'block' && activeTab !== 'count' && pages > 1 && (
                        <div className="flex items-center gap-2 text-xs">
                            <button type="button" onClick={() => setPage((value) => Math.max(1, value - 1))} disabled={page <= 1} className="rounded border px-2.5 py-1.5 disabled:opacity-40">Previous</button>
                            <span>Page {page} of {pages}</span>
                            <button type="button" onClick={() => setPage((value) => Math.min(pages, value + 1))} disabled={page >= pages} className="rounded border px-2.5 py-1.5 disabled:opacity-40">Next</button>
                        </div>
                    )}
                </div>
                {activeTab === 'count' ? (
                    <div className="divide-y divide-slate-200">
                        <section>
                            <div className="border-b border-slate-100 px-3 py-2 text-xs font-bold text-slate-800">
                                IP addresses currently waiting · {locks.length}
                            </div>
                            <ActiveLockTable
                                locks={locks}
                                busyIp={busyLockIp}
                                onRelease={handleReleaseLock}
                                nowMs={nowMs}
                            />
                        </section>
                        <RuleTable rules={rules} mode={activeTab} busyRule={busyRule} onRelease={handleRelease} />
                    </div>
                ) : activeTab === 'block' ? (
                    <RuleTable rules={rules} mode={activeTab} busyRule={busyRule} onRelease={handleRelease} />
                ) : (
                    <EventTable events={events} activeTab={activeTab} onSetRule={handleSetRule} busyIp={busyIp} />
                )}
                {loading && <div className="border-t border-slate-100 px-4 py-2 text-center text-[11px] text-slate-500">Loading Security History…</div>}
            </section>
            <CountRuleModal
                ip={countRuleIp}
                busy={busyIp === countRuleIp}
                error={error}
                onClose={() => setCountRuleIp('')}
                onSave={(threshold) => handleSetRule(countRuleIp, 'count', threshold)}
            />
        </main>
    );
}
