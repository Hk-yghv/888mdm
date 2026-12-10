import { FaSearch } from 'react-icons/fa';
import DateFilterDropdown from '../../components/DateFilterDropdown';
import CustomSelect from '../applicent/components/create_contract/CustomSelect';

const REDEMPTION_STATUS_OPTIONS = [
    { value: '', label: 'All' },
    { value: 'Pending', label: 'Pending' },
    { value: 'Redeem', label: 'Redeem' },
    { value: 'Renew', label: 'Renew' },
];

const DEVICE_STATUS_OPTIONS = [
    { value: '', label: 'All' },
    { value: 'Pending Unenrole', label: 'Pending Unenrole' },
    { value: 'Enroled', label: 'Enroled' },
    { value: 'Unenrole', label: 'Unenrole' },
];

export default function ContractListFilterBar({
    search,
    onSearchChange,
    onDateFilter,
    initialRange,
    showRedeemFilters = false,
    redemptionStatus,
    onRedemptionStatusChange,
    deviceStatus,
    onDeviceStatusChange,
}) {
    return (
        <div className="flex flex-wrap items-center gap-3">
            {showRedeemFilters && onRedemptionStatusChange && (
                <CustomSelect
                    value={redemptionStatus}
                    onChange={onRedemptionStatusChange}
                    options={REDEMPTION_STATUS_OPTIONS}
                    ariaLabel="Filter by Redeem status"
                    className="w-36"
                />
            )}
            {showRedeemFilters && onDeviceStatusChange && (
                <CustomSelect
                    value={deviceStatus}
                    onChange={onDeviceStatusChange}
                    options={DEVICE_STATUS_OPTIONS}
                    ariaLabel="Filter by device status"
                    className="w-44"
                />
            )}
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
