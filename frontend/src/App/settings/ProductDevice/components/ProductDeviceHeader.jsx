import { FaPlus, FaSearch } from 'react-icons/fa';
import { getSettingLabel } from './productDeviceConfig';

const ProductDeviceHeader = ({
    activeTab,
    search,
    message,
    error,
    canCreate,
    onSearchChange,
    onCreate,
    onRetry,
}) => {
    const activeTabLabel = getSettingLabel(activeTab);
    return (
        <>
            <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Product / Device</h1>
                <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                    <form
                        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 transition focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-100 sm:w-64 sm:flex-none"
                        onSubmit={(event) => event.preventDefault()}
                    >
                        <FaSearch className="shrink-0 text-gray-400" />
                        <input
                            value={search}
                            onChange={(event) => onSearchChange(event.target.value)}
                            placeholder={`Search ${activeTabLabel.toLowerCase()}...`}
                            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-gray-400"
                        />
                    </form>
                    {canCreate && <button
                        type="button"
                        onClick={onCreate}
                        className="flex shrink-0 items-center justify-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
                    >
                        <FaPlus /> Create {activeTabLabel}
                    </button>}
                </div>
            </header>

            {message && (
                <div className="mt-3 shrink-0 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800" role="status">
                    {message}
                </div>
            )}
            {error && (
                <div className="mt-3 flex shrink-0 items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                    <span>{error}</span>
                    <button type="button" onClick={onRetry} className="shrink-0 font-semibold underline">Try again</button>
                </div>
            )}
        </>
    );
};

export default ProductDeviceHeader;
