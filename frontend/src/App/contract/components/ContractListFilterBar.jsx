import { FaSearch } from 'react-icons/fa';
import DateFilterDropdown from '../../components/DateFilterDropdown';

export default function ContractListFilterBar({ search, onSearchChange, onDateFilter, initialRange }) {
    return (
        <div className="flex flex-wrap items-center gap-3">
            <form
                className="flex items-center gap-2 rounded-lg border border-transparent bg-gray-100 px-3 py-2 transition focus-within:border-blue-500 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-100"
                onSubmit={(event) => event.preventDefault()}
            >
                <FaSearch className="text-gray-400" />
                <input
                    type="search"
                    value={search}
                    onChange={(event) => onSearchChange(event.target.value)}
                    placeholder="Starts with: ID, name, ID number, contract..."
                    aria-label="Search contracts by prefix"
                    className="w-56 bg-transparent text-sm outline-none placeholder:text-gray-400"
                />
            </form>
            <DateFilterDropdown
                key={initialRange ? `${initialRange.start?.getTime()}-${initialRange.end?.getTime()}` : 'unset'}
                onFilter={onDateFilter}
                initialRange={initialRange}
            />
        </div>
    );
}
