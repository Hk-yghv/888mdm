import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    canReadRoute,
    firstReadableRoute,
    hasConfiguredPermissions,
    resolveDefaultRoute,
} from './routePermissions.js';
import {
    canPerformPageAction,
    getPagePermissionActions,
    filterSubpageTabs,
    getSubpagePermissionKey,
    hasReadableSubpages,
    PagePermissionsContext,
    resolveActiveSubpageTab,
    usePageActionPermissions,
    useSubpageTabs,
} from './pageTabPermissions.js';

test('preserves unrestricted access when an Account has no permission configuration', () => {
    assert.equal(hasConfiguredPermissions({}), false);
    assert.equal(canReadRoute('/dashboard', {}), true);
});

test('restricts unlisted routes when any route permissions are configured', () => {
    const permissions = { '/dashboard': { read: true } };

    assert.equal(canReadRoute('/dashboard', permissions), true);
    assert.equal(canReadRoute('/settings/account/list', permissions), false);
    assert.equal(canReadRoute('/settings/cambodia_geographical_list/list', permissions), false);
});

test('allows Check Color with either its dedicated permission or the legacy Color tab permission', () => {
    const checkColorRoute = '/settings/check_color/list';
    const productDeviceRoute = '/settings/product_device/list';

    assert.equal(canReadRoute(checkColorRoute, {
        [checkColorRoute]: { read: true },
    }), true);
    assert.equal(canReadRoute(checkColorRoute, {
        [productDeviceRoute]: { read: true },
        [`${productDeviceRoute}::tab:color`]: { read: true },
    }), true);
    assert.equal(canReadRoute(checkColorRoute, {
        [productDeviceRoute]: { read: true },
        [`${productDeviceRoute}::tab:color`]: { read: false },
    }), false);
});

test('matches dynamic route patterns and finds the first readable fallback', () => {
    const permissions = {
        '/contract/activate/payment_schedule/:contractId': { read: true },
        '/team/member/list': { read: true },
    };

    assert.equal(canReadRoute('/contract/activate/payment_schedule/123', permissions), true);
    assert.equal(firstReadableRoute(permissions, ['/dashboard', '/team/member/list']), '/team/member/list');
});

test('inherits create-form access and actions from its configured parent page', () => {
    const applicantRoute = '/contract/applicant/applicant_list';
    const createRoute = '/contract/applicant/applicant_create';
    const permissions = {
        [applicantRoute]: { read: true, create: true, submit: true },
    };

    assert.equal(canReadRoute(createRoute, permissions), true);
    assert.equal(canPerformPageAction(createRoute, 'create', permissions), true);
    assert.equal(canPerformPageAction(createRoute, 'submit', permissions), true);
    assert.equal(canReadRoute(createRoute, { [applicantRoute]: { read: true } }), false);
});

test('inherits Customer Contract edit and view access from the list page permissions', () => {
    const listRoute = '/customer-contract';
    const createRoute = '/customer-contract/create';
    const editRoute = '/customer-contract/123/edit';
    const viewRoute = '/customer-contract/123/view';
    const permissions = {
        [listRoute]: { read: true, create: true, edit: true, delete: true, print: true },
    };

    assert.equal(canReadRoute(createRoute, permissions), true);
    assert.equal(canPerformPageAction(createRoute, 'create', permissions), true);
    assert.equal(canReadRoute(editRoute, permissions), true);
    assert.equal(canPerformPageAction(listRoute, 'edit', permissions), true);
    assert.equal(canPerformPageAction(listRoute, 'delete', permissions), true);
    assert.equal(canReadRoute(viewRoute, permissions), true);
    assert.equal(canReadRoute(editRoute, { [listRoute]: { read: true } }), false);
});

test('inherits Phone number page access from Customer Read permission', () => {
    const phoneNumbersRoute = '/customer/phone-numbers';

    assert.equal(canReadRoute(phoneNumbersRoute, { '/customer': { read: true } }), true);
    assert.equal(canReadRoute(phoneNumbersRoute, { '/customer': { read: false } }), false);
});

test('inherits Event Management detail access from the parent page permissions', () => {
    const eventRoute = '/data_management/event_management';
    const detailRoute = '/data_management/event_management/123/detail';
    const permissions = {
        [eventRoute]: { read: true, create: true, edit: true, delete: true },
    };

    assert.equal(canReadRoute(detailRoute, permissions), true);
    assert.equal(canPerformPageAction(detailRoute, 'create', permissions), true);
    assert.equal(canPerformPageAction(detailRoute, 'edit', permissions), true);
    assert.equal(canReadRoute(detailRoute, { [eventRoute]: { read: false } }), false);
});

test('inherits Payment Schedule route access only from its Activated action', () => {
    const activateRoute = '/contract/activate/activate_list';
    const paymentScheduleRoute = '/contract/activate/payment_schedule/123';
    const installmentRoute = '/installment/installment/installment_list';

    assert.equal(canReadRoute(paymentScheduleRoute, {
        [activateRoute]: { read: true, payment_schedule: true },
    }), true);
    assert.equal(canReadRoute(paymentScheduleRoute, {
        [activateRoute]: { read: true, payment_schedule: false },
    }), false);
    assert.equal(canReadRoute(paymentScheduleRoute, {
        [installmentRoute]: { read: true },
        [getSubpagePermissionKey(installmentRoute, 'all')]: {
            read: true,
            payment_schedule: true,
        },
    }), true);
});

test('uses a permitted configured default page and falls back when it is unavailable', () => {
    const routes = ['/dashboard', '/customer'];
    const permissions = {
        '/dashboard': { read: true },
        '/customer': { read: true },
    };

    assert.equal(resolveDefaultRoute('/customer', permissions, routes), '/customer');
    assert.equal(resolveDefaultRoute('/restricted', permissions, routes), '/dashboard');
    assert.equal(resolveDefaultRoute('', {}, routes), '');
});

test('preserves all tabs until a tab permission is explicitly configured', () => {
    const route = '/installment/check/check_list';
    const tabs = [{ id: 'pending' }, { id: 'checked' }, { id: 'non_compliance' }];

    assert.deepEqual(filterSubpageTabs(route, tabs, { [route]: { read: true } }), tabs);
    assert.deepEqual(filterSubpageTabs(route, tabs, {
        [getSubpagePermissionKey(route, 'checked')]: { read: true },
    }), [{ id: 'checked' }]);
});

test('shows the Reject LostDevice tab only when its read permission is granted', () => {
    const route = '/device_customer/lost_mode/list';
    const tabs = [{ id: 'lost' }, { id: 'rejected' }, { id: 'unlost' }];

    assert.deepEqual(filterSubpageTabs(route, tabs, {
        [route]: { read: true },
        [getSubpagePermissionKey(route, 'rejected')]: { read: true },
    }), [{ id: 'rejected' }]);
});

test('uses the first permitted tab when the requested tab is unavailable', () => {
    assert.equal(resolveActiveSubpageTab([{ id: 'checked' }], 'pending'), 'checked');
    assert.equal(resolveActiveSubpageTab([], 'pending'), '');
});

test('denies a page when its explicitly configured tabs grant no Read access', () => {
    const route = '/installment/check/check_list';
    const permissions = {
        [route]: { read: true },
        [getSubpagePermissionKey(route, 'checked')]: { read: false },
    };

    assert.equal(hasReadableSubpages(route, permissions), false);
    assert.equal(canReadRoute(route, permissions), false);
});

test('keeps all tabs available to the administrator', () => {
    const route = '/settings/product_device/list';
    const tabs = ['Model', 'Color'];
    const permissions = { [getSubpagePermissionKey(route, 'model')]: { read: true } };

    assert.deepEqual(filterSubpageTabs(route, tabs, permissions, true), tabs);
});

test('exposes only action permissions supported by each page and tab', () => {
    assert.deepEqual(getPagePermissionActions('/customer'), ['portal_qr']);
    assert.deepEqual(getPagePermissionActions('/customer-contract'), ['create', 'edit', 'delete', 'print']);
    assert.deepEqual(getPagePermissionActions('/target'), ['create', 'edit', 'delete']);
    assert.deepEqual(getPagePermissionActions('/contract/activate/activate_list'), [
        'link',
        'payment_schedule',
        'terminate',
        'view_facebook_uid',
        'view_telegram_uid',
        'view_url_file',
        'view_udid_device',
        'edit_udid_device',
        'edit_contract_sys',
    ]);
    assert.deepEqual(getPagePermissionActions('/report/customer-late/list'), ['export']);
    assert.deepEqual(getPagePermissionActions('/report/installment/list'), ['export']);
    assert.deepEqual(getPagePermissionActions('/settings/role/list'), ['create', 'edit', 'delete']);
    assert.deepEqual(getPagePermissionActions('/accounting/transactions'), ['create', 'edit', 'delete']);
    assert.deepEqual(getPagePermissionActions('/contract/applicant/applicant_list'), [
        'create', 'edit', 'submit', 'cancel',
    ]);
    assert.deepEqual(getPagePermissionActions('/contract/activate/payment_schedule/:contractId'), [
        'print', 'export',
    ]);
    assert.deepEqual(getPagePermissionActions('/contract/approve/approval_list', 'ceo'), ['edit', 'approve', 'reject']);
    assert.deepEqual(getPagePermissionActions('/contract/approve/approval_list', 'enrole'), ['edit', 'enrole', 'failed']);
    assert.deepEqual(getPagePermissionActions('/contract/approve/approval_list', 'accounting'), ['payment', 'cancel']);
    assert.deepEqual(getPagePermissionActions('/contract/approve/approval_list', 'schedule'), ['edit']);
    assert.deepEqual(getPagePermissionActions('/installment/installment/installment_list', 'all'), [
        'repayment', 'penalty', 'payment_schedule',
    ]);
    assert.deepEqual(getPagePermissionActions('/installment/check/check_list', 'more'), ['approve', 'reject']);
    assert.deepEqual(getPagePermissionActions('/settings/account/list', 'accounts'), [
        'create', 'edit', 'delete', 'activate', 'block', 'history', 'permissions',
    ]);
    assert.deepEqual(getPagePermissionActions('/settings/brand_subbrand/list', 'subbrands'), ['create', 'edit', 'delete']);
    assert.deepEqual(getPagePermissionActions('/installment/history_payment/histroy_list'), []);
    assert.deepEqual(getPagePermissionActions('/data_management/report_daily', 'stock'), [
        'create', 'edit', 'delete',
    ]);
    assert.deepEqual(getPagePermissionActions('/data_management/report_daily', 'redeem'), [
        'create', 'edit', 'delete',
    ]);
    assert.deepEqual(getPagePermissionActions('/data_management/report_daily', 'lostUnlost'), [
        'create', 'edit', 'delete',
    ]);
});

test('allows Customer Portal QR actions when Customer Read and portal_qr are granted', () => {
    assert.equal(canPerformPageAction('/customer', 'portal_qr', {
        '/customer': { read: true, portal_qr: true },
    }), true);
    assert.equal(canPerformPageAction('/customer', 'portal_qr', {
        '/customer': { read: true, portal_qr: false },
    }), false);
});

test('grants Report Daily access only to configured subpages', () => {
    const route = '/data_management/report_daily';
    const permissions = {
        [route]: { read: true },
        [getSubpagePermissionKey(route, 'stock')]: { read: true, create: true, edit: true, delete: true },
        [getSubpagePermissionKey(route, 'redeem')]: { read: false },
    };

    assert.equal(canReadRoute(route, permissions), true);
    assert.deepEqual(filterSubpageTabs(route, [{ id: 'stock' }, { id: 'redeem' }, { id: 'lostUnlost' }], permissions), [{ id: 'stock' }]);
    assert.equal(canPerformPageAction(route, 'create', permissions, false, 'stock'), true);
    assert.equal(canPerformPageAction(route, 'create', permissions, false, 'redeem'), false);
});

test('allows actions only when their page and tab permissions grant them', () => {
    const route = '/contract/approve/approval_list';
    const tabKey = getSubpagePermissionKey(route, 'ceo');
    const permissions = {
        [route]: { read: true },
        [tabKey]: { read: true, approve: true },
    };

    assert.equal(canPerformPageAction(route, 'approve', permissions, false, 'ceo'), true);
    assert.equal(canPerformPageAction(route, 'edit', permissions, false, 'ceo'), false);
    assert.equal(canPerformPageAction(route, 'approve', { ...permissions, [tabKey]: { approve: true } }, false, 'ceo'), false);
    assert.equal(canPerformPageAction(route, 'approve', {}, false, 'ceo'), true);
    assert.equal(canPerformPageAction(route, 'approve', {}, true, 'ceo'), true);
});

test('usePageActionPermissions reads action access from the page permission context', () => {
    const route = '/team/member/list';
    const permissions = { [route]: { read: true, create: true } };
    let canCreate;
    let canDelete;

    function Probe() {
        const canPerform = usePageActionPermissions(route);
        canCreate = canPerform('create');
        canDelete = canPerform('delete');
        return null;
    }

    renderToStaticMarkup(createElement(
        PagePermissionsContext.Provider,
        { value: { permissions, isSuperAdmin: false } },
        createElement(Probe),
    ));

    assert.equal(canCreate, true);
    assert.equal(canDelete, false);
});

test('useSubpageTabs resolves display values to permission tab IDs for actions', () => {
    const route = '/settings/product_device/list';
    const permissions = {
        [route]: { read: true },
        [getSubpagePermissionKey(route, 'model')]: { read: true, edit: true, delete: true },
    };
    let canEdit;
    let canDelete;

    function Probe() {
        const { canPerform } = useSubpageTabs(route, ['Model'], 'Model');
        canEdit = canPerform('edit');
        canDelete = canPerform('delete');
        return null;
    }

    renderToStaticMarkup(createElement(
        PagePermissionsContext.Provider,
        { value: { permissions, isSuperAdmin: false } },
        createElement(Probe),
    ));

    assert.equal(canEdit, true);
    assert.equal(canDelete, true);
});

test('supports History Service Name, History Service Status, and Contact subpage permissions', () => {
    const route = '/settings/product_device/list';
    const tabs = ['History Service', 'History Service Status', 'Contact'];
    const permissions = {
        [route]: { read: true },
        [getSubpagePermissionKey(route, 'history_service')]: { read: true, create: true },
        [getSubpagePermissionKey(route, 'history_service_status')]: { read: false },
        [getSubpagePermissionKey(route, 'contact')]: { read: true, create: true, edit: true },
    };

    assert.deepEqual(filterSubpageTabs(route, tabs, permissions, false), ['History Service', 'Contact']);
    assert.equal(canPerformPageAction(route, 'create', permissions, false, 'history_service'), true);
    assert.equal(canPerformPageAction(route, 'create', permissions, false, 'history_service_status'), false);
    assert.equal(canPerformPageAction(route, 'edit', permissions, false, 'contact'), true);
    assert.deepEqual(getPagePermissionActions(route, 'history_service_status'), ['create', 'edit', 'delete']);
    assert.deepEqual(getPagePermissionActions(route, 'contact'), ['create', 'edit', 'delete']);
});
