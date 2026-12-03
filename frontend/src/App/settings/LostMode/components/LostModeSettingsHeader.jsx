import { FaPlus, FaSearch } from 'react-icons/fa';

const LostModeSettingsHeader = ({
    activeTab,
    visibleTabs,
    lostModeCount,
    botSettingCount,
    telegramBotCount,
    search,
    message,
    error,
    canCreate,
    onSearchChange,
    onCreate,
    onRetry,
    onTabChange,
}) => {
    const tabClass = (tab) => `flex shrink-0 items-center gap-2 rounded-t-[5px] border-b-2 px-4 py-2.5 text-sm font-semibold transition ${activeTab === tab
            ? 'border-blue-950 bg-white text-blue-950'
            : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
        }`;

    return (
        <>
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Code Alert/Send Settings</h1>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                    <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-64 sm:flex-none">
                        <FaSearch className="shrink-0 text-gray-400" />
                        <input
                            value={search}
                            onChange={onSearchChange}
                            placeholder="Search settings..."
                            className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                        />
                    </label>
                    {canCreate && <button type="button" onClick={onCreate} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                        <FaPlus /> {activeTab === 'lost' ? 'Create Code Alert/Send' : activeTab === 'bot' ? 'Create Bot Send' : 'Create Telegram Bot'}
                    </button>}
                </div>
            </header>

            {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
            {error && <div className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert"><span>{error}</span><button type="button" onClick={onRetry} className="font-semibold underline">Try again</button></div>}

            <nav aria-label="Code Alert/Send settings" className="mt-4 flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200">
                {visibleTabs.includes('lost') && <button type="button" onClick={() => onTabChange('lost')} className={tabClass('lost')}>Code Alert/Send</button>}
                {visibleTabs.includes('bot') && <button type="button" onClick={() => onTabChange('bot')} className={tabClass('bot')}>Bot Send</button>}
                {visibleTabs.includes('telegram') && <button type="button" onClick={() => onTabChange('telegram')} className={tabClass('telegram')}>Bot</button>}
            </nav>
        </>
    );
};

export default LostModeSettingsHeader;
