import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import CustomerIdLink from '../../../customer/CustomerIdLink';

const TableEnroleDevice = ({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) => {
    const { contracts, totalCount, loading, error, refresh } = useContractList('enrole', onCountChange, false, query, 5000);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const actions = useContractActions(refresh);

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Enrole Status</th>
                        <th className='py-2 px-2 text-center'>Brand</th>
                        <th className='py-2 px-2 text-center'>Sub Brand</th>
                        <th className='py-2 px-2 text-center'>Enrole By</th>
                        <th className='py-2 px-2 text-center'>ID.Customer</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2 text-center'>Id Number</th>
                        <th className='py-2 px-2 text-center'>Monthly / Amount</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2'>Serial Number</th>
                        <th className='py-2 px-2 text-center'>IMEI</th>
                        <th className='py-2 px-2'>Color</th>
                        <th className='py-2 px-2 text-center'>Version</th>
                        <th className='py-2 px-2 text-center'>Capacity</th>
                        <th className='py-2 px-2 text-center'>Approve Date</th>
                        <th className='py-2 px-2'>Comment</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={20} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={20} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={20} className='p-6 text-center text-gray-500'>No device enrolment records found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const nameEn = data.nameEn || '—';
                        const nameKh = data.nameKh || '—';
                        const amount = data.pawnPrice ? `${data.term || ''} / ${data.pawnPrice}`.trim() : '—';
                        const comment = item.comments?.[item.comments.length - 1]?.text || data.commentStatus || '—';
                        const approveDate = item.approval?.date
                            ? `${item.approval.date}${item.approval.time ? ` ${item.approval.time}` : ''}`
                            : '—';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.status === 'ceo_approved' ? 'Pending Enrole' : item.status === 'failed_enrole' ? 'Failed' : 'Enroled'} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.enroleBy || item.enrollment?.officerName || '—'}</td>
                                <td className='py-2 px-2 text-center'><CustomerIdLink customerId={data.customerId} /></td>
                                <td className='py-2 px-2'>{nameEn} - {nameKh}</td>
                                <td className='py-2 px-2 text-center'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{amount}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || 'Unenrole'} /></td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.version || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.capacity || '—'}</td>
                                <td className='py-2 px-2 text-center'>{approveDate}</td>
                                <td className='py-2 px-2 max-w-48 truncate' title={comment}>{comment}</td>
                                <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='enrole' onAction={actions.openAction} /></td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {actions.overlays}
        </>
    );
};

export default TableEnroleDevice;
