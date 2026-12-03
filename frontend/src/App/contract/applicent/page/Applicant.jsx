import React, { useState, useEffect } from 'react';
import { FaPlus } from 'react-icons/fa';

import TableApplicent from '../components/TableApplicent';
import ModalChooseCustomer from '../components/ModalChooseCustomer';
import PaginationFooter from '../../../components/PaginationFooter';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Applicant = () => {
    const canPerform = usePageActionPermissions('/contract/applicant/applicant_list');
    const [totalApplicant, setTotalApplicant] = useState(0);
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [isChooseCustomerOpen, setIsChooseCustomerOpen] = useState(false);
    const { query, search, setSearch, handleDateFilter } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
    );

    useEffect(() => {
        const pageCount = Math.max(1, Math.ceil(totalApplicant / itemsPerPage));
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [totalApplicant, itemsPerPage]);

    return (
        <div className='flex-1 min-w-0 h-[calc(100vh-52px)] p-6 bg-gray-50 overflow-hidden flex flex-col'>
            <div className='flex flex-col flex-1 min-h-0'>

                {/* ============ Header ============ */}
                <header className='flex flex-wrap gap-4 items-center justify-between select-none shrink-0 relative z-20'>
                    <h1 className='font-bold text-2xl text-gray-800 leading-tight'>Applicant List</h1>
                    <div className='flex items-center gap-4'>
                        <ContractListFilterBar search={search} onSearchChange={setSearch} onDateFilter={handleDateFilter} />

                        <div className='h-8 w-px bg-gray-300'></div>

                        {canPerform('create') && (
                            <button
                                type='button'
                                onClick={() => setIsChooseCustomerOpen(true)}
                                className='flex items-center gap-2 bg-blue-950 text-white text-sm font-medium px-5 py-2.5 rounded-lg shadow-sm cursor-pointer transition duration-300 hover:bg-blue-800 hover:shadow-md active:scale-95'
                            >
                                <FaPlus className='text-xs' />
                                Create Contract
                            </button>
                        )}
                    </div>
                </header>

                {/* ============ Table ============ */}
                <div className='mt-5 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm'>
                    <TableApplicent
                        onCountChange={setTotalApplicant}
                        currentPage={currentPage}
                        itemsPerPage={itemsPerPage}
                        query={query}
                    />
                </div>

                {/* ============ Footer ============ */}
                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label="Total Applicant:"
                    totalCount={totalApplicant}
                    onItemsPerPageChange={(size) => {
                        setItemsPerPage(size);
                        setCurrentPage(1);
                    }}
                    onPageChange={setCurrentPage}
                />
            </div>

            {/* Choose Customer Modal */}
            <ModalChooseCustomer
                isOpen={isChooseCustomerOpen}
                onClose={() => setIsChooseCustomerOpen(false)}
                onCreate={() => setIsChooseCustomerOpen(false)}
            />
        </div>
    );
};

export default Applicant;