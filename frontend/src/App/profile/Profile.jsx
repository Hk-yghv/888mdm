import { useEffect, useState } from 'react';
import { FaArrowLeft, FaUserCircle } from 'react-icons/fa';
import { useNavigate } from 'react-router-dom';
import { getMyAccountProfile, updateMyAccountProfile } from '../../services/accounts';
import { listTelegramBots } from '../../services/lostModes';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';

const EMPTY_FORM = {
    currentPassword: '',
    password: '',
    confirmPassword: '',
    twoFactorEnabled: false,
    telegramBotId: '',
    telegramChatId: '',
};

function getId(value) {
    return String(value?._id || value || '');
}

function getSubBrandNames(account) {
    const subBrands = account.subBrandIds?.length
        ? account.subBrandIds
        : account.subBrandId ? [account.subBrandId] : [];
    return subBrands.map((subBrand) => subBrand.name).filter(Boolean).join(', ') || '—';
}

function ProfileSwitch({ checked, onChange }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label="Enable two-factor authentication"
            onClick={onChange}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${checked ? 'bg-blue-800' : 'bg-gray-300'}`}
        >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    );
}

export default function Profile() {
    const navigate = useNavigate();
    const [account, setAccount] = useState(null);
    const [bots, setBots] = useState([]);
    const [form, setForm] = useState(EMPTY_FORM);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');

    useEffect(() => {
        let cancelled = false;
        Promise.all([getMyAccountProfile(), listTelegramBots()])
            .then(([profile, botOptions]) => {
                if (cancelled) return;
                setAccount(profile);
                setBots(botOptions);
                setForm({
                    ...EMPTY_FORM,
                    twoFactorEnabled: Boolean(profile.twoFactorEnabled),
                    telegramBotId: getId(profile.telegramBotId),
                    telegramChatId: profile.telegramChatId || '',
                });
            })
            .catch((requestError) => {
                if (!cancelled) setError(requestError.message || 'Could not load Account Profile');
            })
            .finally(() => {
                if (!cancelled) setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const saveProfile = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        if (!form.currentPassword) {
            setError('Enter your current password to save Account settings');
            return;
        }
        if (form.password && form.password.length < 8) {
            setError('New password must be at least 8 characters');
            return;
        }
        if (form.password !== form.confirmPassword) {
            setError('New password and confirmation do not match');
            return;
        }
        if (form.twoFactorEnabled && (!form.telegramBotId || !form.telegramChatId.trim())) {
            setError('Select a Telegram Bot and enter a Telegram ID to enable 2FA');
            return;
        }

        setSaving(true);
        try {
            const updatedAccount = await updateMyAccountProfile({
                currentPassword: form.currentPassword,
                password: form.password,
                twoFactorEnabled: form.twoFactorEnabled,
                telegramBotId: form.telegramBotId || null,
                telegramChatId: form.telegramChatId,
            });
            setAccount(updatedAccount);
            setForm({
                ...EMPTY_FORM,
                twoFactorEnabled: Boolean(updatedAccount.twoFactorEnabled),
                telegramBotId: getId(updatedAccount.telegramBotId),
                telegramChatId: updatedAccount.telegramChatId || '',
            });
            setMessage('Account Profile updated successfully.');
        } catch (requestError) {
            setError(requestError.message || 'Could not update Account Profile');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return <main className="flex min-h-[calc(100vh-52px)] flex-1 items-center justify-center text-sm text-slate-500">Loading Account Profile…</main>;
    }

    if (!account) {
        return (
            <main className="min-w-0 flex-1 bg-gray-50 p-6">
                <p className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                    {error || 'Account Profile is unavailable.'}
                </p>
            </main>
        );
    }

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden">
            <div className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6">
            <div className="mx-auto max-w-4xl space-y-5">
                <header className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => navigate(-1)}
                        aria-label="Go back"
                        className="rounded p-2 text-gray-600 transition hover:bg-gray-200"
                    >
                        <FaArrowLeft />
                    </button>
                    <FaUserCircle className="text-2xl text-blue-900" />
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">Account Profile</h1>
                    </div>
                </header>

                {error && <p className="rounded border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                {message && <p className="rounded border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</p>}

                <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
                    <h2 className="text-lg font-semibold text-gray-800">Account Information</h2>
                    <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                        {[
                            ['Account ID', account.accountId],
                            ['Name', account.name],
                            ['Username', account.username],
                            ['Brand', account.brandId?.name],
                            ['Role', account.roleId?.name],
                            ['Subbrands', getSubBrandNames(account)],
                        ].map(([label, value]) => (
                            <div key={label} className="rounded border border-gray-100 bg-gray-50 px-3 py-2.5">
                                <dt className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</dt>
                                <dd className="mt-1 break-words text-sm text-gray-800">{value || '—'}</dd>
                            </div>
                        ))}
                    </dl>
                </section>

                <form onSubmit={saveProfile} className="space-y-5">
                    <section className="rounded-lg border border-gray-200 bg-white p-5 shadow-sm">
                        <h2 className="text-lg font-semibold text-gray-800">Security</h2>
                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <label className="text-sm font-medium text-gray-700">
                                New Password
                                <input
                                    type="password"
                                    value={form.password}
                                    onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))}
                                    autoComplete="new-password"
                                    minLength="8"
                                    maxLength="128"
                                    placeholder="Leave blank to keep current password"
                                    className="mt-1.5 w-full rounded border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                />
                            </label>
                            <label className="text-sm font-medium text-gray-700">
                                Confirm New Password
                                <input
                                    type="password"
                                    value={form.confirmPassword}
                                    onChange={(event) => setForm((value) => ({ ...value, confirmPassword: event.target.value }))}
                                    autoComplete="new-password"
                                    maxLength="128"
                                    className="mt-1.5 w-full rounded border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                />
                            </label>
                        </div>

                        <div className="mt-5 flex items-center justify-between gap-4 rounded border border-gray-200 p-3">
                            <div>
                                <p className="text-sm font-semibold text-gray-800">Two-factor authentication</p>
                                <p className="mt-0.5 text-xs text-gray-500">Send a verification code through Telegram when signing in.</p>
                            </div>
                            <ProfileSwitch
                                checked={form.twoFactorEnabled}
                                onChange={() => setForm((value) => ({ ...value, twoFactorEnabled: !value.twoFactorEnabled }))}
                            />
                        </div>

                        <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <label className="text-sm font-medium text-gray-700">
                                Telegram Bot
                                <CustomSelect
                                    value={form.telegramBotId}
                                    onChange={(telegramBotId) => setForm((value) => ({
                                        ...value,
                                        telegramBotId,
                                        ...(!telegramBotId ? { twoFactorEnabled: false, telegramChatId: '' } : {}),
                                    }))}
                                    options={[
                                        { value: '', label: 'No Telegram Bot' },
                                        ...bots.map((bot) => ({ value: bot._id, label: bot.name })),
                                    ]}
                                    placeholder="Select Telegram Bot"
                                    className="mt-1.5"
                                />
                            </label>
                            <label className="text-sm font-medium text-gray-700">
                                Telegram ID {form.twoFactorEnabled ? '*' : ''}
                                <input
                                    value={form.telegramChatId}
                                    onChange={(event) => setForm((value) => ({ ...value, telegramChatId: event.target.value }))}
                                    inputMode="numeric"
                                    pattern="-?[0-9]{1,20}"
                                    maxLength="20"
                                    required={form.twoFactorEnabled}
                                    placeholder="Telegram chat ID"
                                    className="mt-1.5 w-full rounded border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                />
                            </label>
                        </div>
                    </section>

                    <section className="rounded-lg border border-amber-200 bg-amber-50 p-5">
                        <label className="block text-sm font-semibold text-gray-800">
                            Current Password *
                            <input
                                type="password"
                                value={form.currentPassword}
                                onChange={(event) => setForm((value) => ({ ...value, currentPassword: event.target.value }))}
                                autoComplete="current-password"
                                maxLength="128"
                                required
                                className="mt-1.5 w-full rounded border border-amber-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                            />
                        </label>
                        <p className="mt-2 text-xs text-gray-600">Confirm your current password before saving Profile security changes.</p>
                    </section>

                    <div className="flex justify-end">
                        <button
                            type="submit"
                            disabled={saving}
                            className="rounded bg-blue-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                        >
                            {saving ? 'Saving…' : 'Save Profile'}
                        </button>
                    </div>
                </form>
            </div>
            </div>
        </main>
    );
}
