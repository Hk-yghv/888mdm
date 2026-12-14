export const WORKSPACE_STORAGE_KEY = 'mdm_workspace_tabs_v1';

const createTabId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `workspace-${Date.now()}-${Math.random().toString(36).slice(2)}`;
};

export const createWorkspaceTab = (title = 'Page 1', route = '/dashboard') => ({
    id: createTabId(),
    title,
    route,
    initialRoute: route,
});

const createDefaultState = (route) => {
    const tab = createWorkspaceTab('Page 1', route);
    return {
        tabs: [tab],
        activeTabId: tab.id,
        error: '',
    };
};

const normalizeTabs = (tabs) => (
    Array.isArray(tabs)
        ? tabs.filter((tab) => (
            tab
            && typeof tab.id === 'string'
            && typeof tab.title === 'string'
            && typeof tab.route === 'string'
        ))
        : []
);

export const loadWorkspaceState = (storage, defaultRoute = '/dashboard') => {
    try {
        const rawState = storage?.getItem(WORKSPACE_STORAGE_KEY);
        if (!rawState) return createDefaultState(defaultRoute);

        const parsed = JSON.parse(rawState);
        const tabs = normalizeTabs(parsed?.tabs).map((tab) => ({
            ...tab,
            initialRoute: tab.route,
        }));
        if (tabs.length === 0) return createDefaultState(defaultRoute);

        const activeTabId = tabs.some((tab) => tab.id === parsed.activeTabId)
            ? parsed.activeTabId
            : tabs[0].id;

        return {
            tabs,
            activeTabId,
            error: '',
        };
    } catch (error) {
        const defaultState = createDefaultState(defaultRoute);
        return {
            ...defaultState,
            error: error instanceof Error
                ? `Could not load saved workspace: ${error.message}`
                : 'Could not load saved workspace.',
        };
    }
};

export const saveWorkspaceState = (storage, state) => {
    storage.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify({
        tabs: state.tabs.map(({ id, title, route }) => ({ id, title, route })),
        activeTabId: state.activeTabId,
    }));
};
