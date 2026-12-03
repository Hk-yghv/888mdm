import { useEffect, useMemo, useState } from 'react';

export default function useContractListFilters(currentPage, itemsPerPage, setCurrentPage) {
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');
    const [fromDate, setFromDate] = useState('');
    const [toDate, setToDate] = useState('');

    useEffect(() => {
        const timeout = window.setTimeout(() => {
            setAppliedSearch(search.trim());
            setCurrentPage(1);
        }, 300);
        return () => window.clearTimeout(timeout);
    }, [search, setCurrentPage]);

    const handleDateFilter = ({ start, end }) => {
        const toDateKey = (date) => {
            if (!date) return '';
            const year = date.getFullYear();
            const month = String(date.getMonth() + 1).padStart(2, '0');
            const day = String(date.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        };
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
    }), [currentPage, itemsPerPage, appliedSearch, fromDate, toDate]);

    return { query, search, setSearch, handleDateFilter };
}
