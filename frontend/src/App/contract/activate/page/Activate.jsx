import React, { useState, useEffect } from 'react';

import TableActivate from '../components/TableActivate';
import PaginationFooter from '../../../components/PaginationFooter';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Activate = () => {
    const [totalActivate, setTotalActivate] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const { query, search, setSearch, handleDateFilter } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
        { dateField: 'registrationDate' },
    );

    useEffect(() => {
        const pageCount = Math.max(1, Math.ceil(totalActivate / itemsPerPage));
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [totalActivate, itemsPerPage]);

    return (
        <div className='flex-1 min-w-0 h-[calc(100vh-52px)] p-6 bg-gray-50 overflow-hidden flex flex-col'>
            <div className='flex flex-col flex-1 min-h-0'>

                {/* ============ Header ============ */}
                <header className='flex flex-wrap gap-4 items-center justify-between select-none shrink-0 relative z-20'>
                    <h1 className='font-bold text-2xl text-gray-800 leading-tight'>Activated List</h1>
                    <div className='flex items-center gap-4'>
                        <ContractListFilterBar search={search} onSearchChange={setSearch} onDateFilter={handleDateFilter} />
                    </div>
                </header>

                {/* ============ Table ============ */}
                <div className='mt-5 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm'>
                    <TableActivate onCountChange={setTotalActivate} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />
                </div>

                {/* ============ Footer ============ */}
                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total Activate:"
                    totalCount={totalActivate}
                    onItemsPerPageChange={(size) => {
                        setItemsPerPage(size);
                        setCurrentPage(1);
                    }}
                    onPageChange={setCurrentPage}
                />
            </div>

        </div>
    );
};

export default Activate;