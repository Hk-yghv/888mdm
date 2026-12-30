import Route from '../../../routes/Routes.json';
import {
    getPagePermissionActions,
    getSubpagePermissionKey,
    PAGE_SUBPAGE_PERMISSIONS,
} from '../../../utils/pageTabPermissions';

export const PERMISSION_ACTIONS = [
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
    { id: 'view_udid_device', label: 'View UDID Device' },
    { id: 'edit_udid_device', label: 'Edit UDID Device' },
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

export const PERMISSION_GROUPS = [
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

export const DEFAULT_PAGE_OPTIONS = PERMISSION_GROUPS.flatMap((group) => group.defaultPaths.map((path) => ({
    path,
    label: `${group.label} / ${PERMISSION_ROUTE_LABELS[path] || path}`,
})));

const routePages = flattenRoutes(Route).filter((route) => (
    ![
        Route.start,
        Route.profile,
        Route.customerPhoneNumbers,
        Route.dataManagement.eventDetail,
    ].includes(route.path)
));

export const PERMISSION_ROUTES = [
    ...routePages.map((route) => ({
        ...route,
        permissionKey: route.path,
        isSubpage: false,
        groupId: PERMISSION_GROUPS.find((group) => group.paths.includes(route.path))?.id,
        label: PERMISSION_ROUTE_LABELS[route.path] || route.label,
        actions: getPagePermissionActions(route.path),
    })),
    ...Object.entries(PAGE_SUBPAGE_PERMISSIONS).flatMap(([path, tabs]) => {
        const page = routePages.find((route) => route.path === path);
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
