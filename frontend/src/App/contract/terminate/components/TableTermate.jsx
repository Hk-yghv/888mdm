import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import formatDateTime from '../../utils/formatDateTime';

export default function TableTermate({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error, refresh } = useContractList('pending_terminate', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const actions = useContractActions(refresh);

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Status</th>
                        <th className='py-2 px-2 text-center'>Brand</th>
                        <th className='py-2 px-2 text-center'>Sub Brand</th>
                        <th className='py-2 px-2 text-center'>Registrations</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Id Number</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2'>Serial Number</th>
                        <th className='py-2 px-2 text-center'>IMEI</th>
                        <th className='py-2 px-2'>Color</th>
                        <th className='py-2 px-2'>Terminate By</th>
                        <th className='py-2 px-2 text-center'>Terminate Date</th>
                        <th className='py-2 px-2'>Description</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={18} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={18} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={18} className='p-6 text-center text-gray-500'>No pending termination requests found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const termination = item.termination || {};
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2'><StatusBadge value={termination.status || 'Pending Terminate'} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2'>{item.createBy || '—'}</td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className='py-2 px-2'>{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                <td className='py-2 px-2'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2'>{termination.officerName || '—'}</td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(termination.date)}</td>
                                <td className='py-2 px-2'>{termination.comment || '—'}</td>
                                <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='pending_terminate' onAction={actions.openAction} /></td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {actions.overlays}
        </>
    );
}
