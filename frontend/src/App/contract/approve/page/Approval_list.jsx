import React, { useState, useEffect } from 'react';
import { FaUserTie, FaMobileAlt, FaFileInvoiceDollar, FaCalendarAlt } from 'react-icons/fa';

import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import TableApproveCEO from '../components/TableApproveCEO';
import TableEnroleDevice from '../components/TableEnroleDevice';
import TableApproveAccounting from '../components/TableApproveAccounting';
import TablePaymentSchedule from '../components/TablePaymentSchedule';
import PaginationFooter from '../../../components/PaginationFooter';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Approval_list = () => {
    const { activeTab, setActiveTab, visibleTabs, canReadTab } = useSubpageTabs(
        '/contract/approve/approval_list',
        ['ceo', 'enrole', 'accounting', 'schedule'],
        'ceo',
    );
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const { query, search, setSearch, handleDateFilter, initialRange } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
        { defaultToday: true, dateField: 'registrationDate' },
    );

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab]);

    const [counts, setCounts] = useState({ ceo: 0, enrole: 0, accounting: 0, schedule: 0 });
    const ceoCount = counts.ceo;
    const enroleCount = counts.enrole;
    const accountingCount = counts.accounting;

    const currentTotal = activeTab === 'ceo'
        ? ceoCount
        : activeTab === 'enrole'
            ? enroleCount
            : activeTab === 'accounting'
                ? accountingCount
                : counts.schedule;

    const currentTabLabel = activeTab === 'ceo'
        ? 'Approved CEO'
        : activeTab === 'enrole'
            ? 'Enrole Device'
            : activeTab === 'accounting'
                ? 'Payment Accounting'
                : 'Payment Schedule';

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
                        <h1 className='font-bold text-2xl text-gray-800 leading-tight'>Approval List</h1>
                    </div>

                    <div className='flex items-center gap-4'>
                        <ContractListFilterBar search={search} onSearchChange={setSearch} onDateFilter={handleDateFilter} initialRange={initialRange} />
                    </div>
                </header>

                {/* ============ Approval and Payment Schedule Tabs ============ */}
                <div className='flex items-center gap-2 mt-4 border-b border-gray-200 select-none shrink-0'>
                    {/* Tab 1: Approved CEO */}
                    <button
                        hidden={!canReadTab('ceo')}
                        type='button'
                        onClick={() => setActiveTab('ceo')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'ceo'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaUserTie className={`text-sm ${activeTab === 'ceo' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Approved CEO</span>
                        {/* <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeTab === 'ceo' ? 'bg-blue-100 text-blue-900' : 'bg-gray-100 text-gray-600'
                            }`}>
                            {ceoCount}
                        </span> */}
                    </button>

                    {/* Tab 2: Enrole Device (Placed in front of Payment Accounting) */}
                    <button
                        hidden={!canReadTab('enrole')}
                        type='button'
                        onClick={() => setActiveTab('enrole')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'enrole'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaMobileAlt className={`text-sm ${activeTab === 'enrole' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Enrole Device</span>

                    </button>

                    {/* Tab 3: Payment Accounting */}
                    <button
                        hidden={!canReadTab('accounting')}
                        type='button'
                        onClick={() => setActiveTab('accounting')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'accounting'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaFileInvoiceDollar className={`text-sm ${activeTab === 'accounting' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Payment Accounting</span>

                    </button>

                    <button
                        hidden={!canReadTab('schedule')}
                        type='button'
                        onClick={() => setActiveTab('schedule')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'schedule'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaCalendarAlt className={`text-sm ${activeTab === 'schedule' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Payment Schedule</span>

                    </button>
                </div>

                {/* ============ Table Content Area ============ */}
                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className='mt-3 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm bg-white'
                >
                    {activeTab === 'ceo' && <TableApproveCEO onCountChange={(count) => setCounts((current) => ({ ...current, ceo: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />}
                    {activeTab === 'enrole' && <TableEnroleDevice onCountChange={(count) => setCounts((current) => ({ ...current, enrole: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />}
                    {activeTab === 'accounting' && <TableApproveAccounting onCountChange={(count) => setCounts((current) => ({ ...current, accounting: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />}
                    {activeTab === 'schedule' && <TablePaymentSchedule onCountChange={(count) => setCounts((current) => ({ ...current, schedule: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />}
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

export default Approval_list;
