import React, { useState, useEffect } from 'react';
import { FaMobileAlt, FaHandHoldingUsd } from 'react-icons/fa';

import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import TableRedeem from '../components/TableRedeem';
import TableUnenroleDevice from '../components/TableUnenroleDevice';
import PaginationFooter from '../../../components/PaginationFooter';
import ContractListFilterBar from '../../components/ContractListFilterBar';
import useContractListFilters from '../../hooks/useContractListFilters';

const Redeem = () => {
    const { activeTab, setActiveTab, visibleTabs, canReadTab } = useSubpageTabs(
        '/contract/redeem/redeem_list',
        ['redeem', 'unenrole'],
        'redeem',
    );
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(10);
    const [redemptionStatus, setRedemptionStatus] = useState('Pending');
    const [deviceStatus, setDeviceStatus] = useState('Enroled');
    const { query, search, setSearch, handleDateFilter, initialRange } = useContractListFilters(
        currentPage,
        itemsPerPage,
        setCurrentPage,
        { defaultCurrentMonth: true },
    );
    const redeemQuery = { ...query, redemptionStatus, deviceStatus };

    useEffect(() => {
        setCurrentPage(1);
    }, [activeTab]);

    const [counts, setCounts] = useState({ redeem: 0, unenrole: 0 });
    const redeemCount = counts.redeem;
    const unenroleCount = counts.unenrole;
    const currentTotal = activeTab === 'redeem' ? redeemCount : unenroleCount;
    const currentTabLabel = activeTab === 'redeem' ? 'Redeem' : 'Unenrole Device';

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
                        <ContractListFilterBar
                            search={search}
                            onSearchChange={setSearch}
                            onDateFilter={handleDateFilter}
                            initialRange={initialRange}
                            showRedeemFilters={activeTab === 'redeem'}
                            redemptionStatus={redemptionStatus}
                            onRedemptionStatusChange={(value) => {
                                setRedemptionStatus(value);
                                setCurrentPage(1);
                            }}
                            deviceStatus={deviceStatus}
                            onDeviceStatusChange={(value) => {
                                setDeviceStatus(value);
                                setCurrentPage(1);
                            }}
                        />
                    </div>
                </header>

                {/* ============ Sub Tabs: Redeem & Unenrole Device ============ */}
                <div className='flex items-center gap-2 mt-4 border-b border-gray-200 select-none shrink-0'>
                    {/* Tab 1: Redeem */}
                    <button
                        hidden={!canReadTab('redeem')}
                        type='button'
                        onClick={() => setActiveTab('redeem')}
                        className={`flex items-center gap-2 px-5 py-2.5 font-semibold text-xs tracking-wide transition border-b-2 cursor-pointer ${activeTab === 'redeem'
                            ? 'border-blue-950 text-blue-950 font-bold bg-white rounded-t-[5px]'
                            : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                            }`}
                    >
                        <FaHandHoldingUsd className={`text-base ${activeTab === 'redeem' ? 'text-blue-950' : 'text-gray-400'}`} />
                        <span className='text-[11pt]'>Redeem</span>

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
                </div>

                {/* ============ Table Content Area ============ */}
                <HorizontalTabPanel
                    activeKey={activeTab}
                    tabOrder={visibleTabs}
                    className='mt-3 border border-gray-200 rounded-[5px] overflow-auto flex-1 min-h-0 shadow-sm bg-white'
                >
                    {activeTab === 'redeem' ? (
                        <TableRedeem onCountChange={(count) => setCounts((current) => ({ ...current, redeem: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={redeemQuery} />
                    ) : (
                        <TableUnenroleDevice onCountChange={(count) => setCounts((current) => ({ ...current, unenrole: count }))} currentPage={currentPage} itemsPerPage={itemsPerPage} query={query} />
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
