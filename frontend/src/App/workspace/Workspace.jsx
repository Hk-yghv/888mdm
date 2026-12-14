import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaPlus, FaTimes } from 'react-icons/fa';
import {
    createWorkspaceTab,
    loadWorkspaceState,
    saveWorkspaceState,
} from './workspaceStorage';

const getNextPageTitle = (tabs) => {
    const pageNumbers = tabs
        .map((tab) => /^Page (\d+)$/.exec(tab.title))
        .filter(Boolean)
        .map((match) => Number(match[1]));
    const nextNumber = pageNumbers.length > 0 ? Math.max(...pageNumbers) + 1 : tabs.length + 1;
    return `Page ${nextNumber}`;
};

const getEmbeddedSrc = (tab) => {
    const separator = tab.initialRoute.includes('?') ? '&' : '?';
    return `${tab.initialRoute}${separator}embedded=true&tabId=${encodeURIComponent(tab.id)}`;
};

export default function Workspace() {
    const [searchParams, setSearchParams] = useSearchParams();
    const fromRoute = searchParams.get('from') || '/dashboard';
    const [initialState] = useState(() => loadWorkspaceState(window.localStorage, fromRoute));
    const [tabs, setTabs] = useState(initialState.tabs);
    const [activeTabId, setActiveTabId] = useState(initialState.activeTabId);
    const [storageError, setStorageError] = useState(initialState.error);
    const [fullTabId, setFullTabId] = useState(searchParams.get('fullTab') || '');

    const activeTab = useMemo(
        () => tabs.find((tab) => tab.id === activeTabId) || tabs[0],
        [activeTabId, tabs],
    );

    useEffect(() => {
        try {
            saveWorkspaceState(window.localStorage, { tabs, activeTabId });
        } catch (error) {
            setStorageError(error instanceof Error
                ? `Could not save workspace: ${error.message}`
                : 'Could not save workspace.');
        }
    }, [activeTabId, tabs]);

    useEffect(() => {
        const handleRouteUpdate = (event) => {
            if (event.origin !== window.location.origin) return;
            if (event.data?.type === 'mdm-workspace-exit') {
                setFullTabId('');
                const nextSearch = new URLSearchParams(searchParams);
                nextSearch.delete('fullTab');
                setSearchParams(nextSearch, { replace: true });
                return;
            }
            if (event.data?.type !== 'mdm-workspace-route') return;
            const tabId = event.data.tabId;
            const route = event.data.route;
            if (typeof tabId !== 'string' || typeof route !== 'string') return;

            setTabs((current) => current.map((tab) => (
                tab.id === tabId ? { ...tab, route } : tab
            )));
        };

        window.addEventListener('message', handleRouteUpdate);
        return () => window.removeEventListener('message', handleRouteUpdate);
    }, [searchParams, setSearchParams]);

    const createTab = () => {
        const route = activeTab?.route || fromRoute;
        const tab = createWorkspaceTab(getNextPageTitle(tabs), route);
        setTabs((current) => [...current, tab]);
        setActiveTabId(tab.id);
    };

    const closeTab = (tabId) => {
        const tabIndex = tabs.findIndex((tab) => tab.id === tabId);
        if (tabIndex === -1) return;

        const nextTabs = tabs.filter((tab) => tab.id !== tabId);
        setTabs(nextTabs);
        if (activeTabId === tabId) {
            const nextActiveIndex = Math.min(tabIndex, nextTabs.length - 1);
            setActiveTabId(nextTabs[nextActiveIndex]?.id || '');
        }
        if (fullTabId === tabId) {
            setFullTabId('');
            const nextSearch = new URLSearchParams(searchParams);
            nextSearch.delete('fullTab');
            setSearchParams(nextSearch, { replace: true });
        }
    };

    const openFullTab = (tabId) => {
        setActiveTabId(tabId);
        setFullTabId(tabId);
        const nextSearch = new URLSearchParams(searchParams);
        nextSearch.set('fullTab', tabId);
        setSearchParams(nextSearch, { replace: true });
    };

    const isFullScreen = Boolean(fullTabId);

    return (
        <main className="relative min-h-[calc(100vh-52px)] min-w-0 flex-1 overflow-hidden bg-slate-100">
            {!isFullScreen && (
                <header className="flex h-[52px] shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4">
                    <div>
                        <h1 className="text-lg font-bold text-slate-800">Workspace Tabs</h1>
                        <p className="text-xs text-slate-500">Select a tab to open its full System page.</p>
                    </div>
                    <button
                        type="button"
                        onClick={createTab}
                        className="inline-flex h-10 items-center gap-2 rounded-md bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800"
                    >
                        <FaPlus aria-hidden="true" />
                        Create
                    </button>
                </header>
            )}

            {!isFullScreen && storageError && (
                <p role="alert" className="border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
                    {storageError}
                </p>
            )}

            <section
                aria-label="Workspace tab overview"
                className={isFullScreen
                    ? 'absolute inset-0'
                    : 'h-[calc(100vh-104px)] overflow-auto p-5'}
            >
                <div className={isFullScreen ? '' : 'grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4'}>
                    {tabs.map((tab) => {
                        const isSelected = tab.id === fullTabId;
                        const isHidden = isFullScreen && !isSelected;
                        return (
                            <article
                                key={tab.id}
                                hidden={isHidden}
                                className={isSelected
                                    ? 'fixed inset-0 z-[1100] overflow-hidden bg-white'
                                    : 'relative overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm transition hover:-translate-y-1 hover:border-blue-400 hover:shadow-lg'}
                            >
                                <div className={isSelected ? 'absolute inset-0 overflow-hidden' : 'h-48 overflow-hidden bg-slate-50'}>
                                    <iframe
                                        title={tab.title}
                                        src={getEmbeddedSrc(tab)}
                                        tabIndex={isSelected ? undefined : -1}
                                        aria-hidden={isSelected ? undefined : 'true'}
                                        className={isSelected
                                            ? 'h-full w-full border-0'
                                            : 'pointer-events-none h-[800px] w-[1200px] origin-top-left scale-[0.25] border-0'}
                                    />
                                </div>
                                {!isSelected && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => openFullTab(tab.id)}
                                            className="absolute inset-x-0 top-0 h-48"
                                            aria-label={`Open ${tab.title}`}
                                        />
                                        <div className="flex items-center gap-2 border-t border-slate-200 px-3 py-2">
                                            <button
                                                type="button"
                                                onClick={() => openFullTab(tab.id)}
                                                className="min-w-0 flex-1 truncate text-left text-sm font-semibold text-slate-800"
                                            >
                                                {tab.title}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => closeTab(tab.id)}
                                                aria-label={`Close ${tab.title}`}
                                                title={`Close ${tab.title}`}
                                                className="rounded p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
                                            >
                                                <FaTimes aria-hidden="true" />
                                            </button>
                                        </div>
                                    </>
                                )}
                            </article>
                        );
                    })}
                </div>
            </section>

        </main>
    );
}
