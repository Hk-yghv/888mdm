import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatDateTime from '../../utils/formatDateTime';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import ReceiptLink from '../../../installment/Recipt/components/ReceiptLink';
import CustomerIdLink from '../../../customer/CustomerIdLink';

const TableApproveAccounting = ({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) => {
    const { contracts, totalCount, loading, error, refresh } = useContractList('accounting', onCountChange, false, query, 5000);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const actions = useContractActions(refresh);

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Payment Status</th>
                        <th className='py-2 px-2 text-center'>Brand</th>
                        <th className='py-2 px-2 text-center'>Sub Brand</th>
                        <th className='py-2 px-2 text-center'>Registrations</th>
                        <th className='py-2 px-2 text-center'>Payment Date</th>
                        <th className='py-2 px-2 text-center'>DV.Recipt</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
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
                        <th className='py-2 px-2 text-center'>Payment Method 1</th>
                        <th className='py-2 px-2 text-center'>Payment Method 2</th>
                        <th className='py-2 px-2 text-center'>Referent</th>
                        <th className='py-2 px-2'>From Account</th>
                        <th className='py-2 px-2'>To Account</th>
                        <th className='py-2 px-2'>Remark</th>
                        <th className='py-2 px-2 text-center'>Approve Date</th>
                        <th className='py-2 px-2'>Comment</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={28} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={28} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={28} className='p-6 text-center text-gray-500'>No accounting records found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const nameEn = data.nameEn || '—';
                        const nameKh = data.nameKh || '—';
                        const amount = data.pawnPrice ? `${data.term || ''} / ${data.pawnPrice}`.trim() : '—';
                        const comment = item.comments?.[item.comments.length - 1]?.text || data.commentStatus || '—';
                        const paymentStatus = item.accountingStatus === 'Pending Disburse'
                            ? 'Pending Payment'
                            : item.accountingStatus === 'Disbursed'
                                ? 'Paid'
                                : item.accountingStatus || 'Pending Payment';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={paymentStatus} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(item.disbursement?.date, item.disbursement?.time)}</td>
                                <td className='py-2 px-2 text-center'><ReceiptLink type='dv' contractId={item._id} receipt={item.disbursement?.dvReceipt} /></td>
                                <td className='py-2 px-2'>{item.createBy || '—'}</td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className='py-2 px-2 text-center'><CustomerIdLink customerId={data.customerId} /></td>
                                <td className='py-2 px-2'>{nameEn} - {nameKh}</td>
                                <td className='py-2 px-2 text-center'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{amount}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || 'Enroled'} /></td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.paymentMethod1 || data.paymentMethod || '—'}</td>
                                <td className='py-2 px-2 text-center'>
                                    <span className='font-semibold text-emerald-800'>{item.paymentMethod2 || item.disbursement?.paymentMethod2 || '—'}</span>
                                </td>
                                <td className='py-2 px-2 text-center'>{item.disbursement?.referent || '—'}</td>
                                <td className='py-2 px-2'>{item.disbursement?.fromAccount || '—'}</td>
                                <td className='py-2 px-2'>{item.disbursement?.toAccount || '—'}</td>
                                <td className='py-2 px-2 max-w-48 truncate' title={item.disbursement?.remark || ''}>{item.disbursement?.remark || '—'}</td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(item.approval?.date, item.approval?.time)}</td>
                                <td className='py-2 px-2 max-w-48 truncate' title={comment}>{comment}</td>
                                <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='accounting' onAction={actions.openAction} /></td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {actions.overlays}
        </>
    );
};

export default TableApproveAccounting;
