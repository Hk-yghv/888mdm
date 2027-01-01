import { useEffect, useRef, useState } from 'react';
import { FaEdit, FaImage, FaTag, FaTrash } from 'react-icons/fa';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import { COLUMNS, getSettingLabel, readPath } from './productDeviceConfig';

const ProductDeviceTable = ({
    activeTab,
    settingTypes,
    settings,
    loading,
    error,
    deleting,
    rows,
    filteredRows,
    totalCount,
    countsByType,
    currentPage,
    itemsPerPage,
    pageCount,
    firstItem,
    lastItem,
    canEdit,
    canDelete,
    onTabChange,
    onEdit,
    onDelete,
    onViewImage,
    onPageChange,
    onItemsPerPageChange,
}) => {
    const columns = COLUMNS[activeTab];
    const [isItemsDropdownOpen, setIsItemsDropdownOpen] = useState(false);
    const [isItemsRendered, setIsItemsRendered] = useState(false);
    const [isItemsClosing, setIsItemsClosing] = useState(false);
    const itemsDropdownRef = useRef(null);

    useEffect(() => {
        if (isItemsDropdownOpen) {
            setIsItemsRendered(true);
            setIsItemsClosing(false);
        } else if (isItemsRendered) {
            setIsItemsClosing(true);
            const timer = window.setTimeout(() => {
                setIsItemsRendered(false);
                setIsItemsClosing(false);
            }, 150);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [isItemsDropdownOpen, isItemsRendered]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (itemsDropdownRef.current && !itemsDropdownRef.current.contains(event.target)) {
                setIsItemsDropdownOpen(false);
            }
        };
        if (isItemsDropdownOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isItemsDropdownOpen]);

    return (
        <>
            <div className="mt-4 flex shrink-0 items-center gap-2 overflow-x-auto border-b border-gray-200 select-none" role="tablist" aria-label="Product and device settings">
                {settingTypes.map((type) => {
                    const isActive = activeTab === type;
                    const count = countsByType[type] ?? settings.filter((setting) => setting.settingType === type).length;
                    return (
                        <button
                            key={type}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => onTabChange(type)}
                            className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-t-[5px] border-b-2 px-4 py-2.5 text-xs font-semibold transition ${isActive
                                ? 'border-blue-950 bg-white text-blue-950'
                                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                                }`}
                        >
                            <FaTag className={isActive ? 'text-blue-950' : 'text-gray-400'} />
                            <span>{getSettingLabel(type)}</span>
                        </button>
                    );
                })}
            </div>

            <HorizontalTabPanel
                as="section"
                activeKey={activeTab}
                tabOrder={settingTypes}
                className="mt-3 min-h-0 flex-1 overflow-auto rounded-[5px] border border-gray-200 bg-white shadow-sm"
            >
                <table className="min-w-full whitespace-nowrap text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 uppercase tracking-wider text-slate-700">
                        <tr>
                            {columns.map(([key, label]) => <th key={key} className="px-3 py-3">{label}</th>)}
                            <th className="px-3 py-3 text-right">Actions</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                        {loading && <tr><td colSpan={columns.length + 1} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                        {!loading && !error && rows.map((row) => (
                            <tr key={row._id} className="hover:bg-gray-100">
                                {columns.map(([key]) => {
                                    const value = readPath(row, key);
                                    return (
                                        <td
                                            key={key}
                                            className={`px-3 py-2 ${key === 'settingId' ? 'font-mono' : ''}`}
                                        >
                                            {key === 'thumbnailData' ? (
                                                row.hasImage ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => onViewImage(row)}
                                                        className="inline-flex rounded border border-blue-200 bg-blue-50 p-1 hover:bg-blue-100"
                                                        aria-label={`View ${row.name} image`}
                                                    >
                                                        {row.thumbnailData
                                                            ? <img src={row.thumbnailData} alt="" className="h-12 w-12 rounded object-contain" />
                                                            : <span className="inline-flex items-center gap-1 px-2 py-1 text-blue-700"><FaImage /> View</span>}
                                                    </button>
                                                ) : '—'
                                            ) : key === 'showAccounts' ? (
                                                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${value ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-600'}`}>
                                                    {value ? 'Shown' : 'Hidden'}
                                                </span>
                                            ) : value === null || value === undefined || value === '' ? '—' : value}
                                        </td>
                                    );
                                })}
                                <td className="px-3 py-2">
                                    <div className="flex justify-end gap-2">
                                        {canEdit(row) && <button
                                            type="button"
                                            onClick={() => onEdit(row)}
                                            className="rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 hover:bg-blue-100"
                                            aria-label={`Edit ${row.name || row.settingId}`}
                                        >
                                            <FaEdit />
                                        </button>}
                                        {canDelete(row) && <button
                                            type="button"
                                            onClick={() => onDelete(row)}
                                            disabled={deleting}
                                            className="rounded border border-rose-200 bg-rose-50 p-2 text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                                            aria-label={`Delete ${row.name || row.settingId}`}
                                        >
                                            <FaTrash />
                                        </button>}
                                    </div>
                                </td>
                            </tr>
                        ))}
                        {!loading && !error && !filteredRows.length && (
                            <tr><td colSpan={columns.length + 1} className="p-6 text-center text-gray-500">No {getSettingLabel(activeTab)} records</td></tr>
                        )}
                    </tbody>
                </table>
            </HorizontalTabPanel>

            <footer className="mt-4 flex shrink-0 items-center justify-between border-t border-gray-200 pt-4 text-sm text-gray-500 select-none">
                <p>Total {getSettingLabel(activeTab)}: <span className="ml-2">{totalCount}</span></p>
                <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                        <p>Items per page:</p>
                        <div className="relative inline-block" ref={itemsDropdownRef}>
                            <button
                                type="button"
                                onClick={() => setIsItemsDropdownOpen((open) => !open)}
                                aria-expanded={isItemsDropdownOpen}
                                className="flex min-w-15 cursor-pointer select-none items-center justify-between gap-1 border-b border-b-gray-500 pb-0.5 text-xs font-semibold text-gray-700 transition hover:border-b-blue-600 hover:text-blue-600"
                            >
                                <span>{itemsPerPage}</span>
                                <MdKeyboardArrowDown className={`text-base text-gray-500 transition-transform duration-200 ${isItemsDropdownOpen ? 'rotate-180' : 'rotate-0'}`} />
                            </button>
                            {isItemsRendered && (
                                <div className={`absolute bottom-full left-1/2 z-50 mb-1 w-16 -translate-x-1/2 select-none rounded-lg border border-gray-200 bg-white py-1 shadow-lg ${isItemsClosing ? 'animate-dropdown-up-out' : 'animate-dropdown-up'}`}>
                                    {[10, 25, 50, 100, 500].map((size) => (
                                        <button
                                            key={size}
                                            type="button"
                                            onClick={() => {
                                                onItemsPerPageChange(size);
                                                setIsItemsDropdownOpen(false);
                                            }}
                                            className={`w-full cursor-pointer py-1.5 text-center text-xs font-medium transition ${itemsPerPage === size
                                                ? 'bg-blue-600 font-bold text-white'
                                                : 'text-gray-700 hover:bg-blue-50 hover:text-blue-600'
                                                }`}
                                        >
                                            {size}
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                    <p>{firstItem} - {lastItem} of {totalCount}</p>
                    <div className="flex items-center gap-1">
                        <button
                            type="button"
                            disabled={currentPage <= 1}
                            onClick={() => onPageChange((page) => page - 1)}
                            className="cursor-pointer rounded-full p-1 text-2xl transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Previous page"
                        >
                            <MdKeyboardArrowLeft />
                        </button>
                        <button
                            type="button"
                            disabled={currentPage >= pageCount}
                            onClick={() => onPageChange((page) => page + 1)}
                            className="cursor-pointer rounded-full p-1 text-2xl transition hover:bg-gray-200 disabled:cursor-not-allowed disabled:opacity-40"
                            aria-label="Next page"
                        >
                            <MdKeyboardArrowRight />
                        </button>
                    </div>
                </div>
            </footer>
        </>
    );
};

export default ProductDeviceTable;
