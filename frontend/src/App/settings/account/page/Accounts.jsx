import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaEllipsisV, FaPlus, FaSearch, FaSyncAlt, FaTrashAlt, FaUserShield } from 'react-icons/fa';
import { MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import Route from '../../../../routes/Routes.json';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import NameSelect from '../../Name/components/NameSelect';
import { listBrands, listSubBrands } from '../../../../services/brands';
import {
    createAccount,
    deleteAccount,
    getAccountPermissions,
    listAccountDeviceSessions,
    listAccountHistory,
    listAccounts,
    sendAccountSessionCommand,
    setAccountActive,
    updateAccount,
    updateAccountPermissions,
} from '../../../../services/accounts';
import { listTelegramBots } from '../../../../services/lostModes';
import { listRoles } from '../../../../services/roles';
import PermissionMatrix from '../components/PermissionMatrix';
import { DEFAULT_PAGE_OPTIONS, PERMISSION_ACTIONS } from '../permissionEditorConfig';
import {
    SubpageAccessDenied,
    useSubpageTabs,
} from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId, isCurrentBrandRecord } from '../../../../utils/currentBrand';
import { canReadRoute, hasConfiguredPermissions } from '../../../../utils/routePermissions';

const ACCOUNT_TABS = [
    { id: 'accounts', label: 'Account' },
    { id: 'permissions', label: 'Permission' },
];

const AUTO_REFRESH_INTERVAL_MS = 3 * 60 * 1000;

const EMPTY_FORM = {
    orderNum: '',
    name: '',
    username: '',
    password: '',
    maxDeviceSessions: 1,
    twoFactorEnabled: false,
    telegramBotId: '',
    telegramChatIds: [''],
    roleId: '',
    brandId: '',
    subBrandIds: [],
};

function getId(value) {
    return value?._id || value || '';
}

function getAccountSubBrands(account) {
    if (account.subBrandIds?.length) return account.subBrandIds;
    return account.subBrandId ? [account.subBrandId] : [];
}

function getAccountTelegramIds(account) {
    const ids = Array.isArray(account?.telegramChatIds)
        ? account.telegramChatIds.map((id) => String(id || '').trim()).filter(Boolean)
        : [];
    if (ids.length) return ids;
    const single = String(account?.telegramChatId || '').trim();
    return single ? [single] : [];
}

function isStaffRole(role) {
    return [role?.code, role?.name]
        .some((value) => String(value || '').trim().toUpperCase() === 'STAFF');
}

function formatOtpCountdown(expiresAt, nowMs) {
    const remainingSeconds = Math.max(0, Math.floor((new Date(expiresAt).getTime() - nowMs) / 1000));
    const minutes = Math.floor(remainingSeconds / 60);
    const seconds = remainingSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

const Accounts = () => {
    const { activeTab, setActiveTab, visibleTabs, canPerform, isSuperAdmin } = useSubpageTabs(
        Route.settings.account,
        ACCOUNT_TABS,
        'accounts',
    );
    const canReadAccountsTab = visibleTabs.some((tab) => tab.id === 'accounts');
    const currentBrandId = getCurrentBrandId();
    const [accounts, setAccounts] = useState([]);
    const [brands, setBrands] = useState([]);
    const [subBrands, setSubBrands] = useState([]);
    const [roles, setRoles] = useState([]);
    const [bots, setBots] = useState([]);
    const [selectedAccount, setSelectedAccount] = useState(null);
    const [search, setSearch] = useState('');
    const [permissions, setPermissions] = useState({});
    const [defaultPage, setDefaultPage] = useState('');
    const [loadingPermissions, setLoadingPermissions] = useState(false);
    const [savingPermissions, setSavingPermissions] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshingLive, setRefreshingLive] = useState(false);
    const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [message, setMessage] = useState('');
    const [formAccount, setFormAccount] = useState(null);
    const [form, setForm] = useState(EMPTY_FORM);
    const [actionMenuId, setActionMenuId] = useState('');
    const [actionMenuPosition, setActionMenuPosition] = useState(null);
    const actionButtonRef = useRef(null);
    const [historyTarget, setHistoryTarget] = useState(null);
    const [history, setHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [deviceActionTarget, setDeviceActionTarget] = useState(null);
    const [deviceSessions, setDeviceSessions] = useState([]);
    const [selectedDeviceSessionId, setSelectedDeviceSessionId] = useState('');
    const [deviceSessionsLoading, setDeviceSessionsLoading] = useState(false);
    const [deviceSessionsError, setDeviceSessionsError] = useState('');
    const [deviceActionBusy, setDeviceActionBusy] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);

    const refresh = useCallback(async ({ silent = false } = {}) => {
        if (silent) {
            setRefreshingLive(true);
        } else {
            setLoading(true);
            setError('');
        }
        try {
            const [accountRows, brandRows, subBrandRows, roleRows, botRows] = await Promise.all([
                listAccounts({ includeAllBrands: canReadAccountsTab, order: 'desc' }),
                listBrands({ includeAllBrands: isSuperAdmin }),
                listSubBrands('', true, { includeAllBrands: isSuperAdmin }),
                listRoles({ includeAccountCounts: true, includeAllBrands: isSuperAdmin }),
                listTelegramBots(isSuperAdmin),
            ]);
            setAccounts(accountRows);
            setBrands(brandRows);
            setSubBrands(subBrandRows);
            setRoles(roleRows);
            setBots(botRows);
            const updatedNow = Date.now();
            setNowMs(updatedNow);
            setLastUpdatedAt(updatedNow);
        } catch (requestError) {
            if (!silent) {
                setError(requestError.message || 'Could not load Accounts');
            }
        } finally {
            if (silent) {
                setRefreshingLive(false);
            } else {
                setLoading(false);
            }
        }
    }, [canReadAccountsTab, isSuperAdmin]);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // Auto-update account online status, device counts, and unexpired OTP every 3 minutes
    useEffect(() => {
        const intervalId = window.setInterval(() => {
            refresh({ silent: true });
        }, AUTO_REFRESH_INTERVAL_MS);
        return () => window.clearInterval(intervalId);
    }, [refresh]);

    const hasActiveOtps = useMemo(
        () => accounts.some((account) => (
            account.activeOtp?.code && new Date(account.activeOtp.expiresAt).getTime() > nowMs
        )),
        [accounts, nowMs],
    );

    useEffect(() => {
        if (!hasActiveOtps) return undefined;
        const timerId = window.setInterval(() => setNowMs(Date.now()), 1000);
        return () => window.clearInterval(timerId);
    }, [hasActiveOtps]);

    useEffect(() => {
        const accountId = deviceActionTarget?.account?._id;
        if (!accountId) return undefined;
        let active = true;
        let hasLoaded = false;
        const loadDevices = async () => {
            if (!hasLoaded) setDeviceSessionsLoading(true);
            try {
                const devices = await listAccountDeviceSessions(accountId);
                if (!active) return;
                hasLoaded = true;
                setDeviceSessions(devices);
                setSelectedDeviceSessionId((current) => (
                    current && devices.some((device) => device.sessionId === current)
                        ? current
                        : ''
                ));
                setDeviceSessionsError('');
            } catch (requestError) {
                hasLoaded = true;
                if (active) {
                    setDeviceSessionsError(requestError.message || 'Could not load Account devices');
                }
            } finally {
                if (active) setDeviceSessionsLoading(false);
            }
        };
        void loadDevices();
        const intervalId = window.setInterval(loadDevices, 5000);
        return () => {
            active = false;
            window.clearInterval(intervalId);
        };
    }, [deviceActionTarget]);

    const filteredAccounts = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return accounts.filter((account) => !query || [
            account.accountId,
            account.name,
            account.username,
            account.usernameDisplay,
            account.roleId?.name,
            account.brandId?.name,
            ...getAccountSubBrands(account).map((subBrand) => subBrand?.name),
            account.telegramBotId?.name,
            ...getAccountTelegramIds(account),
            account.isOnline ? 'online' : 'offline',
            account.isActive ? 'active' : 'disabled',
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [accounts, search]);

    const availableDefaultPageOptions = useMemo(() => DEFAULT_PAGE_OPTIONS.filter(({ path }) => (
        !hasConfiguredPermissions(permissions) || canReadRoute(path, permissions)
    )), [permissions]);

    const pageSize = 10;
    const pageCount = Math.max(1, Math.ceil(filteredAccounts.length / pageSize));
    const pageRows = filteredAccounts.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const firstItem = filteredAccounts.length ? (currentPage - 1) * pageSize + 1 : 0;
    const lastItem = Math.min(currentPage * pageSize, filteredAccounts.length);

    useEffect(() => setCurrentPage(1), [search]);
    useEffect(() => setCurrentPage((page) => Math.min(page, pageCount)), [pageCount]);

    useEffect(() => {
        if (!actionMenuId) {
            setActionMenuPosition(null);
            return undefined;
        }

        const updatePosition = () => {
            if (!actionButtonRef.current) return;
            const rect = actionButtonRef.current.getBoundingClientRect();
            const menuHeight = 250;
            const spaceBelow = window.innerHeight - rect.bottom - 8;
            const spaceAbove = rect.top - 8;
            const opensUp = spaceBelow < menuHeight && spaceAbove > spaceBelow;
            const maxHeight = Math.max(0, opensUp ? spaceAbove : spaceBelow);
            const width = 176;

            setActionMenuPosition({
                top: opensUp ? rect.top - Math.min(menuHeight, maxHeight) - 4 : rect.bottom + 4,
                left: Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8)),
                maxHeight,
            });
        };
        const closeOnScroll = () => setActionMenuId('');

        updatePosition();
        window.addEventListener('resize', updatePosition);
        document.addEventListener('scroll', closeOnScroll, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            document.removeEventListener('scroll', closeOnScroll, true);
        };
    }, [actionMenuId]);

    const openCreate = () => {
        const activeBrandId = getCurrentBrandId();
        const matchingBrands = activeBrandId ? filterCurrentBrandRecords(brands, activeBrandId) : brands;
        const defaultBrandId = matchingBrands[0]?._id || brands[0]?._id || '';
        setFormAccount({});
        setForm({
            ...EMPTY_FORM,
            orderNum: accounts
                .filter((account) => getId(account.brandId) === defaultBrandId)
                .reduce((highest, account) => Math.max(highest, Number(account.orderNum) || 0), 0) + 1,
            brandId: defaultBrandId,
        });
        setError('');
    };

    const openEdit = (account) => {
        const existingTelegramIds = getAccountTelegramIds(account);
        setFormAccount(account);
        setForm({
            orderNum: account.orderNum || '',
            name: account.name || '',
            username: account.usernameDisplay || account.username || '',
            password: '',
            maxDeviceSessions: Number(account.maxDeviceSessions) || 1,
            twoFactorEnabled: Boolean(account.twoFactorEnabled),
            telegramBotId: getId(account.telegramBotId),
            telegramChatIds: existingTelegramIds.length ? existingTelegramIds : [''],
            roleId: getId(account.roleId),
            brandId: getId(account.brandId),
            subBrandIds: getAccountSubBrands(account).map(getId),
        });
        setError('');
    };

    const closeForm = () => {
        if (!saving) setFormAccount(null);
    };

    const addTelegramChatIdRow = () => {
        setForm((value) => ({
            ...value,
            telegramChatIds: [...(value.telegramChatIds || []), ''],
        }));
    };

    const updateTelegramChatIdRow = (index, chatIdValue) => {
        setForm((value) => ({
            ...value,
            telegramChatIds: (value.telegramChatIds || []).map((entry, idx) => (
                idx === index ? chatIdValue : entry
            )),
        }));
    };

    const removeTelegramChatIdRow = (index) => {
        setForm((value) => {
            const next = (value.telegramChatIds || []).filter((_, idx) => idx !== index);
            return {
                ...value,
                telegramChatIds: next.length ? next : [''],
            };
        });
    };

    const handleFormSubmit = async (event) => {
        event.preventDefault();
        setError('');
        setMessage('');
        if (!form.brandId || !form.roleId) {
            setError('Select a Brand and Role');
            return;
        }
        if (!form.name.trim()) {
            setError(isStaffRole(roles.find((role) => role._id === form.roleId))
                ? 'Select a Name'
                : 'Enter a Name');
            return;
        }
        const cleanedTelegramIds = (form.telegramChatIds || [])
            .map((id) => String(id || '').trim())
            .filter(Boolean);
        if (cleanedTelegramIds.some((id) => !/^-?\d{1,20}$/.test(id))) {
            setError('Telegram ID must contain only digits and may start with a minus sign');
            return;
        }
        if (form.twoFactorEnabled && (!form.telegramBotId || !cleanedTelegramIds.length)) {
            setError('Select a Telegram Bot and enter at least one Telegram ID to enable 2FA');
            return;
        }
        setSaving(true);
        const values = {
            orderNum: form.orderNum,
            name: form.name,
            username: form.username,
            password: form.password,
            maxDeviceSessions: form.maxDeviceSessions,
            twoFactorEnabled: form.twoFactorEnabled,
            telegramBotId: form.telegramBotId || null,
            telegramChatIds: form.telegramBotId ? cleanedTelegramIds : [],
            telegramChatId: form.telegramBotId ? (cleanedTelegramIds[0] || '') : '',
            roleId: form.roleId,
            brandId: form.brandId,
            subBrandIds: form.subBrandIds,
        };
        try {
            const account = formAccount?._id
                ? await updateAccount(formAccount._id, values)
                : await createAccount(values);
            const previousRoleId = formAccount?._id ? getId(formAccount.roleId) : '';
            const nextRoleId = form.roleId;
            if (previousRoleId !== nextRoleId) {
                const roleCountChanges = {};
                if (previousRoleId) roleCountChanges[previousRoleId] = -1;
                roleCountChanges[nextRoleId] = (roleCountChanges[nextRoleId] || 0) + 1;
                setRoles((rows) => rows.map((role) => {
                    const change = roleCountChanges[role._id] || 0;
                    return change
                        ? { ...role, accountCount: Math.max(0, (Number(role.accountCount) || 0) + change) }
                        : role;
                }));
            }
            if (formAccount?._id) {
                setAccounts((rows) => rows
                    .map((row) => row._id === account._id ? account : row)
                    .sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0)));
                setMessage(`Account ${account.accountId} updated.`);
            } else {
                setAccounts((rows) => [account, ...rows]
                    .sort((left, right) => Number(right.orderNum || 0) - Number(left.orderNum || 0)));
                setMessage(`Account ${account.accountId} created and left Disabled.`);
            }
            setFormAccount(null);
        } catch (requestError) {
            setError(requestError.message || 'Could not save this Account');
        } finally {
            setSaving(false);
        }
    };

    const toggleStatus = async (account) => {
        setError('');
        setMessage('');
        setActionMenuId('');
        try {
            const updated = await setAccountActive(account._id, !account.isActive);
            setAccounts((rows) => rows.map((row) => row._id === updated._id ? updated : row));
            setMessage(`Account ${updated.accountId} ${updated.isActive ? 'activated' : 'blocked'}.`);
        } catch (requestError) {
            setError(requestError.message || 'Could not change Account status');
        }
    };

    const openPermissions = async (account) => {
        setSelectedAccount(account);
        setActiveTab('permissions');
        setActionMenuId('');
        setLoadingPermissions(true);
        setError('');
        setDefaultPage('');
        try {
            const settings = await getAccountPermissions(account._id);
            const loadedPermissions = settings.permissions || {};
            setPermissions(loadedPermissions);
            setDefaultPage(settings.defaultPage && canReadRoute(settings.defaultPage, loadedPermissions)
                ? settings.defaultPage
                : '');
        } catch (requestError) {
            setError(requestError.message || 'Could not load Account permissions');
        } finally {
            setLoadingPermissions(false);
        }
    };

    const togglePermission = (path, action) => {
        const current = permissions;
        const nextPermissions = { ...current };
        nextPermissions[path] = {
            ...(action === 'read' && current[path]?.read
                ? Object.fromEntries(PERMISSION_ACTIONS.map((item) => [item.id, false]))
                : current[path]),
            [action]: !current[path]?.[action],
        };
        if (defaultPage && !canReadRoute(defaultPage, nextPermissions)) setDefaultPage('');
        setPermissions(nextPermissions);
    };

    const handleSavePermissions = async () => {
        if (!selectedAccount) return;
        if (defaultPage && !canReadRoute(defaultPage, permissions)) {
            setError('The selected default page must have Read access.');
            return;
        }
        setSavingPermissions(true);
        setError('');
        setMessage('');
        try {
            const saved = await updateAccountPermissions(selectedAccount._id, permissions, defaultPage);
            setPermissions(saved.permissions);
            setDefaultPage(saved.defaultPage || '');
            setMessage(`Permissions saved for ${selectedAccount.accountId}. The Account must sign in again for changes to take effect.`);
        } catch (requestError) {
            setError(requestError.message || 'Could not save permissions');
        } finally {
            setSavingPermissions(false);
        }
    };

    const openHistory = async (account) => {
        setHistoryTarget(account);
        setHistory([]);
        setHistoryLoading(true);
        setError('');
        setActionMenuId('');
        try {
            setHistory(await listAccountHistory(account._id));
        } catch (requestError) {
            setError(requestError.message || 'Could not load Account history');
        } finally {
            setHistoryLoading(false);
        }
    };

    const openDeviceAction = (account, action) => {
        setActionMenuId('');
        setDeviceActionTarget({ account, action });
        setDeviceSessions([]);
        setSelectedDeviceSessionId('');
        setDeviceSessionsError('');
    };

    const confirmDeviceAction = async () => {
        if (!deviceActionTarget || !selectedDeviceSessionId) return;
        const device = deviceSessions.find(
            (item) => item.sessionId === selectedDeviceSessionId,
        );
        if (!device) {
            setDeviceSessionsError('Select an active device before continuing.');
            return;
        }
        const action = deviceActionTarget.action;
        const actionLabel = action === 'logout' ? 'force logout' : 'force reload';
        if (!window.confirm(
            `Are you sure you want to ${actionLabel} ${device.deviceLabel} (${device.ipAddress || 'IP unavailable'})?`,
        )) return;

        setDeviceActionBusy(true);
        setDeviceSessionsError('');
        setError('');
        try {
            await sendAccountSessionCommand(
                deviceActionTarget.account._id,
                selectedDeviceSessionId,
                action,
            );
            setMessage(
                `${action === 'logout' ? 'Force logout' : 'Force reload'} was sent to ${device.deviceLabel}.`,
            );
            setDeviceActionTarget(null);
            await refresh({ silent: true });
        } catch (requestError) {
            setDeviceSessionsError(requestError.message || 'Could not apply the device action.');
        } finally {
            setDeviceActionBusy(false);
        }
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        setError('');
        try {
            await deleteAccount(deleteTarget._id);
            setAccounts((rows) => rows.filter((row) => row._id !== deleteTarget._id));
            const deletedRoleId = getId(deleteTarget.roleId);
            setRoles((rows) => rows.map((role) => role._id === deletedRoleId
                ? { ...role, accountCount: Math.max(0, (Number(role.accountCount) || 0) - 1) }
                : role));
            setMessage(`Account ${deleteTarget.accountId} deleted.`);
            setDeleteTarget(null);
        } catch (requestError) {
            setError(requestError.message || 'Could not delete Account');
            setDeleteTarget(null);
        }
    };

    const selectedBrand = form.brandId;
    const brandFiltered = currentBrandId ? filterCurrentBrandRecords(brands, currentBrandId) : brands;
    const selectableBrands = isSuperAdmin || !brandFiltered.length ? brands : brandFiltered;
    const availableSubBrands = subBrands.filter((item) => getId(item.brandId) === selectedBrand);
    const currentFormRoleId = formAccount?._id ? getId(formAccount.roleId) : '';
    const availableRoles = roles.filter((role) => getId(role.brandId) === selectedBrand
        && (role._id === currentFormRoleId || Number(role.accountCount) < Number(role.userLimit)));
    const isSelectedRoleStaff = isStaffRole(roles.find((role) => role._id === form.roleId));
    const usedStaffNames = accounts
        .filter((account) => getId(account.brandId) === selectedBrand
            && isStaffRole(account.roleId)
            && String(account._id) !== String(formAccount?._id || ''))
        .map((account) => account.name);
    const availableBots = bots.filter((item) => getId(item.brandId) === selectedBrand);
    const isInCurrentBrand = (account) => isCurrentBrandRecord(account, currentBrandId);
    const canEditAccount = (account) => !account.isSuperAdmin
        && canPerform('edit')
        && (isSuperAdmin || isInCurrentBrand(account));

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <div className="flex min-h-0 flex-1 flex-col">
                <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold leading-tight text-gray-800">Account / Permission</h1>
                        {activeTab === 'accounts' && (
                            <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                                    <span className={`h-1.5 w-1.5 rounded-full bg-emerald-500 ${refreshingLive ? 'animate-ping' : 'animate-pulse'}`} />
                                    Auto-update 3 នាទីម្តង
                                </span>
                                {lastUpdatedAt && (
                                    <span>Last sync: {new Date(lastUpdatedAt).toLocaleTimeString()}</span>
                                )}
                            </p>
                        )}
                    </div>
                    {activeTab === 'accounts' && (
                        <div className="flex w-full flex-wrap items-center gap-2.5 sm:w-auto">
                            {canPerform('create') && (
                                <>
                                    <form
                                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 sm:w-64 sm:flex-none"
                                        onSubmit={(event) => event.preventDefault()}
                                    >
                                        <FaSearch className="shrink-0 text-gray-400" />
                                        <input
                                            value={search}
                                            onChange={(event) => setSearch(event.target.value)}
                                            placeholder="Search account..."
                                            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                                        />
                                    </form>
                                    <button
                                        type="button"
                                        onClick={() => refresh({ silent: true })}
                                        disabled={loading || refreshingLive}
                                        title="Refresh now"
                                        className="inline-flex items-center gap-2 rounded-[5px] border border-gray-300 bg-white px-3 py-2.5 text-sm font-semibold text-gray-700 transition hover:bg-gray-100 disabled:opacity-60"
                                    >
                                        <FaSyncAlt className={refreshingLive ? 'animate-spin text-blue-700' : ''} />
                                        <span className="hidden sm:inline">Refresh</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={openCreate}
                                        className="flex shrink-0 items-center justify-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                                    >
                                        <FaPlus /> Create Account
                                    </button>
                                </>
                            )}
                        </div>
                    )}
                </header>

                {message && <div className="mt-3 shrink-0 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</div>}
                {error && (
                    <div className="mt-3 flex shrink-0 items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={() => refresh()} className="shrink-0 font-semibold underline">Try again</button>
                    </div>
                )}

                <div className="mt-4 flex shrink-0 items-center gap-2 border-b border-gray-200 select-none" role="tablist" aria-label="Account management">
                    {visibleTabs.map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={activeTab === tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className={`rounded-t-[5px] border-b-2 px-5 py-2.5 text-sm font-semibold transition ${activeTab === tab.id
                                ? 'border-blue-950 bg-white text-blue-950'
                                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'}`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs.map((tab) => tab.id)}
                    className="flex min-h-0 min-w-0 flex-1 flex-col"
                >
                    {activeTab === 'accounts' ? (
                        <>
                            <section className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm">
                                <table className="min-w-full whitespace-nowrap text-left text-xs">
                                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                                        <tr>
                                            <th className="px-3 py-3">ID Account</th>
                                            <th className="px-3 py-3">Order num</th>
                                            <th className="px-3 py-3">Name</th>
                                            <th className="px-3 py-3">Username</th>
                                            <th className="px-3 py-3">Status Account</th>
                                            <th className="px-3 py-3">2FA</th>
                                            <th className="px-3 py-3">OTP</th>
                                            <th className="px-3 py-3">Max Devices</th>
                                            <th className="px-3 py-3">Telegram Bot</th>
                                            <th className="px-3 py-3">Role</th>
                                            <th className="px-3 py-3">Brand</th>
                                            <th className="px-3 py-3">Subbrand</th>
                                            <th className="px-3 py-3">Status</th>
                                            <th className="px-3 py-3 text-right">Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                        {loading && <tr><td colSpan="14" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                                        {!loading && pageRows.map((account) => {
                                            const maxDevices = Number(account.maxDeviceSessions) || 1;
                                            const onlineCount = Number(account.onlineDeviceCount) || 0;
                                            const telegramIds = getAccountTelegramIds(account);
                                            const activeOtp = account.activeOtp?.code
                                                && new Date(account.activeOtp.expiresAt).getTime() > nowMs
                                                ? account.activeOtp
                                                : null;

                                            return (
                                                <tr key={account._id} className="hover:bg-gray-50">
                                                    <td className="px-3 py-2 font-mono">{account.accountId}</td>
                                                    <td className="px-3 py-2">{account.orderNum ?? '—'}</td>
                                                    <td className="px-3 py-2 font-semibold">{account.name}</td>
                                                    <td className="px-3 py-2">{account.usernameDisplay || account.username}</td>
                                                    <td className="px-3 py-2">
                                                        {account.isOnline ? (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                                                                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
                                                                Online
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-500">
                                                                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                                                                Offline
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">{account.twoFactorEnabled ? 'Enabled' : 'Disabled'}</td>
                                                    <td className="px-3 py-2">
                                                        {activeOtp ? (
                                                            <span
                                                                title={`Expires in ${formatOtpCountdown(activeOtp.expiresAt, nowMs)}`}
                                                                className="inline-flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs font-bold tracking-wider text-blue-900"
                                                            >
                                                                <span>{activeOtp.code}</span>
                                                                <span className="text-[10px] font-semibold text-blue-600">
                                                                    {formatOtpCountdown(activeOtp.expiresAt, nowMs)}
                                                                </span>
                                                            </span>
                                                        ) : (
                                                            <span className="text-slate-400">—</span>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2 font-mono font-semibold">
                                                        <span className="text-slate-800">{maxDevices}</span>
                                                        <span className="mx-1 text-slate-400">/</span>
                                                        <span className={onlineCount > 0 ? 'text-emerald-700' : 'text-slate-500'}>
                                                            {onlineCount}
                                                        </span>
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <div>{account.telegramBotId?.name || '—'}</div>
                                                        {telegramIds.length > 0 && (
                                                            <div className="mt-0.5 text-[10px] text-slate-500" title={telegramIds.join(', ')}>
                                                                ID: {telegramIds[0]}
                                                            </div>
                                                        )}
                                                    </td>
                                                    <td className="px-3 py-2">{account.roleId?.name || '—'}</td>
                                                    <td className="px-3 py-2">{account.brandId?.name || '—'}</td>
                                                    <td className="px-3 py-2">{getAccountSubBrands(account).map((subBrand) => subBrand?.name).filter(Boolean).join(', ') || '—'}</td>
                                                    <td className="px-3 py-2">
                                                        <span className={`rounded-full px-2 py-1 text-[10px] font-bold ${account.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                                                            {account.isActive ? 'Active' : 'Disabled'}
                                                        </span>
                                                    </td>
                                                    <td className="relative px-3 py-2 text-right">
                                                        {(canEditAccount(account) || (isInCurrentBrand(account) && (canPerform('delete')
                                                            || canPerform('history')
                                                            || canPerform('permissions')
                                                            || canPerform(account.isActive ? 'block' : 'activate')))) && (
                                                                <button
                                                                    ref={actionMenuId === account._id ? actionButtonRef : null}
                                                                    type="button"
                                                                    onClick={() => setActionMenuId((id) => id === account._id ? '' : account._id)}
                                                                    aria-label={`Actions for ${account.name}`}
                                                                    aria-expanded={actionMenuId === account._id}
                                                                    className="rounded border border-gray-200 bg-white p-2 text-gray-600 hover:bg-gray-100"
                                                                >
                                                                    <FaEllipsisV />
                                                                </button>
                                                            )}
                                                        {actionMenuId === account._id && actionMenuPosition && createPortal(
                                                            <div
                                                                className="fixed z-[9999] min-w-44 overflow-y-auto rounded-[5px] border border-gray-200 bg-white py-1 text-left shadow-lg"
                                                                style={{
                                                                    top: actionMenuPosition.top,
                                                                    left: actionMenuPosition.left,
                                                                    maxHeight: actionMenuPosition.maxHeight,
                                                                }}
                                                            >
                                                                {isInCurrentBrand(account) && canPerform(account.isActive ? 'block' : 'activate') && (
                                                                    <button type="button" onClick={() => toggleStatus(account)} className="w-full px-3 py-2 text-left hover:bg-gray-50">
                                                                        {account.isActive ? 'Block' : 'Activate Account'}
                                                                    </button>
                                                                )}
                                                                {canEditAccount(account) && <button type="button" onClick={() => { setActionMenuId(''); openEdit(account); }} className="w-full px-3 py-2 text-left hover:bg-gray-50">Edit</button>}
                                                                {canEditAccount(account) && (
                                                                    <>
                                                                        <button type="button" onClick={() => openDeviceAction(account, 'logout')} className="w-full px-3 py-2 text-left text-rose-700 hover:bg-rose-50">
                                                                            Force Logout
                                                                        </button>
                                                                        <button type="button" onClick={() => openDeviceAction(account, 'reload')} className="w-full px-3 py-2 text-left text-amber-800 hover:bg-amber-50">
                                                                            Force Reload
                                                                        </button>
                                                                    </>
                                                                )}
                                                                {isInCurrentBrand(account) && canPerform('history') && <button type="button" onClick={() => openHistory(account)} className="w-full px-3 py-2 text-left hover:bg-gray-50">History</button>}
                                                                {isInCurrentBrand(account) && canPerform('permissions') && (
                                                                    <button type="button" onClick={() => openPermissions(account)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-gray-50">
                                                                        <FaUserShield /> Permissions
                                                                    </button>
                                                                )}
                                                                {isInCurrentBrand(account) && canPerform('delete') && <button type="button" onClick={() => { setActionMenuId(''); setDeleteTarget(account); }} className="w-full px-3 py-2 text-left text-rose-700 hover:bg-rose-50">Delete Account</button>}
                                                            </div>,
                                                            document.body,
                                                        )}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {!loading && !error && !filteredAccounts.length && <tr><td colSpan="14" className="p-6 text-center text-gray-500">No Accounts found</td></tr>}
                                    </tbody>
                                </table>
                            </section>
                            <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500 select-none">
                                <p>Total Accounts: <span className="ml-2">{filteredAccounts.length}</span></p>
                                <div className="flex items-center gap-3">
                                    <p>{firstItem} - {lastItem} of {filteredAccounts.length}</p>
                                    <div className="flex items-center gap-1">
                                        <button type="button" disabled={currentPage <= 1} onClick={() => setCurrentPage((page) => page - 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Previous page"><MdKeyboardArrowLeft /></button>
                                        <button type="button" disabled={currentPage >= pageCount} onClick={() => setCurrentPage((page) => page + 1)} className="rounded-full p-1 text-2xl hover:bg-gray-200 disabled:opacity-40" aria-label="Next page"><MdKeyboardArrowRight /></button>
                                    </div>
                                </div>
                            </footer>
                        </>
                    ) : (
                        <section className="mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-[5px] border border-gray-200 bg-white shadow-sm">
                            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-gray-200 p-4">
                                <div>
                                    <h2 className="font-semibold text-gray-800">Page permissions</h2>
                                    <p className="mt-1 text-xs text-gray-500">
                                        {selectedAccount ? `${selectedAccount.name} · ${selectedAccount.accountId}` : 'Select Permissions from an Account action menu to edit its access.'}
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500">
                                        When any page permissions are set, only pages with Read enabled are available. An empty permission set keeps existing unrestricted access.
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500">
                                        Tabs are listed under their page. Grant Read on the page and tab; a tab group stays unrestricted until one of its tab permissions is configured.
                                    </p>
                                    <p className="mt-1 text-xs text-gray-500">
                                        Create and edit forms inherit their parent page action unless you configure the form route directly.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    <label className="text-xs font-semibold text-gray-700">
                                        Default start page
                                        <CustomSelect
                                            value={defaultPage}
                                            onChange={setDefaultPage}
                                            options={[
                                                {
                                                    value: '',
                                                    label: hasConfiguredPermissions(permissions)
                                                        ? 'First permitted page'
                                                        : 'System Home',
                                                },
                                                ...availableDefaultPageOptions.map(({ path, label }) => ({ value: path, label })),
                                            ]}
                                            placeholder="Select start page"
                                            className="mt-1 min-w-56"
                                            showArrow
                                            disabled={!selectedAccount || loadingPermissions}
                                        />
                                    </label>
                                    {canPerform('permissions') && (
                                        <button type="button" onClick={handleSavePermissions} disabled={!selectedAccount || savingPermissions || loadingPermissions} className="rounded-[5px] bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                                            {savingPermissions ? 'Saving…' : 'Save Permissions'}
                                        </button>
                                    )}
                                </div>
                            </div>
                            {!selectedAccount ? (
                                <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-gray-500">
                                    Choose an Account and select <strong className="mx-1">Permissions</strong> in its Actions menu.
                                </div>
                            ) : loadingPermissions ? (
                                <p className="p-6 text-center text-sm text-gray-500">Loading permissions…</p>
                            ) : (
                                <PermissionMatrix
                                    permissions={permissions}
                                    onToggle={togglePermission}
                                    disabled={loadingPermissions || savingPermissions}
                                />
                            )}
                        </section>
                    )}
                </HorizontalTabPanel>
            </div>

            {formAccount !== null && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="account-form-title">
                    <form onSubmit={handleFormSubmit} className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-[5px] bg-white shadow-2xl">
                        <header className="border-b border-gray-200 px-5 py-4">
                            <h2 id="account-form-title" className="text-lg font-bold text-gray-800">{formAccount?._id ? `Edit Account ${formAccount.accountId}` : 'Create Account'}</h2>
                            {!formAccount?._id && <p className="mt-1 text-xs text-amber-700">New Accounts start Disabled and must be activated from Actions.</p>}
                        </header>
                        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
                            {error && <p className="rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="text-xs font-semibold text-gray-700">
                                    ID Account
                                    <input value={formAccount?._id ? formAccount.accountId : 'Generated automatically'} readOnly className="mt-1.5 w-full rounded-[5px] border border-gray-200 bg-gray-100 px-3 py-2 font-mono text-sm font-normal text-gray-500" />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Order num
                                    <input type="number" min="1" step="1" value={form.orderNum} onChange={(event) => setForm((value) => ({ ...value, orderNum: event.target.value }))} readOnly={!formAccount?._id} required className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500 read-only:bg-gray-100 read-only:text-gray-500" />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Name *
                                    {isSelectedRoleStaff ? (
                                        <NameSelect
                                            value={form.name}
                                            onChange={(name) => setForm((value) => ({ ...value, name }))}
                                            disabled={saving}
                                            placeholder="Select Name"
                                            excludeNames={usedStaffNames}
                                            className="mt-1.5"
                                            autoSelectAccountName={false}
                                        />
                                    ) : (
                                        <input value={form.name} onChange={(event) => setForm((value) => ({ ...value, name: event.target.value }))} maxLength="120" required className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500" />
                                    )}
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Username *
                                    <input value={form.username} onChange={(event) => setForm((value) => ({ ...value, username: event.target.value }))} minLength="3" maxLength="64" required autoComplete="username" className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500" />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Password {formAccount?._id ? '(leave blank to keep current)' : '*'}
                                    <input type="password" value={form.password} onChange={(event) => setForm((value) => ({ ...value, password: event.target.value }))} minLength="8" maxLength="128" required={!formAccount?._id} autoComplete={formAccount?._id ? 'new-password' : 'new-password'} className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500" />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Maximum Devices
                                    <input
                                        type="number"
                                        min="1"
                                        max="20"
                                        step="1"
                                        value={form.maxDeviceSessions}
                                        onChange={(event) => setForm((value) => ({ ...value, maxDeviceSessions: event.target.value }))}
                                        required
                                        className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                    />
                                    <span className="mt-1 block font-normal text-gray-500">New logins beyond this limit sign out the oldest device. Lowering the limit signs out excess devices.</span>
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Brand *
                                    <CustomSelect
                                        value={form.brandId}
                                        onChange={(brandId) => setForm((value) => ({
                                            ...value,
                                            brandId,
                                            ...(!formAccount?._id ? {
                                                orderNum: accounts
                                                    .filter((account) => getId(account.brandId) === brandId)
                                                    .reduce((highest, account) => Math.max(highest, Number(account.orderNum) || 0), 0) + 1,
                                            } : {}),
                                            roleId: '',
                                            subBrandIds: [],
                                            telegramBotId: '',
                                            telegramChatIds: [''],
                                            twoFactorEnabled: false,
                                        }))}
                                        options={[
                                            { value: '', label: 'Select Brand' },
                                            ...selectableBrands.map((brand) => ({ value: brand._id, label: brand.name })),
                                        ]}
                                        placeholder="Select Brand"
                                        ariaRequired
                                        className="mt-1.5"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Role *
                                    <CustomSelect
                                        value={form.roleId}
                                        onChange={(roleId) => setForm((value) => {
                                            const previousRole = roles.find((role) => role._id === value.roleId);
                                            const nextRole = roles.find((role) => role._id === roleId);
                                            return {
                                                ...value,
                                                roleId,
                                                ...(isStaffRole(nextRole) && !isStaffRole(previousRole) ? { name: '' } : {}),
                                            };
                                        })}
                                        options={[
                                            { value: '', label: 'Select Role' },
                                            ...availableRoles.map((role) => ({ value: role._id, label: role.name })),
                                        ]}
                                        placeholder="Select Role"
                                        ariaRequired
                                        className="mt-1.5"
                                    />
                                    <span className="mt-1 block font-normal text-gray-500">
                                        Account inherits the Role's default permissions. You can edit them from Actions → Permissions.
                                    </span>
                                </label>
                                <label className="text-xs font-semibold text-gray-700">
                                    Subbrands
                                    <CustomSelect
                                        value={form.subBrandIds}
                                        onChange={(subBrandIds) => setForm((value) => ({ ...value, subBrandIds }))}
                                        options={availableSubBrands.map((subBrand) => ({ value: subBrand._id, label: subBrand.name }))}
                                        placeholder="No Subbrand"
                                        multiple
                                        clearable
                                        className="mt-1.5"
                                    />
                                </label>
                                <label className="text-xs font-semibold text-gray-700 sm:col-span-2">
                                    Telegram Bot
                                    <CustomSelect
                                        value={form.telegramBotId}
                                        onChange={(telegramBotId) => setForm((value) => ({
                                            ...value,
                                            telegramBotId,
                                            ...(!telegramBotId ? { twoFactorEnabled: false, telegramChatIds: [''] } : {}),
                                        }))}
                                        options={[
                                            { value: '', label: 'No Telegram Bot' },
                                            ...availableBots.map((bot) => ({ value: bot._id, label: `${bot.name}` })),
                                        ]}
                                        placeholder="No Telegram Bot"
                                        className="mt-1.5"
                                    />
                                </label>
                                {form.telegramBotId && (
                                    <div className="sm:col-span-2 rounded-[5px] border border-slate-200 bg-slate-50/70 p-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-xs font-semibold text-gray-700">
                                                Telegram IDs {form.twoFactorEnabled ? '*' : ''}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={addTelegramChatIdRow}
                                                disabled={saving}
                                                className="inline-flex items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-800 hover:bg-blue-100 disabled:opacity-50"
                                            >
                                                <FaPlus className="text-[10px]" aria-hidden="true" /> Add Telegram ID
                                            </button>
                                        </div>
                                        <div className="mt-2 space-y-2">
                                            {(form.telegramChatIds || ['']).map((chatId, index) => (
                                                <div key={index} className="flex items-center gap-2">
                                                    <input
                                                        value={chatId}
                                                        onChange={(event) => updateTelegramChatIdRow(index, event.target.value)}
                                                        inputMode="numeric"
                                                        pattern="-?[0-9]{1,20}"
                                                        maxLength="20"
                                                        required={form.twoFactorEnabled && index === 0}
                                                        placeholder={`Telegram chat ID #${index + 1}`}
                                                        aria-label={`Telegram ID ${index + 1}`}
                                                        className="w-full rounded-[5px] border border-gray-200 bg-white px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                                    />
                                                    {(form.telegramChatIds?.length > 1 || chatId) && (
                                                        <button
                                                            type="button"
                                                            onClick={() => removeTelegramChatIdRow(index)}
                                                            disabled={saving}
                                                            aria-label={`Remove Telegram ID ${index + 1}`}
                                                            className="inline-flex h-9 shrink-0 items-center justify-center rounded-[5px] border border-rose-200 bg-white px-3 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                                        >
                                                            <FaTrashAlt aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                            <label className="flex cursor-pointer items-center gap-3 rounded-[5px] border border-gray-200 p-3 text-sm text-gray-700">
                                <input type="checkbox" checked={form.twoFactorEnabled} disabled={!form.telegramBotId} onChange={(event) => setForm((value) => ({ ...value, twoFactorEnabled: event.target.checked }))} className="h-4 w-4 accent-blue-900 disabled:opacity-50" />
                                Enable 2FA
                            </label>
                        </div>
                        <footer className="flex justify-end gap-2 border-t border-gray-200 px-5 py-4">
                            <button type="button" onClick={closeForm} disabled={saving} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                            <button type="submit" disabled={saving} className="rounded-[5px] bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">{saving ? 'Saving…' : 'Save Account'}</button>
                        </footer>
                    </form>
                </div>
            )}

            {historyTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="account-history-title">
                    <section className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[5px] bg-white shadow-2xl">
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="account-history-title" className="font-bold text-gray-800">Account History</h2>
                                <p className="mt-1 text-xs text-gray-500">{historyTarget.accountId} · {historyTarget.name}</p>
                            </div>
                            <button type="button" onClick={() => setHistoryTarget(null)} className="rounded border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50">Close</button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-auto p-5">
                            {historyLoading ? <p className="text-center text-sm text-gray-500">Loading history…</p> : (
                                <ol className="space-y-3">
                                    {history.map((item) => (
                                        <li key={item._id} className="rounded-[5px] border border-gray-200 p-3">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <strong className="text-sm capitalize text-gray-800">{item.action.replace(/_/g, ' ')}</strong>
                                                <time className="text-xs text-gray-500">{new Date(item.createdAt).toLocaleString()}</time>
                                            </div>
                                            {item.details && <p className="mt-1 text-xs text-gray-600">{item.details}</p>}
                                        </li>
                                    ))}
                                    {!history.length && <li className="text-center text-sm text-gray-500">No history recorded</li>}
                                </ol>
                            )}
                        </div>
                    </section>
                </div>
            )}

            {deviceActionTarget && (
                <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="account-device-action-title">
                    <section className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[5px] bg-white shadow-2xl">
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="account-device-action-title" className="font-bold text-gray-800">
                                    {deviceActionTarget.action === 'logout' ? 'Force Logout' : 'Force Reload'}
                                </h2>
                                <p className="mt-1 text-xs text-gray-500">
                                    {deviceActionTarget.account.accountId} · {deviceActionTarget.account.name}
                                </p>
                            </div>
                            <button type="button" onClick={() => setDeviceActionTarget(null)} disabled={deviceActionBusy} className="rounded border border-gray-200 px-3 py-1.5 text-sm hover:bg-gray-50 disabled:opacity-50">Close</button>
                        </header>
                        <div className="min-h-0 flex-1 overflow-auto p-5">
                            <p className="mb-3 text-sm text-gray-600">
                                Select a device. The action will be confirmed before it is sent.
                            </p>
                            {deviceSessionsLoading && !deviceSessions.length && (
                                <p className="py-6 text-center text-sm text-gray-500">Loading devices…</p>
                            )}
                            {!deviceSessionsLoading && !deviceSessions.length && (
                                <p className="rounded-lg border border-slate-200 bg-slate-50 p-5 text-center text-sm text-slate-500">
                                    This Account has no active device sessions.
                                </p>
                            )}
                            <div className="space-y-2">
                                {deviceSessions.map((device) => (
                                    <label
                                        key={device.sessionId}
                                        className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition ${
                                            selectedDeviceSessionId === device.sessionId
                                                ? 'border-blue-500 bg-blue-50'
                                                : 'border-gray-200 hover:bg-gray-50'
                                        }`}
                                    >
                                        <input
                                            type="radio"
                                            name="account-device-session"
                                            value={device.sessionId}
                                            checked={selectedDeviceSessionId === device.sessionId}
                                            onChange={() => setSelectedDeviceSessionId(device.sessionId)}
                                            disabled={deviceActionBusy}
                                            className="mt-1 h-4 w-4 accent-blue-900"
                                        />
                                        <span className="min-w-0 flex-1">
                                            <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-800">
                                                {device.deviceLabel}
                                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                                    device.isOnline
                                                        ? 'bg-emerald-100 text-emerald-800'
                                                        : 'bg-slate-100 text-slate-600'
                                                }`}>
                                                    {device.isOnline ? 'Online' : 'Offline'}
                                                </span>
                                            </span>
                                            <span className="mt-1 block break-all text-xs text-gray-500">
                                                IP: {device.ipAddress || 'Unavailable'} · Signed in: {new Date(device.createdAt).toLocaleString()}
                                            </span>
                                            <span className="mt-0.5 block text-xs text-gray-500">
                                                Last active: {new Date(device.lastSeenAt).toLocaleString()}
                                            </span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                            {deviceSessionsError && (
                                <p role="alert" className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                                    {deviceSessionsError}
                                </p>
                            )}
                        </div>
                        <footer className="flex justify-end gap-2 border-t border-gray-200 px-5 py-4">
                            <button type="button" onClick={() => setDeviceActionTarget(null)} disabled={deviceActionBusy} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">Cancel</button>
                            <button
                                type="button"
                                onClick={confirmDeviceAction}
                                disabled={!selectedDeviceSessionId || deviceActionBusy || deviceSessionsLoading}
                                className={`rounded-[5px] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                                    deviceActionTarget.action === 'logout'
                                        ? 'bg-rose-600 hover:bg-rose-700'
                                        : 'bg-amber-600 hover:bg-amber-700'
                                }`}
                            >
                                {deviceActionBusy
                                    ? 'Please wait…'
                                    : deviceActionTarget.action === 'logout'
                                        ? 'Force Logout'
                                        : 'Force Reload'}
                            </button>
                        </footer>
                    </section>
                </div>
            )}

            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/50 p-4" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
                    <section className="w-full max-w-md rounded-[5px] bg-white p-5 shadow-2xl">
                        <h2 id="delete-account-title" className="text-lg font-bold text-gray-800">Delete Account</h2>
                        <p className="mt-2 text-sm text-gray-600">Delete <strong>{deleteTarget.name}</strong> ({deleteTarget.accountId})? This cannot be undone.</p>
                        <div className="mt-5 flex justify-end gap-2">
                            <button type="button" onClick={() => setDeleteTarget(null)} className="rounded-[5px] border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50">Cancel</button>
                            <button type="button" onClick={confirmDelete} className="rounded-[5px] bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700">Delete Account</button>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
};

export default Accounts;
