import { FaPrint } from 'react-icons/fa';
import { Link } from 'react-router-dom';
import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import CustomerIdLink from '../../../customer/CustomerIdLink';

const formatDateTime = (dateVal, timeVal) => {
    if (!dateVal) return '—';
    if (typeof dateVal === 'string') {
        const trimmed = dateVal.trim();
        if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
            return timeVal ? `${trimmed} ${timeVal}` : trimmed;
        }
        if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
            const [y, m, d] = trimmed.split('-');
            const formatted = `${d}-${m}-${y}`;
            return timeVal ? `${formatted} ${timeVal}` : formatted;
        }
        const parsed = new Date(trimmed);
        if (!isNaN(parsed.getTime())) {
            const dd = String(parsed.getDate()).padStart(2, '0');
            const mm = String(parsed.getMonth() + 1).padStart(2, '0');
            const yyyy = parsed.getFullYear();
            const formatted = `${dd}-${mm}-${yyyy}`;
            return timeVal ? `${formatted} ${timeVal}` : parsed.toLocaleString();
        }
        return timeVal ? `${trimmed} ${timeVal}` : trimmed;
    }
    if (dateVal instanceof Date && !isNaN(dateVal.getTime())) {
        const dd = String(dateVal.getDate()).padStart(2, '0');
        const mm = String(dateVal.getMonth() + 1).padStart(2, '0');
        const yyyy = dateVal.getFullYear();
        const formatted = `${dd}-${mm}-${yyyy}`;
        return timeVal ? `${formatted} ${timeVal}` : dateVal.toLocaleString();
    }
    return '—';
};

const TableApproveCEO = ({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) => {
    const { contracts, totalCount, loading, error, refresh } = useContractList('ceo', onCountChange, false, query, 5000);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const actions = useContractActions(refresh);

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Brand</th>
                        <th className='py-2 px-2 text-center'>Sub Brand</th>
                        <th className='py-2 px-2 text-center'>CEO Status</th>
                        <th className='py-2 px-2 text-center'>Approve/Rejected Date</th>
                        <th className='py-2 px-2 text-center'>Approved By</th>
                        <th className='py-2 px-2 text-center'>Registrations By</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2 text-center'>ID.Customer</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Id Number</th>
                        <th className='py-2 px-2 text-center'>Monthly / Amount</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2 text-center'>Signed By</th>
                        <th className='py-2 px-2 text-center'>Registration</th>
                        <th className='py-2 px-2 text-center'>Create At</th>
                        <th className='py-2 px-2'>Comment</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={21} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={21} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={21} className='p-6 text-center text-gray-500'>No CEO approval records found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const nameEn = data.nameEn || '—';
                        const nameKh = data.nameKh || '—';
                        const amount = data.pawnPrice ? `${data.term || ''} / ${data.pawnPrice}`.trim() : '—';
                        const comment = item.comments?.[item.comments.length - 1]?.text || data.commentStatus || '—';
                        const registration = item.registrationDate;
                        const registrationDisplay = registration && typeof registration === 'object' && !(registration instanceof Date)
                            ? formatDateTime(registration.date, registration.time)
                            : formatDateTime(registration);
                        const createAt = item.createdAt ? new Date(item.createdAt).toLocaleString() : '—';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.ceoStatus || 'Pending Approve'} /></td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(item.approval?.date, item.approval?.time)}</td>
                                <td className='py-2 px-2 text-center'>{item.approval?.officerName || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2'>{item.createBy || '—'}</td>
                                <td className='py-2 px-2 text-center'><CustomerIdLink customerId={data.customerId} /></td>
                                <td className='py-2 px-2'>{nameEn} - {nameKh}</td>
                                <td className='py-2 px-2 text-center'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{amount}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || 'Unenrole'} /></td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.executedBy || '—'}</td>
                                <td className='py-2 px-2 text-center'>{registrationDisplay}</td>
                                <td className='py-2 px-2 text-center'>{createAt}</td>
                                <td className='py-2 px-2 max-w-48 truncate' title={comment}>{comment}</td>
                                <td className='py-2 px-2 text-right'>
                                    <div className='inline-flex items-center justify-end gap-1.5'>
                                        {item.ceoStatus === 'Approved' && (
                                            <Link
                                                to={`/customer-contract/${encodeURIComponent(item._id)}/view?source=contract`}
                                                state={{ contract: item, returnPath: '/contract/approve/approval_list' }}
                                                title='Print Contract'
                                                aria-label={`Print Contract ${data.nameEn || data.nameKh || item._id}`}
                                                className='inline-flex items-center justify-center rounded-md border border-blue-200 bg-blue-50 p-1.5 text-blue-700 transition hover:bg-blue-100 hover:text-blue-900'
                                            >
                                                <FaPrint className='h-3.5 w-3.5' aria-hidden='true' />
                                            </Link>
                                        )}
                                        <ContractActionsMenu contract={item} stage='ceo' onAction={actions.openAction} />
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {actions.overlays}
        </>
    );
};

export default TableApproveCEO;
