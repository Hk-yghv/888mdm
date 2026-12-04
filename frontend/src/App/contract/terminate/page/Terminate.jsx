import React, { useState, useEffect } from 'react';
import { FaMobileAlt, FaHandHoldingUsd } from 'react-icons/fa';
import { MdDeleteForever } from 'react-icons/md';

import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import TableUnenroleDevice from '../components/TableUnenroleDevice';
import TableTermate from '../components/TableTermate';
import TableKillContract from '../components/TableKillContract';
import PaginationFooter from '../../../components/PaginationFooter';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Terminate = () => {
    const { activeTab, setActiveTab, visibleTabs, canReadTab } = useSubpageTabs(
        '/contract/terminate/terminate_list',
        ['terminate', 'unenrole', 'kill'],
        'terminate',
    );
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const { query, search, setSearch, handleDateFilter } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab]);

    const [counts, setCounts] = useState({ pendingTerminate: 0, unenrole: 0, kill: 0 });
    const pendingTerminateCount = counts.pendingTerminate;
    const unenroleCount = counts.unenrole;
    const killContractCount = counts.kill;
    const currentTotal = activeTab === 'terminate'
        ? pendingTerminateCount
        : activeTab === 'unenrole' ? unenroleCount : killContractCount;
    const currentTabLabel = activeTab === 'terminate'
        ? 'Pending Terminate'
        : activeTab === 'unenrole' ? 'Unenrole Device' : 'Kill Contract';

    useEffect(() => {
        const pageCount = Math.max(1, Math.ceil(currentTotal / itemsPerPage));
        setCurrentPage((page) => Math.min(page, pageCount));
    }, [currentTotal, itemsPerPage]);

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <div className='flex-1 min-w-0 h-[calc(100vh-52px)] p-6 bg-gray-50 overflow-hidden flex flex-col'>
            <div className='flex flex-col flex-1 min-h-0'>

                {/* ============ Header ============ */}
                <header className='flex flex-wrap gap-4 items-center justify-between select-none shrink-0 relative z-20'>
                    <div>
                        <h1 className='font-bold text-2xl text-gray-800 leading-tight'>Terminate List</h1>
                    </div>

                    <div className='flex items-center gap-4'>
                        <ContractListFilterBar search={search} onSearchChange={setSearch} onDateFilter={handleDateFilter} />
                    </div>
                </header>

                {/* ============ Sub Tabs: Pending Terminate, Unenrole Device & Kill Contract ============ */}
                <div className='flex items-center gap-2 mt-4 border-b border-gray-200 select-none shrink-0'>
                    {/* Tab 1: Pending Terminate */}
                    <button
                        hidden={!canReadTab('terminate')}
                        type='button'
                        onClick={() => setActiveTab('terminate')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'terminate'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaHandHoldingUsd className={`text-base ${activeTab === 'terminate' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Terminate</span>

                    </button>

                    {/* Tab 2: Unenrole Device */}
                    <button
                        hidden={!canReadTab('unenrole')}
                        type='button'
                        onClick={() => setActiveTab('unenrole')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'unenrole'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaMobileAlt className={`text-sm ${activeTab === 'unenrole' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Unenrole Device</span>

                    </button>
                    <button
                        hidden={!canReadTab('kill')}
                        type='button'
                        onClick={() => setActiveTab('kill')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'kill'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <MdDeleteForever className={`text-base ${activeTab === 'kill' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Kill Contract</span>
                    </button>
                </div>

                {/* ============ Table Content Area ============ */}
                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className='mt-3 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm bg-white'
                >
                    {activeTab === 'terminate' ? (
                        <TableTermate onCountChange={(count) => setCounts((current) => ({ ...current, pendingTerminate: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />
                    ) : activeTab === 'unenrole' ? (
                        <TableUnenroleDevice onCountChange={(count) => setCounts((current) => ({ ...current, unenrole: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />
                    ) : (
                        <TableKillContract onCountChange={(count) => setCounts((current) => ({ ...current, kill: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />
                    )}
                </HorizontalTabPanel>

                {/* ============ Footer ============ */}
                <PaginationFooter
                    currentPage={currentPage}
                    itemsPerPage={itemsPerPage}
                    label={`Total ${currentTabLabel}:`}
                    totalCount={currentTotal}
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

export default Terminate;
