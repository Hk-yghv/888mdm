import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MdKeyboardArrowDown, MdKeyboardArrowLeft, MdKeyboardArrowRight } from 'react-icons/md';
import { animateTableRows } from '../../utils/tableRowAnimation';
import {
    exportTableModelsToExcel,
    extractVisibleTableModels,
    getRouteExportRoot,
    getVisibleTables,
    registerTableExportHandler,
} from '../../utils/excelExport';

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100, 500];

const PaginationFooter = ({
    currentPage,
    itemsPerPage,
    label,
    onItemsPerPageChange,
    onPageChange,
    totalCount,
    className = 'mt-4 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-gray-200 pt-4 text-sm text-gray-500 select-none',
}) => {
    const [dropdownOpen, setDropdownOpen] = useState(false);
    const [dropdownRendered, setDropdownRendered] = useState(false);
    const [dropdownClosing, setDropdownClosing] = useState(false);
    const dropdownRef = useRef(null);
    const footerRef = useRef(null);
    const pendingAnimationRef = useRef(null);
    const exportPropsRef = useRef(null);
    const exportHandlerRef = useRef(null);
    const pageCount = Math.max(1, Math.ceil(totalCount / itemsPerPage));
    const firstItem = totalCount === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1;
    const lastItem = Math.min(currentPage * itemsPerPage, totalCount);
    exportPropsRef.current = {
        currentPage,
        itemsPerPage,
        totalCount,
        onItemsPerPageChange,
        onPageChange,
    };

    const exportAllPages = async () => {
        const original = exportPropsRef.current;
        if (!original || original.totalCount <= 0) {
            throw new Error('There are no records to export.');
        }

        const exportLimit = Math.max(original.itemsPerPage, Math.min(500, original.totalCount));
        const pages = Math.ceil(original.totalCount / exportLimit);
        const exportedModels = [];
        let previousSignatures = [];

        const tableSignatures = (tables) => tables.map((table) => {
            const rows = [...table.tBodies].flatMap((body) => [...body.rows])
                .filter((row) => row.getClientRects().length > 0);
            return `${rows.length}:${rows[0]?.innerText || ''}:${rows[rows.length - 1]?.innerText || ''}`;
        });

        const waitForPage = async (targetPage, expectedRows) => {
            const startedAt = Date.now();
            let sawLoading = false;
            while (Date.now() - startedAt < 45000) {
                const current = exportPropsRef.current;
                const root = getRouteExportRoot();
                const tables = getVisibleTables(root);
                if (current?.currentPage === targetPage && current.itemsPerPage === exportLimit && tables.length) {
                    if (tables.some((table) => table.querySelector('tbody [role="alert"]'))) {
                        throw new Error('The table failed to load all records for Excel export.');
                    }
                    const isLoading = tables.some((table) => /\bloading\b/i.test(table.innerText || ''));
                    sawLoading = sawLoading || isLoading;
                    const rows = [...tables[0].tBodies].flatMap((body) => [...body.rows])
                        .filter((row) => row.getClientRects().length > 0);
                    const signatures = tableSignatures(tables);
                    const changed = signatures.some((signature, index) => signature !== previousSignatures[index]);
                    if (!isLoading && rows.length >= expectedRows
                        && (sawLoading || changed || Date.now() - startedAt >= 600)) {
                        previousSignatures = signatures;
                        return;
                    }
                }
                await new Promise((resolve) => window.setTimeout(resolve, 50));
            }
            throw new Error('Timed out while loading all filtered records for Excel export.');
        };

        try {
            const root = getRouteExportRoot();
            previousSignatures = tableSignatures(getVisibleTables(root));
            if (original.itemsPerPage !== exportLimit || original.currentPage !== 1) {
                original.onItemsPerPageChange(exportLimit);
                original.onPageChange(1);
            }
            await waitForPage(1, Math.min(exportLimit, original.totalCount));

            for (let page = 1; page <= pages; page += 1) {
                if (page > 1) {
                    const current = exportPropsRef.current;
                    previousSignatures = tableSignatures(getVisibleTables(getRouteExportRoot()));
                    current.onPageChange(page);
                    await waitForPage(page, Math.min(exportLimit, original.totalCount - ((page - 1) * exportLimit)));
                }

                const currentModels = extractVisibleTableModels(getRouteExportRoot());
                if (!currentModels.length) throw new Error('No visible table could be exported.');
                currentModels.forEach((model, index) => {
                    if (!exportedModels[index]) {
                        exportedModels[index] = { ...model, rows: [...model.rows] };
                        return;
                    }
                    if (model.columns.join('\u0000') !== exportedModels[index].columns.join('\u0000')) {
                        throw new Error('The table columns changed during Excel export.');
                    }
                    exportedModels[index].rows.push(...model.rows);
                });
            }

            await exportTableModelsToExcel(exportedModels, { pathname: window.location.pathname });
        } finally {
            const current = exportPropsRef.current;
            if (current && current.itemsPerPage !== original.itemsPerPage) {
                current.onItemsPerPageChange(original.itemsPerPage);
            }
            if (current && current.currentPage !== original.currentPage) {
                current.onPageChange(original.currentPage);
            }
        }
    };
    exportHandlerRef.current = exportAllPages;

    useEffect(() => {
        if (dropdownOpen) {
            setDropdownRendered(true);
            setDropdownClosing(false);
        } else if (dropdownRendered) {
            setDropdownClosing(true);
            const timer = window.setTimeout(() => {
                setDropdownRendered(false);
                setDropdownClosing(false);
            }, 150);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [dropdownOpen, dropdownRendered]);

    useEffect(() => {
        if (!dropdownOpen) return undefined;
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [dropdownOpen]);

    useLayoutEffect(() => {
        const pendingAnimation = pendingAnimationRef.current;
        if (!pendingAnimation) return;

        const paginationChanged = pendingAnimation.type === 'page'
            ? currentPage === pendingAnimation.value && itemsPerPage === pendingAnimation.itemsPerPage
            : itemsPerPage === pendingAnimation.value;
        if (!paginationChanged) return;
        pendingAnimationRef.current = null;

        const routePage = footerRef.current?.closest('.route-page');
        routePage?.querySelectorAll('table tbody').forEach((body) => {
            if (body.getClientRects().length) animateTableRows(body, pendingAnimation.direction);
        });
    }, [currentPage, itemsPerPage]);

    useEffect(() => {
        const element = footerRef.current;
        if (!element) return undefined;
        return registerTableExportHandler(element, (...args) => exportHandlerRef.current(...args));
    }, []);

    const changePage = (nextPage) => {
        if (nextPage < 1 || nextPage > pageCount || nextPage === currentPage) return;
        pendingAnimationRef.current = {
            type: 'page',
            value: nextPage,
            itemsPerPage,
            direction: nextPage > currentPage ? 'from-right' : 'from-left',
        };
        onPageChange(nextPage);
    };

    return (
        <footer ref={footerRef} data-excel-export-handler="" className={className}>
            <p>{label}<span className="ml-2 rounded px-2 py-0.5 font-medium">{totalCount}</span></p>
            <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                    <p>Items per page:</p>
                    <div className="relative inline-block" ref={dropdownRef}>
                        <button
                            type="button"
                            onClick={() => setDropdownOpen((open) => !open)}
                            aria-expanded={dropdownOpen}
                            className="flex min-w-15 cursor-pointer select-none items-center justify-between gap-1 border-b border-b-gray-500 pb-0.5 text-xs font-semibold text-gray-700 transition hover:border-b-blue-600 hover:text-blue-600"
                        >
                            <span>{itemsPerPage}</span>
                            <MdKeyboardArrowDown className={`text-base text-gray-500 transition-transform duration-200 ${dropdownOpen ? 'rotate-180' : 'rotate-0'}`} />
                        </button>
                        {dropdownRendered && (
                            <div className={`absolute bottom-full left-1/2 z-50 mb-1 w-16 -translate-x-1/2 rounded-lg border border-gray-200 bg-white py-1 shadow-lg select-none ${dropdownClosing ? 'animate-dropdown-up-out' : 'animate-dropdown-up'}`}>
                                {PAGE_SIZE_OPTIONS.map((size) => (
                                    <button
                                        key={size}
                                        type="button"
                                        onClick={() => {
                                            if (size !== itemsPerPage) {
                                                pendingAnimationRef.current = {
                                                    type: 'itemsPerPage',
                                                    value: size,
                                                    direction: size > itemsPerPage ? 'from-right' : 'from-left',
                                                };
                                            }
                                            onItemsPerPageChange(size);
                                            setDropdownOpen(false);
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
                    <button type="button" disabled={currentPage <= 1} onClick={() => changePage(currentPage - 1)} className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Previous page">
                        <MdKeyboardArrowLeft />
                    </button>
                    <button type="button" disabled={currentPage >= pageCount} onClick={() => changePage(currentPage + 1)} className="cursor-pointer rounded-full p-1 text-2xl transition duration-300 hover:bg-gray-200 active:scale-90 disabled:cursor-not-allowed disabled:opacity-40" aria-label="Next page">
                        <MdKeyboardArrowRight />
                    </button>
                </div>
            </div>
        </footer>
    );
};

export default PaginationFooter;
