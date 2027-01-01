import { createContext, createElement, useContext, useState } from 'react';

export const PAGE_SUBPAGE_PERMISSIONS = {
    '/contract/approve/approval_list': [
        { id: 'ceo', label: 'Approved CEO', actions: ['edit', 'approve', 'reject'] },
        { id: 'enrole', label: 'Enrole Device', actions: ['edit', 'enrole', 'failed'] },
        { id: 'accounting', label: 'Payment Accounting', actions: ['payment', 'cancel'] },
        { id: 'schedule', label: 'Payment Schedule', actions: ['edit'] },
    ],
    '/contract/rejected_cencelled/list': [
        { id: 'ceo', label: 'Reject CEO', actions: ['link'] },
        { id: 'enrole', label: 'Failed Enrole', actions: ['link'] },
        { id: 'accounting', label: 'Cancelled Disburse', actions: ['link'] },
    ],
    '/contract/redeem/redeem_list': [
        { id: 'redeem', label: 'Redeem', actions: ['confirm_redeem', 'reject_redeem'] },
        { id: 'unenrole', label: 'Unenrole Device', actions: ['confirm_unenrole'] },
    ],
    '/contract/terminate/terminate_list': [
        { id: 'terminate', label: 'Terminate', actions: ['terminate', 'reject'] },
        { id: 'unenrole', label: 'Unenrole Device', actions: ['kill_contract'] },
        { id: 'kill', label: 'Kill Contract', actions: [] },
    ],
    '/installment/installment/installment_list': [
        { id: 'all', label: 'Installment', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'overdue', label: 'Overdue Customer', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'today', label: 'Due Today', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'tomorrow', label: 'Due in 1 day', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'threeDays', label: 'Due in 3 Day', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'overdue5', label: 'Overdue 5 Day', actions: ['repayment', 'penalty', 'payment_schedule'] },
        { id: 'overdue7', label: 'Overdue 7 day', actions: ['repayment', 'penalty', 'payment_schedule'] },
    ],
    '/installment/check/check_list': [
        { id: 'pending', label: 'Pending Check', actions: ['approve', 'reject'] },
        { id: 'checked', label: 'Checked' },
        { id: 'non_compliance', label: 'Non-Compliance' },
        { id: 'rejected', label: 'Rejected' },
        { id: 'more', label: 'System Fee', actions: ['approve', 'reject'] },
    ],
    '/installment/history_payment/histroy_list': [
        { id: 'payment', label: 'Payment' },
        { id: 'received', label: 'Payment Received' },
    ],
    '/data_management/daily_entry': [
        { id: 'payment', label: 'បង់ប្រាក់ធម្មតា', actions: ['create'] },
        { id: 'payoff', label: 'បង់ផ្តាច់', actions: ['create'] },
        { id: 'renewal', label: 'បន្តកុងត្រា', actions: ['create'] },
        { id: 'non_compliance', label: 'ធ្វើខុសលក្ខខណ្ឌ', actions: ['create'] },
    ],
    '/data_management/report_daily': [
        { id: 'stock', label: 'Stock Report', actions: ['create', 'edit', 'delete'] },
        { id: 'redeem', label: 'Redeem Report', actions: ['create', 'edit', 'delete'] },
        { id: 'lostUnlost', label: 'Lost & Unlost', actions: ['create', 'edit', 'delete'] },
    ],
    '/installment/recipt/recipt_list': [
        { id: 'or', label: 'OR.Receipt' },
        { id: 'dv', label: 'DV.Receipt' },
    ],
    '/device_customer/lost_mode/list': [
        { id: 'action', label: 'Action', actions: ['activate', 'block'] },
        { id: 'lost', label: 'LostMode Phone' },
        { id: 'rejected', label: 'Reject LostDevice' },
        { id: 'unlost', label: 'UnlostMode Phone' },
    ],
    '/settings/brand_subbrand/list': [
        { id: 'brands', label: 'Brand', actions: ['create', 'edit', 'delete'] },
        { id: 'subbrands', label: 'Subbrand', actions: ['create', 'edit', 'delete'] },
    ],
    '/settings/account/list': [
        { id: 'accounts', label: 'Account', actions: ['create', 'edit', 'delete', 'activate', 'block', 'history', 'permissions'] },
        { id: 'permissions', label: 'Permission', actions: ['permissions'] },
    ],
    '/settings/product_device/list': [
        { id: 'model', value: 'Model', label: 'Model', actions: ['create', 'edit', 'delete'] },
        { id: 'product_type', value: 'Product Type', label: 'Product Type', actions: ['create', 'edit', 'delete'] },
        { id: 'color', value: 'Color', label: 'Color', actions: ['create', 'edit', 'delete'] },
        { id: 'model_number', value: 'Model Number', label: 'Model Number', actions: ['create', 'edit', 'delete'] },
        { id: 'capacity', value: 'Capacity', label: 'Capacity', actions: ['create', 'edit', 'delete'] },
        { id: 'id_type', value: 'ID Type', label: 'ID Type', actions: ['create', 'edit', 'delete'] },
        { id: 'product', value: 'Product', label: 'Product', actions: ['create', 'edit', 'delete'] },
        { id: 'payment_method_1', value: 'Payment Method 1', label: 'Payment Method 1', actions: ['create', 'edit', 'delete'] },
        { id: 'payment_method_2', value: 'Payment Method 2', label: 'Payment Method 2', actions: ['create', 'edit', 'delete'] },
        { id: 'frequency', value: 'Frequency', label: 'Frequency', actions: ['create', 'edit', 'delete'] },
        { id: 'term', value: 'Term', label: 'Term', actions: ['create', 'edit', 'delete'] },
        { id: 'interest_principal', value: 'Interest & Principal', label: 'Interest & Principal', actions: ['create', 'edit', 'delete'] },
        { id: 'history_service', value: 'History Service', label: 'History Service Name', actions: ['create', 'edit', 'delete'] },
        { id: 'history_service_status', value: 'History Service Status', label: 'History Service Status', actions: ['create', 'edit', 'delete'] },
        { id: 'contact', value: 'Contact', label: 'Contact', actions: ['create', 'edit', 'delete'] },
    ],
    '/settings/lost_mode/list': [
        { id: 'lost', label: 'Code Alert/Send', actions: ['create', 'edit', 'delete'] },
        { id: 'bot', label: 'Bot Send', actions: ['create', 'edit', 'delete', 'activate', 'block'] },
        { id: 'telegram', label: 'Bot', actions: ['create', 'edit', 'delete'] },
    ],
};

export const PAGE_ROUTE_ACTIONS = {
    '/customer': ['portal_qr'],
    '/customer-contract': ['create', 'edit', 'delete', 'print'],
    '/target': ['create', 'edit', 'delete'],
    '/accounting/transactions': ['create', 'edit', 'delete'],
    '/accounting/items': ['create', 'edit', 'delete'],
    '/accounting/business-expense': ['create', 'edit', 'delete'],
    '/accounting/business-income': ['create', 'edit', 'delete'],
    '/report/customer-late/list': ['export'],
    '/report/installment/list': ['export'],
    '/report/stock-pawn/list': ['export'],
    '/report/paid-redeem-renew/list': ['export'],
    '/report/lost-unlost/list': ['export'],
    '/data_management/event_management': ['create', 'edit', 'delete'],
    '/contract/applicant/applicant_list': ['create', 'edit', 'submit', 'cancel'],
    '/contract/activate/activate_list': [
        'link',
        'payment_schedule',
        'terminate',
        'view_facebook_uid',
        'view_telegram_uid',
        'view_url_file',
        'view_udid_device',
        'edit_udid_device',
        'edit_contract_sys',
        'view_mail_config',
        'edit_mail_config',
    ],
    '/contract/applicant/applicant_create': ['create', 'edit', 'submit'],
    '/contract/activate/payment_schedule/:contractId': ['print', 'export'],
    '/contract/comment/comment_list': ['create', 'edit', 'show_history'],
    '/contract/comment/create': ['comment'],
    '/calculate/schedule': ['calculate'],
    '/calculate/re-schedule': ['create', 'edit', 'delete', 'calculate', 'history', 'print'],
    '/team/member/list': ['create', 'edit', 'delete'],
    '/team/dayoff/list': ['create', 'edit', 'delete'],
    '/team/organizational-chart/list': ['create', 'edit', 'delete', 'print'],
    '/print/id': ['edit', 'print'],
    '/print/document': ['print'],
    '/settings/brand_subbrand/brands/create': ['create'],
    '/settings/brand_subbrand/brands/:brandId/edit': ['edit'],
    '/settings/brand_subbrand/subbrands/create': ['create'],
    '/settings/brand_subbrand/subbrands/:subBrandId/edit': ['edit'],
    '/settings/role/list': ['create', 'edit', 'delete', 'permissions'],
    '/settings/role/create': ['create'],
    '/settings/role/:roleId/edit': ['edit'],
    '/settings/name/list': ['create', 'edit', 'delete'],
    '/settings/print_document/list': ['create', 'edit', 'delete'],
    '/settings/mail_config/list': ['create', 'edit', 'delete', 'history', 'view_secrets'],
};

export const PAGE_PERMISSION_ALIASES = {
    '/settings/check_color/list': [
        {
            route: '/settings/product_device/list',
            tabId: 'color',
            readActions: ['read'],
            actions: {},
        },
    ],
    '/data_management/event_management/:recordId/detail': [
        {
            route: '/data_management/event_management',
            readActions: ['read'],
            actions: { create: ['create'], edit: ['edit'], delete: ['delete'] },
        },
    ],
    '/customer-contract/create': [
        {
            route: '/customer-contract',
            readActions: ['create'],
            actions: { create: ['create'] },
        },
    ],
    '/customer/phone-numbers': [
        {
            route: '/customer',
            readActions: ['read'],
            actions: {},
        },
    ],
    '/customer-contract/:contractId/edit': [
        {
            route: '/customer-contract',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
    ],
    '/customer-contract/:contractId/view': [
        {
            route: '/customer-contract',
            readActions: ['read'],
            actions: {},
        },
        {
            route: '/contract/approve/approval_list',
            tabId: 'ceo',
            readActions: ['read'],
            actions: {},
        },
    ],
    '/contract/applicant/applicant_create': [
        {
            route: '/contract/applicant/applicant_list',
            readActions: ['create', 'edit'],
            actions: { create: ['create'], edit: ['edit'], submit: ['submit'] },
        },
        {
            route: '/contract/approve/approval_list',
            tabId: 'ceo',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
        {
            route: '/contract/approve/approval_list',
            tabId: 'enrole',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
    ],
    '/contract/activate/payment_schedule/:contractId': [
        {
            route: '/contract/activate/activate_list',
            readActions: ['payment_schedule'],
            actions: {},
        },
        ...['all', 'overdue', 'today', 'tomorrow', 'threeDays', 'overdue5', 'overdue7'].map((tabId) => ({
            route: '/installment/installment/installment_list',
            tabId,
            readActions: ['payment_schedule'],
            actions: {},
        })),
    ],
    '/contract/comment/create': [
        {
            route: '/contract/comment/comment_list',
            readActions: ['create', 'edit'],
            actions: { comment: ['create', 'edit'] },
        },
    ],
    '/settings/brand_subbrand/brands/create': [
        {
            route: '/settings/brand_subbrand/list',
            tabId: 'brands',
            readActions: ['create', 'edit'],
            actions: { create: ['create'], edit: ['edit'] },
        },
    ],
    '/settings/brand_subbrand/brands/:brandId/edit': [
        {
            route: '/settings/brand_subbrand/list',
            tabId: 'brands',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
    ],
    '/settings/brand_subbrand/subbrands/create': [
        {
            route: '/settings/brand_subbrand/list',
            tabId: 'subbrands',
            readActions: ['create', 'edit'],
            actions: { create: ['create'], edit: ['edit'] },
        },
    ],
    '/settings/brand_subbrand/subbrands/:subBrandId/edit': [
        {
            route: '/settings/brand_subbrand/list',
            tabId: 'subbrands',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
    ],
    '/settings/role/create': [
        {
            route: '/settings/role/list',
            readActions: ['create', 'edit'],
            actions: { create: ['create'], edit: ['edit'] },
        },
    ],
    '/settings/role/:roleId/edit': [
        {
            route: '/settings/role/list',
            readActions: ['edit'],
            actions: { edit: ['edit'] },
        },
    ],
};

export const PagePermissionsContext = createContext({
    permissions: {},
    isSuperAdmin: false,
});

export function getSubpagePermissionKey(route, tabId) {
    return `${route}::tab:${tabId}`;
}

function matchesPermissionAlias(pathname, aliasRoute) {
    const normalizedPath = pathname.replace(/\/+$/, '') || '/';
    const routePattern = aliasRoute
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:[^/]+/g, '[^/]+');
    return new RegExp(`^${routePattern}$`).test(normalizedPath);
}

export function getPagePermissionActions(route, tabId) {
    if (tabId !== undefined) {
        return PAGE_SUBPAGE_PERMISSIONS[route]?.find((tab) => tab.id === tabId)?.actions || [];
    }
    return PAGE_ROUTE_ACTIONS[route] || [];
}

export function canPerformPageAction(route, action, permissions = {}, isSuperAdmin = false, tabId) {
    if (isSuperAdmin || !Object.keys(permissions).length) return true;
    if (!Object.prototype.hasOwnProperty.call(permissions, route)) {
        const aliases = Object.entries(PAGE_PERMISSION_ALIASES)
            .filter(([aliasRoute]) => matchesPermissionAlias(route, aliasRoute))
            .flatMap(([, routeAliases]) => routeAliases);
        return aliases.some((alias) => (
            (alias.actions[action] || []).some((sourceAction) => canPerformPageAction(
                alias.route,
                sourceAction,
                permissions,
                false,
                alias.tabId,
            ))
        ));
    }
    if (permissions[route]?.read !== true) return false;
    if (tabId === undefined) return permissions[route]?.[action] === true;
    const tabPermissions = permissions[getSubpagePermissionKey(route, tabId)];
    return tabPermissions?.read === true && tabPermissions?.[action] === true;
}

export function usePageActionPermissions(route, tabId) {
    const { permissions = {}, isSuperAdmin = false } = useContext(PagePermissionsContext);
    return (action) => canPerformPageAction(route, action, permissions, isSuperAdmin, tabId);
}

function getTabValue(tab) {
    return typeof tab === 'string' ? tab : tab.value ?? tab.id;
}

function getPermissionTabId(route, tab) {
    const value = getTabValue(tab);
    return PAGE_SUBPAGE_PERMISSIONS[route]?.find((item) => item.value === value || item.id === value)?.id ?? String(value);
}

export function filterSubpageTabs(route, tabs, permissions = {}, isSuperAdmin = false) {
    const declaredTabs = PAGE_SUBPAGE_PERMISSIONS[route] || [];
    const hasExplicitTabPermissions = !isSuperAdmin && declaredTabs.some(({ id }) => (
        Object.prototype.hasOwnProperty.call(permissions, getSubpagePermissionKey(route, id))
    ));
    if (!hasExplicitTabPermissions) return tabs;
    return tabs.filter((tab) => permissions[getSubpagePermissionKey(route, getPermissionTabId(route, tab))]?.read === true);
}

export function hasReadableSubpages(route, permissions = {}, isSuperAdmin = false) {
    const declaredTabs = PAGE_SUBPAGE_PERMISSIONS[route];
    if (!declaredTabs || isSuperAdmin) return true;
    const hasExplicitTabPermissions = declaredTabs.some(({ id }) => (
        Object.prototype.hasOwnProperty.call(permissions, getSubpagePermissionKey(route, id))
    ));
    return !hasExplicitTabPermissions || declaredTabs.some(({ id }) => (
        permissions[getSubpagePermissionKey(route, id)]?.read === true
    ));
}

export function resolveActiveSubpageTab(visibleTabs, requestedTab) {
    return visibleTabs.some((tab) => getTabValue(tab) === requestedTab)
        ? requestedTab
        : visibleTabs.length ? getTabValue(visibleTabs[0]) : '';
}

export function useSubpageTabs(route, tabs, initialTab) {
    const { permissions = {}, isSuperAdmin = false } = useContext(PagePermissionsContext);
    const [requestedTab, setRequestedTab] = useState(initialTab);
    const visibleTabs = filterSubpageTabs(route, tabs, permissions, isSuperAdmin);
    const activeTab = resolveActiveSubpageTab(visibleTabs, requestedTab);

    return {
        activeTab,
        setActiveTab: setRequestedTab,
        visibleTabs,
        isSuperAdmin,
        canReadTab: (tabId) => visibleTabs.some((tab) => getTabValue(tab) === tabId),
        canPerform: (action) => canPerformPageAction(
            route,
            action,
            permissions,
            isSuperAdmin,
            getPermissionTabId(route, activeTab),
        ),
    };
}

export function SubpageAccessDenied() {
    return createElement(
        'main',
        { className: 'flex min-h-[calc(100vh-52px)] min-w-0 flex-1 items-center justify-center bg-gray-50 p-8 text-center text-sm text-gray-600' },
        'No sections have been granted to this Account. Contact an administrator.',
    );
}
