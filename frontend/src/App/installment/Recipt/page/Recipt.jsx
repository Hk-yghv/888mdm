import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SubpageAccessDenied, useSubpageTabs } from '../../../../utils/pageTabPermissions';
import HorizontalTabPanel from '../../../components/HorizontalTabPanel';
import useContractList from '../../../contract/hooks/useContractList';
import DVRecipt from '../components/DVRecipt';
import ORRecipt from '../components/ORRecipt';

const Recipt = () => {
    const route = '/installment/recipt/recipt_list';
    const [searchParams, setSearchParams] = useSearchParams();
    const { visibleTabs } = useSubpageTabs(route, ['or', 'dv'], 'or');
    const { contracts, loading, error } = useContractList('all');

    const disbursements = useMemo(() => contracts
        .filter((contract) => contract.disbursement?.dvReceipt)
        .map((contract) => ({
            contract,
            disbursement: contract.disbursement,
        }))
        .sort((left, right) => (
            new Date(right.disbursement.recordedAt || right.disbursement.date || 0).getTime()
            - new Date(left.disbursement.recordedAt || left.disbursement.date || 0).getTime()
        )), [contracts]);

    const receivedPayments = useMemo(() => contracts.flatMap((contract) => {
        const rows = contract.paymentSchedule?.rows;
        const installmentPayments = (Array.isArray(rows) ? rows : []).flatMap((row, index) => (row.payments || [])
            .filter((payment) => payment.orReceipt)
            .map((payment) => ({
                contract,
                row,
                payment,
                installment: row.month || index + 1,
            })));
        const otherPayments = (Array.isArray(contract.redemption?.otherPayments) ? contract.redemption.otherPayments : [])
            .filter((payment) => payment.orReceipt)
            .map((payment) => ({
                contract,
                row: {},
                payment,
                installment: 'Other',
            }));
        return [...installmentPayments, ...otherPayments];
    }).sort((left, right) => (
        new Date(right.payment.recordedAt || right.payment.date || 0).getTime()
        - new Date(left.payment.recordedAt || left.payment.date || 0).getTime()
    )), [contracts]);

    const selectedContractId = searchParams.get('contractId');
    const selectedReceipt = searchParams.get('receipt');
    const requestedTab = searchParams.get('type');
    const defaultTab = receivedPayments.length ? 'or' : disbursements.length ? 'dv' : 'or';
    const preferredTab = requestedTab === 'or' || requestedTab === 'dv' ? requestedTab : defaultTab;
    const activeTab = visibleTabs.includes(preferredTab) ? preferredTab : visibleTabs[0] || '';
    const tabs = [
        { id: 'or', label: 'OR.Receipt', count: receivedPayments.length },
        { id: 'dv', label: 'DV.Receipt', count: disbursements.length },
    ];

    const selectTab = (tab) => {
        const nextParams = new URLSearchParams(searchParams);
        nextParams.set('type', tab);
        nextParams.delete('contractId');
        nextParams.delete('receipt');
        setSearchParams(nextParams);
    };

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="flex-1 min-w-0 h-[calc(100vh-52px)] overflow-hidden bg-gray-50 p-6">
            <div className="flex h-full min-h-0 flex-col">
                <header className="shrink-0">
                    <h1 className="text-2xl font-bold leading-tight text-gray-800">Receipt</h1>
                </header>

                <nav aria-label="Receipt pages" className="mt-5 flex shrink-0 gap-2 border-b border-gray-200">
                    {tabs.filter((tab) => visibleTabs.includes(tab.id)).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => selectTab(tab.id)}
                            aria-current={activeTab === tab.id ? 'page' : undefined}
                            className={`-mb-px border-b-2 px-4 py-3 text-sm font-semibold transition ${
                                activeTab === tab.id
                                    ? 'border-purple-700 text-purple-800'
                                    : 'border-transparent text-gray-500 hover:border-purple-300 hover:text-purple-700'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </nav>

                <section className="mt-4 min-h-0 flex-1 overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                    <HorizontalTabPanel activeKey={activeTab} tabOrder={visibleTabs} className="min-h-full">
                        {loading ? (
                            <p className="p-6 text-center text-sm text-gray-500">Loading receipts...</p>
                        ) : error ? (
                            <p role="alert" className="p-6 text-center text-sm text-red-600">{error}</p>
                        ) : !selectedContractId || !selectedReceipt ? (
                            <div className="flex min-h-full items-center justify-center p-6">
                                <div
                                    role="status"
                                    className="w-full max-w-2xl rounded-lg border border-purple-100 bg-purple-50 p-6 text-sm text-slate-700"
                                >
                                    <h2 className="text-lg font-semibold text-purple-900">របៀបបង្ហាញបង្កាន់ដៃបញ្ចេញប្រាក់ ឬទទួលប្រាក់</h2>
                                    <p className="mt-2">
                                        សូមចុចលើលេខបង្កាន់ដៃ OR.Receipt ឬ DV.Receipt ដើម្បីបើកបង្កាន់ដៃបញ្ចេញប្រាក់ ឬទទួលប្រាក់នៅទីនេះ។
                                    </p>
                                </div>
                            </div>
                        ) : activeTab === 'or' ? (
                            <ORRecipt
                                receipts={receivedPayments}
                                selectedContractId={selectedContractId}
                                selectedReceipt={selectedReceipt}
                            />
                        ) : (
                            <DVRecipt
                                receipts={disbursements}
                                selectedContractId={selectedContractId}
                                selectedReceipt={selectedReceipt}
                            />
                        )}
                    </HorizontalTabPanel>
                </section>
            </div>
        </main>
    );
};

export default Recipt;