import { hasReadableSubpages } from './pageTabPermissions.js';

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
    return matchedPermission?.[1]?.read === true
        && hasReadableSubpages(matchedPermission[0], permissions);
}

export function firstReadableRoute(permissions, routes) {
    return routes.find((route) => canReadRoute(route, permissions)) || '';
}
