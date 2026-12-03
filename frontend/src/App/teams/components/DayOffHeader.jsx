import { FaPlus, FaSearch } from 'react-icons/fa';

const DayOffHeader = ({ search, message, error, canCreate, onSearchChange, onCreate, onRetry }) => (
    <>
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl font-bold leading-tight text-gray-800">Team Day Off</h1>
            <div className="flex w-full flex-wrap items-center gap-3 sm:w-auto">
                <label className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 sm:w-64 sm:flex-none">
                    <FaSearch className="shrink-0 text-gray-400" />
                    <input
                        value={search}
                        onChange={onSearchChange}
                        placeholder="Search Day Off..."
                        className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                    />
                </label>
                {canCreate && <button type="button" onClick={onCreate} className="flex items-center gap-2 rounded-[5px] bg-blue-950 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800">
                    <FaPlus /> Create Day Off
                </button>}
            </div>
        </header>
        {message && <div className="mt-3 rounded-[5px] border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{message}</div>}
        {error && (
            <div className="mt-3 flex items-center justify-between gap-3 rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                <span>{error}</span>
                <button type="button" onClick={onRetry} className="font-semibold underline">Try again</button>
            </div>
        )}
    </>
);

export default DayOffHeader;
