import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatDateTime from '../../utils/formatDateTime';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';

export default function TableEnroleDevice({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error, refresh } = useContractList('failed_enrole', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const actions = useContractActions(refresh);

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2'>Failed By</th>
                        <th className='py-2 px-2 text-center'>Failed Date</th>
                        <th className='py-2 px-2'>Reason</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={9} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={9} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={9} className='p-6 text-center text-gray-500'>No failed enrolments found</td></tr>}
                    {!loading && pageContracts.map((item, index) => (
                        <tr key={item._id} className='hover:bg-gray-100'>
                            <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                            <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || 'Failed'} /></td>
                            <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                            <td className='py-2 px-2'>{item.data?.nameEn || '—'} - {item.data?.nameKh || '—'}</td>
                            <td className='py-2 px-2'>{item.createBy || '—'}</td>
                            <td className='py-2 px-2'>{item.enrollment?.officerName || '—'}</td>
                            <td className='py-2 px-2 text-center'>{formatDateTime(item.enrollment?.date, item.enrollment?.time)}</td>
                            <td className='py-2 px-2'>{item.enrollment?.comment || '—'}</td>
                            <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='failed_enrole' onAction={actions.openAction} /></td>
                        </tr>
                    ))}
                </tbody>
            </table>
            {actions.overlays}
        </>
    );
}
