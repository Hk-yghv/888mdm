import {
    canPerformPageAction,
    hasReadableSubpages,
    PAGE_PERMISSION_ALIASES,
} from './pageTabPermissions.js';

export function hasConfiguredPermissions(permissions) {
    return Boolean(permissions && typeof permissions === 'object' && Object.keys(permissions).length);
}

export function matchesRoute(pathname, route) {
    const normalizedPath = pathname.replace(/\/+$/, '') || '/';
    const routePattern = route
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/:[^/]+/g, '[^/]+');
    return new RegExp(`^${routePattern}$`).test(normalizedPath);
}

export function canReadRoute(pathname, permissions) {
    if (!hasConfiguredPermissions(permissions)) return true;
    const matchedPermission = Object.entries(permissions)
        .find(([route]) => matchesRoute(pathname, route));
    if (matchedPermission) {
        return matchedPermission[1]?.read === true
            && hasReadableSubpages(matchedPermission[0], permissions);
    }
    const aliasRoute = Object.keys(PAGE_PERMISSION_ALIASES).find((route) => matchesRoute(pathname, route));
    return (PAGE_PERMISSION_ALIASES[aliasRoute] || []).some((alias) => (
        alias.readActions.some((action) => canPerformPageAction(
            alias.route,
            action,
            permissions,
            false,
            alias.tabId,
        ))
    ));
}

export function firstReadableRoute(permissions, routes) {
    return routes.find((route) => canReadRoute(route, permissions)) || '';
}

export function resolveDefaultRoute(defaultPage, permissions, routes) {
    if (defaultPage && routes.includes(defaultPage) && canReadRoute(defaultPage, permissions)) {
        return defaultPage;
    }
    return hasConfiguredPermissions(permissions)
        ? firstReadableRoute(permissions, routes)
        : '';
}
