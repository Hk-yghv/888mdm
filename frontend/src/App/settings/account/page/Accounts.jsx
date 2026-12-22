import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaEllipsisV, FaPlus, FaSearch, FaUserShield } from 'react-icons/fa';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import Route from '../../../../routes/Routes.json';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import NameSelect from '../../Name/components/NameSelect';
import { listBrands, listSubBrands } from '../../../../services/brands';
import {
    createAccount,
    deleteAccount,
    getAccountPermissions,
    listAccountHistory,
    listAccounts,
    setAccountActive,
    updateAccount,
    updateAccountPermissions,
} from '../../../../services/accounts';
import { listTelegramBots } from '../../../../services/lostModes';
import { listRoles } from '../../../../services/roles';
import {
    getPagePermissionActions,
    getSubpagePermissionKey,
    PAGE_SUBPAGE_PERMISSIONS,
    SubpageAccessDenied,
    useSubpageTabs,
} from '../../../../utils/pageTabPermissions';
import { filterCurrentBrandRecords, getCurrentBrandId, isCurrentBrandRecord } from '../../../../utils/currentBrand';
import { canReadRoute, hasConfiguredPermissions } from '../../../../utils/routePermissions';

const ACCOUNT_TABS = [
    { id: 'accounts', label: 'Account' },
    { id: 'permissions', label: 'Permission' },
];

const PERMISSION_ACTIONS = [
    { id: 'create', label: 'Create' },
    { id: 'edit', label: 'Edit' },
    { id: 'delete', label: 'Delete' },
    { id: 'approve', label: 'Approve' },
    { id: 'reject', label: 'Reject' },
    { id: 'activate', label: 'Activate' },
    { id: 'block', label: 'Block' },
    { id: 'history', label: 'History' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'print', label: 'Print' },
    { id: 'export', label: 'Export' },
    { id: 'calculate', label: 'Calculate' },
    { id: 'comment', label: 'Comment' },
    { id: 'portal_qr', label: 'Customer Portal QR' },
    { id: 'submit', label: 'Submit' },
    { id: 'cancel', label: 'Cancelled' },
    { id: 'enrole', label: 'Enrole Device' },
    { id: 'failed', label: 'Failed' },
    { id: 'payment', label: 'Payment' },
    { id: 'terminate', label: 'Terminate' },
    { id: 'link', label: 'Link' },
    { id: 'payment_schedule', label: 'Payment Schedule' },
    { id: 'confirm_redeem', label: 'Confirm Redeem' },
    { id: 'reject_redeem', label: 'Reject Redeem' },
    { id: 'confirm_unenrole', label: 'Confirm Unenrole' },
    { id: 'show_history', label: 'Show History' },
    { id: 'repayment', label: 'Repayment Schedule' },
    { id: 'penalty', label: 'Penalty for Non-Compliance' },
    { id: 'view_facebook_uid', label: 'View UID / Link Facebook' },
    { id: 'view_telegram_uid', label: 'View UID / Telegram' },
    { id: 'view_url_file', label: 'View URL File' },
    { id: 'edit_contract_sys', label: 'Edit Contract Sys' },
];

function flattenRoutes(routes, parent = '') {
    return Object.entries(routes).flatMap(([key, value]) => {
        const label = parent ? `${parent} / ${key}` : key;
        if (typeof value === 'string') return [{ path: value, label }];
        if (value && typeof value === 'object') return flattenRoutes(value, label);
        return [];
    });
}

const PERMISSION_GROUPS = [
    { id: 'dashboard', label: 'Dashboard', paths: [Route.dashboard], defaultPaths: [Route.dashboard] },
    { id: 'customer', label: 'Customer', paths: [Route.customer], defaultPaths: [Route.customer] },
    { id: 'target', label: 'Target', paths: [Route.target], defaultPaths: [Route.target] },
    {
        id: 'customerContract',
        label: 'Customer Contract',
        paths: [Route.customerContract.list],
        defaultPaths: [Route.customerContract.list],
    },
    {
        id: 'contract',
        label: 'Contract',
        paths: [
            Route.contract.applicant,
            Route.contract.applicant_create,
            Route.contract.approval,
            Route.contract.activate,
            Route.contract.payment_schedule,
            Route.contract.redeem,
            Route.contract.reject,
            Route.contract.terminate,
            Route.contract.comment,
            Route.contract.comment_create,
        ],
        defaultPaths: [
            Route.contract.applicant,
            Route.contract.approval,
            Route.contract.activate,
            Route.contract.redeem,
            Route.contract.reject,
            Route.contract.terminate,
            Route.contract.comment,
        ],
    },
    { id: 'calculate', label: 'Calculate Schedule', paths: [Route.calculateSchedule], defaultPaths: [Route.calculateSchedule] },
    { id: 'recalculate', label: 'ReCalculate Schedule', paths: [Route.reCalculateSchedule], defaultPaths: [Route.reCalculateSchedule] },
    {
        id: 'print',
        label: 'Print',
        paths: [Route.print.printID, Route.print.printDocument],
        defaultPaths: [Route.print.printID, Route.print.printDocument],
    },
    {
        id: 'installment',
        label: 'Installment',
        paths: Object.values(Route.installment),
        defaultPaths: Object.values(Route.installment),
    },
    { id: 'deviceCustomer', label: 'Device Customer', paths: [Route.deviceCustomer.lostMode], defaultPaths: [Route.deviceCustomer.lostMode] },
    {
        id: 'report',
        label: 'Report',
        paths: Object.values(Route.report),
        defaultPaths: Object.values(Route.report),
    },
    {
        id: 'dataManagement',
        label: 'Data Management',
        paths: [
            Route.dataManagement.dailyEntry,
            Route.dataManagement.reportDaily,
            Route.dataManagement.eventManagement,
        ],
        defaultPaths: [
            Route.dataManagement.dailyEntry,
            Route.dataManagement.reportDaily,
            Route.dataManagement.eventManagement,
        ],
    },
    {
        id: 'accounting',
        label: 'Accounting',
        paths: Object.values(Route.accounting),
        defaultPaths: Object.values(Route.accounting),
    },
    { id: 'team', label: 'Team', paths: Object.values(Route.team), defaultPaths: Object.values(Route.team) },
    {
        id: 'settings',
        label: 'Settings',
        paths: [
            Route.settings.brandSubbrand,
            Route.settings.createBrand,
            Route.settings.editBrand,
            Route.settings.createSubBrand,
            Route.settings.editSubBrand,
            Route.settings.role,
            Route.settings.createRole,
            Route.settings.editRole,
            Route.settings.account,
            Route.settings.productDevice,
            Route.settings.printDocument,
            Route.settings.lostMode,
            Route.settings.name,
            Route.settings.cambodiaGeographicalList,
            Route.settings.address,
            Route.settings.checkColor,
        ],
        defaultPaths: [
            Route.settings.brandSubbrand,
            Route.settings.role,
            Route.settings.account,
            Route.settings.productDevice,
            Route.settings.printDocument,
            Route.settings.lostMode,
            Route.settings.name,
            Route.settings.address,
            Route.settings.checkColor,
        ],
    },
];
const PERMISSION_ROUTE_LABELS = {
    [Route.dashboard]: 'Dashboard',
    [Route.customer]: 'Customer',
    [Route.target]: 'Target',
    [Route.customerContract.list]: 'Customer Contract',
    [Route.contract.applicant]: 'Applicant List',
    [Route.contract.applicant_create]: 'Create Contract',
    [Route.contract.approval]: 'Approve',
    [Route.contract.activate]: 'Activated',
    [Route.contract.payment_schedule]: 'Payment Schedule',
    [Route.contract.redeem]: 'Redeem',
    [Route.contract.reject]: 'Rejected / Cancelled / Failed',
    [Route.contract.terminate]: 'Terminate',
    [Route.contract.comment]: 'Comment',
    [Route.contract.comment_create]: 'Create Comment',
    [Route.calculateSchedule]: 'Calculate Schedule',
    [Route.reCalculateSchedule]: 'ReCalculate Schedule',
    [Route.print.printID]: 'Print ID',
    [Route.print.printDocument]: 'Print Documents',
    [Route.installment.installment]: 'Installment',
    [Route.installment.check]: 'Check Paid / Redeem',
    [Route.installment.historyPayment]: 'Payment / Received History',
    [Route.installment.recipt]: 'Receipt',
    [Route.installment.calender]: 'Calendar',
    [Route.deviceCustomer.lostMode]: 'LostMode',
    [Route.team.member]: 'Member',
    [Route.team.dayoff]: 'Day Off',
    [Route.team.organizationalChart]: 'Organizational Chart',
    [Route.settings.brandSubbrand]: 'Brand / Sub Brand',
    [Route.settings.createBrand]: 'Create Brand',
    [Route.settings.editBrand]: 'Edit Brand',
    [Route.settings.createSubBrand]: 'Create Subbrand',
    [Route.settings.editSubBrand]: 'Edit Subbrand',
    [Route.settings.role]: 'Role',
    [Route.settings.createRole]: 'Create Role',
    [Route.settings.editRole]: 'Edit Role',
    [Route.settings.account]: 'Account / Permission',
    [Route.settings.productDevice]: 'Product / Device',
    [Route.settings.printDocument]: 'Print Document',
    [Route.settings.lostMode]: 'Code Alert / Send Settings',
    [Route.settings.name]: 'Name',
    [Route.settings.cambodiaGeographicalList]: 'Find Address',
    [Route.settings.address]: 'Address',
    [Route.settings.checkColor]: 'Check Color',
    [Route.report.reportActivated]: 'Report Activated',
    [Route.report.reportCustomer]: 'Report Customer',
    [Route.report.reportCustomerComment]: 'Report Customer Comment',
    [Route.report.reportCustomerLate]: 'Report Customer Late',
    [Route.report.reportInstallment]: 'Report Installment',
    [Route.report.reportStockPawn]: 'Stock Pawn Report',
    [Route.report.infoCustomer]: 'Info customer',
    [Route.report.reportPaidRedeemRenew]: 'Paid/Redeem/Renew REPORT',
    [Route.report.reportLostUnlost]: 'Lost & Unlost Report',
    [Route.dataManagement.dailyEntry]: 'Daily Entry',
    [Route.dataManagement.reportDaily]: 'Report Daily',
    [Route.dataManagement.eventManagement]: 'Event Management',
    [Route.accounting.transactions]: 'Transactions',
    [Route.accounting.items]: 'Items',
    [Route.accounting.businessExpense]: 'Business Expense',
    [Route.accounting.businessIncome]: 'Business Income',
};
const DEFAULT_PAGE_OPTIONS = PERMISSION_GROUPS.flatMap((group) => group.defaultPaths.map((path) => ({
    path,
    label: `${group.label} / ${PERMISSION_ROUTE_LABELS[path] || path}`,
})));
const ROUTE_PAGES = flattenRoutes(Route).filter((route) => (
    ![
        Route.start,
        Route.profile,
        Route.customerPhoneNumbers,
        Route.dataManagement.eventDetail,
    ].includes(route.path)
));
const ROUTES = [
    ...ROUTE_PAGES.map((route) => ({
        ...route,
        permissionKey: route.path,
        isSubpage: false,
        groupId: PERMISSION_GROUPS.find((group) => group.paths.includes(route.path))?.id,
        label: PERMISSION_ROUTE_LABELS[route.path] || route.label,
        actions: getPagePermissionActions(route.path),
    })),
    ...Object.entries(PAGE_SUBPAGE_PERMISSIONS).flatMap(([path, tabs]) => {
        const page = ROUTE_PAGES.find((route) => route.path === path);
        if (!page) return [];
        return tabs.map((tab) => ({
            path,
            permissionKey: getSubpagePermissionKey(path, tab.id),
            label: `${PERMISSION_ROUTE_LABELS[path] || page.label} / ${tab.label}`,
            isSubpage: true,
            groupId: PERMISSION_GROUPS.find((group) => group.paths.includes(path))?.id,
            actions: getPagePermissionActions(path, tab.id),
        }));
    }),
];
const EMPTY_FORM = {
    name: '',
    username: '',
    password: '',
    maxDeviceSessions: 1,
    twoFactorEnabled: false,
    telegramBotId: '',
    telegramChatId: '',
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

function isStaffRole(role) {
    return [role?.code, role?.name]
        .some((value) => String(value || '').trim().toUpperCase() === 'STAFF');
}

function Switch({ checked, onChange, label }) {
    return (
        <button
            type="button"
            role="switch"
            aria-checked={checked}
            aria-label={label}
            onClick={onChange}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${checked ? 'bg-blue-800' : 'bg-gray-300'}`}
        >
            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition ${checked ? 'translate-x-6' : 'translate-x-1'}`} />
        </button>
    );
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
    const [permissionSearch, setPermissionSearch] = useState('');
    const [permissions, setPermissions] = useState({});
    const [defaultPage, setDefaultPage] = useState('');
    const [expandedPermissionGroups, setExpandedPermissionGroups] = useState({});
    const [loadingPermissions, setLoadingPermissions] = useState(false);
    const [savingPermissions, setSavingPermissions] = useState(false);
    const [loading, setLoading] = useState(true);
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
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [currentPage, setCurrentPage] = useState(1);

    const refresh = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [accountRows, brandRows, subBrandRows, roleRows, botRows] = await Promise.all([
                listAccounts({ includeAllBrands: canReadAccountsTab }),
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
        } catch (requestError) {
            setError(requestError.message || 'Could not load Accounts');
        } finally {
            setLoading(false);
        }
    }, [canReadAccountsTab, isSuperAdmin]);

    useEffect(() => {
        refresh();
    }, [refresh]);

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
            account.isActive ? 'active' : 'disabled',
        ].some((value) => String(value ?? '').toLocaleLowerCase().includes(query)));
    }, [accounts, search]);

    const filteredRoutes = useMemo(() => {
        const query = permissionSearch.trim().toLocaleLowerCase();
        return ROUTES.filter((route) => {
            const groupLabel = PERMISSION_GROUPS.find((group) => group.id === route.groupId)?.label || '';
            return !query
                || groupLabel.toLocaleLowerCase().includes(query)
                || route.path.toLocaleLowerCase().includes(query)
                || route.permissionKey.toLocaleLowerCase().includes(query)
                || route.label.toLocaleLowerCase().includes(query);
        });
    }, [permissionSearch]);
    const filteredPermissionGroups = useMemo(() => PERMISSION_GROUPS.map((group) => ({
        ...group,
        routes: filteredRoutes.filter((route) => route.groupId === group.id),
    })).filter((group) => group.routes.length), [filteredRoutes]);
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
            const menuHeight = 200;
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
            brandId: defaultBrandId,
        });
        setError('');
    };

    const openEdit = (account) => {
        setFormAccount(account);
        setForm({
            name: account.name || '',
            username: account.usernameDisplay || account.username || '',
            password: '',
            maxDeviceSessions: Number(account.maxDeviceSessions) || 1,
            twoFactorEnabled: Boolean(account.twoFactorEnabled),
            telegramBotId: getId(account.telegramBotId),
            telegramChatId: account.telegramChatId || '',
            roleId: getId(account.roleId),
            brandId: getId(account.brandId),
            subBrandIds: getAccountSubBrands(account).map(getId),
        });
        setError('');
    };

    const closeForm = () => {
        if (!saving) setFormAccount(null);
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
        if (form.twoFactorEnabled && (!form.telegramBotId || !form.telegramChatId.trim())) {
            setError('Select a Telegram Bot and enter a Telegram ID to enable 2FA');
            return;
        }
        setSaving(true);
        const values = {
            ...form,
            telegramBotId: form.telegramBotId || null,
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
                setAccounts((rows) => rows.map((row) => row._id === account._id ? account : row));
                setMessage(`Account ${account.accountId} updated.`);
            } else {
                setAccounts((rows) => [account, ...rows]);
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
        setExpandedPermissionGroups({});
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
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Account / Permission</h1>
                    {activeTab === 'accounts' && canPerform('create') && (
                        <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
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
                                onClick={openCreate}
                                className="flex shrink-0 items-center justify-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                            >
                                <FaPlus /> Create Account
                            </button>
                        </div>
                    )}
                </header>

                {message && <div className="mt-3 shrink-0 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">{message}</div>}
                {error && (
                    <div className="mt-3 flex shrink-0 items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                        <span>{error}</span>
                        <button type="button" onClick={refresh} className="shrink-0 font-semibold underline">Try again</button>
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
                                            <th className="px-3 py-3">Name</th>
                                            <th className="px-3 py-3">Username</th>
                                            <th className="px-3 py-3">2FA</th>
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
                                        {loading && <tr><td colSpan="11" className="p-6 text-center text-gray-500">Loading…</td></tr>}
                                        {!loading && pageRows.map((account) => (
                                            <tr key={account._id} className="hover:bg-gray-50">
                                                <td className="px-3 py-2 font-mono">{account.accountId}</td>
                                                <td className="px-3 py-2 font-semibold">{account.name}</td>
                                                <td className="px-3 py-2">{account.usernameDisplay || account.username}</td>
                                                <td className="px-3 py-2">{account.twoFactorEnabled ? 'Enabled' : 'Disabled'}</td>
                                                <td className="px-3 py-2">{Number(account.maxDeviceSessions) || 1}</td>
                                                <td className="px-3 py-2">{account.telegramBotId?.name || '—'}</td>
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
                                        ))}
                                        {!loading && !error && !filteredAccounts.length && <tr><td colSpan="11" className="p-6 text-center text-gray-500">No Accounts found</td></tr>}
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
                                    <form onSubmit={(event) => event.preventDefault()} className="flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 focus-within:border-blue-500">
                                        <FaSearch className="text-gray-400" />
                                        <input value={permissionSearch} onChange={(event) => setPermissionSearch(event.target.value)} placeholder="Search page or route..." className="w-48 bg-transparent text-sm outline-none" />
                                    </form>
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
                            ) : (
                                <div className="min-h-0 flex-1 overflow-auto">
                                    {loadingPermissions ? (
                                        <p className="p-6 text-center text-sm text-gray-500">Loading permissions…</p>
                                    ) : (
                                        <div className="space-y-2 p-4">
                                            {filteredPermissionGroups.map((group) => {
                                                const expanded = Boolean(permissionSearch.trim()) || Boolean(expandedPermissionGroups[group.id]);
                                                return (
                                                    <section key={group.id} className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                                                        <button
                                                            type="button"
                                                            onClick={() => setExpandedPermissionGroups((current) => ({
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
                                                                            <Switch
                                                                                checked={Boolean(permissions[route.permissionKey]?.read)}
                                                                                onChange={() => togglePermission(route.permissionKey, 'read')}
                                                                                label={`Read ${route.label}`}
                                                                            />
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
                                                                                            onChange={() => togglePermission(route.permissionKey, action.id)}
                                                                                            aria-label={`${actionLabel} ${route.label}`}
                                                                                            disabled={!permissions[route.permissionKey]?.read}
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
                                            {!filteredPermissionGroups.length && (
                                                <p className="p-6 text-center text-sm text-gray-500">No pages match this search.</p>
                                            )}
                                        </div>
                                    )}
                                </div>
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
                                            roleId: '',
                                            subBrandIds: [],
                                            telegramBotId: '',
                                            telegramChatId: '',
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
                                <label className="text-xs font-semibold text-gray-700">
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
                                            ...availableBots.map((bot) => ({ value: bot._id, label: `${bot.name}` })),
                                        ]}
                                        placeholder="No Telegram Bot"
                                        className="mt-1.5"
                                    />
                                </label>
                                {form.telegramBotId && (
                                    <label className="text-xs font-semibold text-gray-700">
                                        Telegram ID {form.twoFactorEnabled ? '*' : ''}
                                        <input
                                            value={form.telegramChatId}
                                            onChange={(event) => setForm((value) => ({ ...value, telegramChatId: event.target.value }))}
                                            inputMode="numeric"
                                            pattern="-?[0-9]{1,20}"
                                            maxLength="20"
                                            required={form.twoFactorEnabled}
                                            placeholder="Telegram chat ID"
                                            className="mt-1.5 w-full rounded-[5px] border border-gray-200 px-3 py-2 text-sm font-normal outline-none focus:border-blue-500"
                                        />
                                    </label>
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
