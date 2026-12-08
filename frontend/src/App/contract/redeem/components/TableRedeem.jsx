import { useState } from 'react';
import { createPortal } from 'react-dom';
import useContractList from '../../hooks/useContractList';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import { applyContractAction } from '../../../../services/contracts';
import NameSelect from '../../../settings/Name/components/NameSelect';
import CustomerIdLink from '../../../customer/CustomerIdLink';

const TableRedeem = ({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) => {
    const { contracts, totalCount, loading, error, refresh } = useContractList('redeemed', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const [selectedAction, setSelectedAction] = useState(null);
    const [unenroledBy, setUnenroledBy] = useState('');
    const [saving, setSaving] = useState(false);
    const [redeemError, setRedeemError] = useState('');

    const handleRedeemAction = (contract, action) => {
        setSelectedAction({ contract, action });
        setUnenroledBy('');
        setRedeemError('');
    };

    const submitRedeemAction = async (event) => {
        event.preventDefault();
        if (!selectedAction || saving) return;
        const { contract, action } = selectedAction;
        if (action === 'confirmRedeem' && !unenroledBy.trim()) {
            setRedeemError('Please select Unenrole By');
            return;
        }
        setSaving(true);
        setRedeemError('');
        try {
            await applyContractAction(contract._id, {
                action: action === 'confirmRedeem' ? 'finalizeRedeem' : 'rejectRedeem',
                ...(action === 'confirmRedeem' ? {
                    unenroledBy: unenroledBy.trim(),
                } : {}),
            });
            setSelectedAction(null);
            await refresh();
        } catch (requestError) {
            setRedeemError(requestError.message || `Could not ${action === 'confirmRedeem' ? 'confirm' : 'reject'} redeem`);
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            {redeemError && <p role='alert' className='p-3 text-sm text-red-600'>{redeemError}</p>}
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Status</th>
                        <th className='py-2 px-2 text-center'>Brand</th>
                        <th className='py-2 px-2 text-center'>Sub Brand</th>
                        <th className='py-2 px-2 text-center'>Registrations</th>
                        <th className='py-2 px-2'>Redeem By</th>
                        <th className='py-2 px-2 text-center'>Redeem Date</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2 text-center'>ID.Customer</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Id Number</th>
                        <th className='py-2 px-2 text-center'>Monthy / Amount</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2'>Serial Number</th>
                        <th className='py-2 px-2 text-center'>IMEI</th>
                        <th className='py-2 px-2'>Color</th>
                        <th className='py-2 px-2 text-center'>Lost Mode</th>
                        <th className='py-2 px-2 text-center'>UID/Link Facebook</th>
                        <th className='py-2 px-2 text-center'>UID/Telegram</th>
                        <th className='py-2 px-2'>Comment Status</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={23} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={23} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={23} className='p-6 text-center text-gray-500'>No redeem records found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const nameEn = data.nameEn || '—';
                        const nameKh = data.nameKh || '—';
                        const amount = data.pawnPrice ? `${data.term || ''} / ${data.pawnPrice}`.trim() : '—';
                        const redemptionStatus = item.redemption?.type === 'Renew'
                            ? 'Renew'
                            : item.status === 'pending_redeem' ? 'Pending' : 'Redeem';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={redemptionStatus} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2'>{item.redemption?.redeemedBy || item.redeemedBy || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.redemption?.redeemedAt || item.redemption?.requestedAt || item.redeemedAt ? new Date(item.redemption?.redeemedAt || item.redemption?.requestedAt || item.redeemedAt).toLocaleString() : '—'}</td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className='py-2 px-2 text-center'><CustomerIdLink customerId={data.customerId} /></td>
                                <td className='py-2 px-2'>{nameEn} - {nameKh}</td>
                                <td className='py-2 px-2 text-center'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{amount}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || '—'} /></td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.lostMode || 'UnlostMode'}</td>
                                <td className='py-2 px-2'>{data.facebook || '—'}</td>
                                <td className='py-2 px-2'>{data.telegram || '—'}</td>
                                <td className='py-2 px-2'>{item.comments?.[item.comments.length - 1]?.text || data.commentStatus || '—'}</td>
                                <td className='py-2 px-2 text-right'>
                                    <ContractActionsMenu contract={item} stage='redeemed' onAction={handleRedeemAction} />
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {selectedAction && (
                createPortal(<div className='fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4'>
                    <form
                        onSubmit={submitRedeemAction}
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='redeem-action-confirm-title'
                        className='w-full max-w-md rounded-lg bg-white p-5 shadow-xl'
                    >
                        <h2 id='redeem-action-confirm-title' className='text-lg font-bold text-gray-800'>
                            {selectedAction.action === 'confirmRedeem' ? 'Confirm Redeem' : 'Reject Redeem'}
                        </h2>
                        <p className='mt-2 text-sm text-gray-600'>
                            {selectedAction.action === 'confirmRedeem'
                                ? 'Confirm this redeem request? The contract will move to Unenrole Device and remain pending until final confirmation.'
                                : 'Reject this redeem request and return the contract to Activate?'}
                        </p>
                        {selectedAction.action === 'confirmRedeem' && (
                            <div className='mt-4 space-y-3'>
                                <label className='block text-sm font-medium text-gray-700'>
                                    Unenrole By
                                    <NameSelect
                                        value={unenroledBy}
                                        onChange={setUnenroledBy}
                                        disabled={saving}
                                        placeholder='Select unenrole by'
                                        className='mt-1'
                                    />
                                </label>
                            </div>
                        )}
                        {redeemError && <p role='alert' className='mt-3 text-sm text-red-600'>{redeemError}</p>}
                        <div className='mt-5 flex justify-end gap-2'>
                            <button
                                type='button'
                                onClick={() => { setSelectedAction(null); setRedeemError(''); }}
                                disabled={saving}
                                className='rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50'
                            >
                                Cancel
                            </button>
                            <button
                                type='submit'
                                disabled={saving}
                                className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                                    selectedAction.action === 'confirmRedeem' ? 'bg-blue-700 hover:bg-blue-800' : 'bg-red-600 hover:bg-red-700'
                                }`}
                            >
                                {saving ? 'Saving…' : selectedAction.action === 'confirmRedeem' ? 'Confirm Redeem' : 'Reject Redeem'}
                            </button>
                        </div>
                    </form>
                </div>, document.body)
            )}
        </>
    );
};

export default TableRedeem;
