import { apiRequest } from './apiClient';

function buildQuery(values = {}) {
    const params = new URLSearchParams();
    Object.entries(values).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
    });
    const query = params.toString();
    return query ? `?${query}` : '';
}

export function getSecurityEvents(filters = {}) {
    return apiRequest(`/security-monitor/events${buildQuery(filters)}`, { tenantContext: false });
}

export function getSecurityIpRules(filters = {}) {
    return apiRequest(`/security-monitor/rules${buildQuery(filters)}`, { tenantContext: false });
}

export function getSecurityIpLocks(filters = {}) {
    return apiRequest(`/security-monitor/locks${buildQuery(filters)}`, { tenantContext: false });
}

export function saveSecurityIpRule(ip, mode, { countThreshold } = {}) {
    return apiRequest('/security-monitor/rules', {
        method: 'POST',
        tenantContext: false,
        body: JSON.stringify({ ip, mode, countThreshold }),
    });
}

export function releaseSecurityIpRule(ruleId) {
    return apiRequest(`/security-monitor/rules/${encodeURIComponent(ruleId)}`, {
        method: 'DELETE',
        tenantContext: false,
    });
}

export function releaseSecurityIpLock(ip) {
    return apiRequest('/security-monitor/locks/release', {
        method: 'POST',
        tenantContext: false,
        body: JSON.stringify({ ip }),
    });
}

export function getSecurityAlertConfig() {
    return apiRequest('/security-monitor/config', { tenantContext: false });
}

export function saveSecurityAlertConfig(config) {
    return apiRequest('/security-monitor/config', {
        method: 'PUT',
        tenantContext: false,
        body: JSON.stringify(config),
    });
}

export function testSecurityAlertConfig() {
    return apiRequest('/security-monitor/config/test', {
        method: 'POST',
        tenantContext: false,
    });
}
