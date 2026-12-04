import { useEffect, useMemo, useState } from 'react';

function toDateKey(date) {
    if (!date) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

export function getInitialContractDateRange(defaultToday, now = new Date()) {
    if (!defaultToday) return null;
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return { start: today, end: new Date(today) };
}

export default function useContractListFilters(
    currentPage,
    itemsPerPage,
    setCurrentPage,
    { defaultToday = false, dateField = 'createdAt' } = {},
) {
    const [initialRange] = useState(() => getInitialContractDateRange(defaultToday));
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [fromDate, setFromDate] = useState(() => toDateKey(initialRange?.start));
    const [toDate, setToDate] = useState(() => toDateKey(initialRange?.end));

    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setAppliedSearch(search.trim());
            setCurrentPage(1);
        }, 300);
        return () => window.clearTimeout(timeout);
    }, [search, setCurrentPage]);

    const handleDateFilter = ({ start, end }) => {
        setFromDate(toDateKey(start));
        setToDate(toDateKey(end));
        setCurrentPage(1);
    };

    const query = useMemo(() => ({
        page: currentPage,
        limit: itemsPerPage,
        search: appliedSearch,
        fromDate,
        toDate,
        dateField,
    }), [currentPage, itemsPerPage, appliedSearch, fromDate, toDate, dateField]);

    return { query, search, setSearch, handleDateFilter, initialRange };
}
