import React, { useState, useEffect } from 'react';
import { FaMobileAlt, FaHandHoldingUsd } from 'react-icons/fa';

import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import TableRedeem from '../components/TableRedeem';
import TableUnenroleDevice from '../components/TableUnenroleDevice';
import PaginationFooter from '../../../components/PaginationFooter';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Redeem = () => {
    const { canReadTab } = useSubpageTabs(
        '/contract/redeem/redeem_list',
        ['redeem', 'unenrole'],
        'redeem',
    );
    const [requestedTab, setRequestedTab] = useState('pendingRedeem');
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [redemptionType, setRedemptionType] = useState('');
    const { query, search, setSearch, handleDateFilter, initialRange } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
    );
    const visibleTabs = [];
    if (canReadTab('redeem')) visibleTabs.push('pendingRedeem', 'redeem');
    if (canReadTab('unenrole')) visibleTabs.push('pendingUnenrole', 'unenrole');
    const activeTab = visibleTabs.includes(requestedTab) ? requestedTab : visibleTabs[0] || '';

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab]);

    const [counts, setCounts] = useState({
        redeem: 0,
        unenrole: 0,
        pendingRedeem: 0,
        pendingUnenrole: 0,
    });
    const currentTotal = counts[activeTab] || 0;
    const currentTabLabel = {
        pendingRedeem: 'Pending Redeem',
        redeem: 'Redeemed',
        pendingUnenrole: 'Pending Unenrole',
        unenrole: 'Unenrole',
    }[activeTab] || 'Contracts';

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
                        <h1 className='font-bold text-2xl text-gray-800 leading-tight'>Redeem List</h1>
                    </div>

                    <div className='flex items-center gap-4'>
                        {(activeTab === 'pendingRedeem' || activeTab === 'redeem') && (
                            <CustomSelect
                                value={redemptionType}
                                onChange={(value) => {
                                    setRedemptionType(value);
                                    setCurrentPage(1);
                                }}
                                options={[
                                    { value: '', label: 'Both (Redeem / Renew)' },
                                    { value: 'Redeem', label: 'Redeem only' },
                                    { value: 'Renew', label: 'Renew only' },
                                ]}
                                ariaLabel='Filter by Redeem or Renew'
                                className='w-52'
                            />
                        )}
                        <ContractListFilterBar
                            search={search}
                            onSearchChange={setSearch}
                            onDateFilter={handleDateFilter}
                            initialRange={initialRange}
                        />
                    </div>
                </header>

                {/* ============ Status Tabs ============ */}
                <div className='flex items-center gap-2 mt-4 border-b border-gray-200 select-none shrink-0'>
                    <button
                        hidden={!canReadTab('redeem')}
                        type='button'
                        onClick={() => setRequestedTab('pendingRedeem')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'pendingRedeem'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaHandHoldingUsd className={`text-base ${activeTab === 'pendingRedeem' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Pending Redeem</span>
                    </button>

                    <button
                        hidden={!canReadTab('redeem')}
                        type='button'
                        onClick={() => setRequestedTab('redeem')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'redeem'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaHandHoldingUsd className={`text-base ${activeTab === 'redeem' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Redeemed</span>
                    </button>

                    <button
                        hidden={!canReadTab('unenrole')}
                        type='button'
                        onClick={() => setRequestedTab('pendingUnenrole')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'pendingUnenrole'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaMobileAlt className={`text-sm ${activeTab === 'pendingUnenrole' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Pending Unenrole</span>
                    </button>

                    <button
                        hidden={!canReadTab('unenrole')}
                        type='button'
                        onClick={() => setRequestedTab('unenrole')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'unenrole'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaMobileAlt className={`text-sm ${activeTab === 'unenrole' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Unenrole</span>
                    </button>
                </div>

                {/* ============ Table Content Area ============ */}
                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className='mt-3 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm bg-white'
                >
                    {activeTab === 'redeem' || activeTab === 'pendingRedeem' ? (
                        <TableRedeem
                            onCountChange={(count) => setCounts((current) => ({
                                ...current,
                                [activeTab === 'pendingRedeem' ? 'pendingRedeem' : 'redeem']: count,
                            }))}
                            currentPage={currentPage}
                            itemsPerPage={itemsPerPage}
                            query={activeTab === 'pendingRedeem'
                                ? { ...query, redemptionStatus: 'Pending', redemptionType }
                                : { ...query, redemptionType }}
                            redeemedOnly={activeTab === 'redeem'}
                        />
                    ) : (
                        <TableUnenroleDevice
                            onCountChange={(count) => setCounts((current) => ({
                                ...current,
                                [activeTab === 'pendingUnenrole' ? 'pendingUnenrole' : 'unenrole']: count,
                            }))}
                            currentPage={currentPage}
                            itemsPerPage={itemsPerPage}
                            query={query}
                            pendingOnly={activeTab === 'pendingUnenrole'}
                            unenroledOnly={activeTab === 'unenrole'}
                        />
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

export default Redeem;
