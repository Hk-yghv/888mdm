import { useState } from 'react';
import { createPortal } from 'react-dom';
import useContractList from '../../hooks/useContractList';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import { applyContractAction } from '../../../../services/contracts';
import NameSelect from '../../../settings/Name/components/NameSelect';

export default function TableUnenroleDevice({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error, refresh } = useContractList('redeemed_unenroled', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const [selectedContract, setSelectedContract] = useState(null);
    const [redeemedBy, setRedeemedBy] = useState('');
    const [unenroledBy, setUnenroledBy] = useState('');
    const [confirmedUnenroledBy, setConfirmedUnenroledBy] = useState('');
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState('');

    const openConfirmation = (contract, action) => {
        if (action !== 'confirmRedeemUnenrole') return;
        setSelectedContract(contract);
        setRedeemedBy(contract.redemption?.redeemedBy || '');
        setUnenroledBy(contract.redemption?.unenroledBy || '');
        setConfirmedUnenroledBy(contract.redemption?.confirmedUnenroledBy || '');
        setActionError('');
    };

    const confirmUnenrole = async (event) => {
        event.preventDefault();
        if (!selectedContract || saving) return;
        if (!redeemedBy.trim() || !unenroledBy.trim() || !confirmedUnenroledBy.trim()) {
            setActionError('Please select Redeem By, Unenrole By, and Confirm Unenrole By');
            return;
        }
        setSaving(true);
        setActionError('');
        try {
            await applyContractAction(selectedContract._id, {
                action: 'finalizeRedeemUnenrole',
                redeemedBy: redeemedBy.trim(),
                unenroledBy: unenroledBy.trim(),
                confirmedUnenroledBy: confirmedUnenroledBy.trim(),
            });
            setSelectedContract(null);
            await refresh();
        } catch (requestError) {
            setActionError(requestError.message || 'Could not confirm device unenrolment');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <table className='min-w-full text-left text-xs whitespace-nowrap'>
                <thead className='bg-slate-50 text-slate-700 uppercase tracking-wider border-b border-slate-200 sticky top-0 z-10'>
                    <tr className='select-none'>
                        <th className='py-2 px-2 text-center'>No</th>
                        <th className='py-2 px-2 text-center'>Status</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2'>Customer Name</th>
                        <th className='py-2 px-2'>Create By</th>
                        <th className='py-2 px-2'>Redeem By</th>
                        <th className='py-2 px-2'>Unenrole By</th>
                        <th className='py-2 px-2'>Confirm Unenrole By</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2'>Serial Number</th>
                        <th className='py-2 px-2 text-center'>IMEI</th>
                        <th className='py-2 px-2'>Color</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2 text-center'>Create Date</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={16} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={16} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={16} className='p-6 text-center text-gray-500'>No unenroled devices found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const redemptionStatus = item.redemption?.type === 'Renew'
                            ? 'Renew'
                            : item.status === 'pending_unenrole' ? 'Pending' : 'Redeem';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={redemptionStatus} /></td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className='py-2 px-2'>{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                <td className='py-2 px-2'>{item.createBy || '—'}</td>
                                <td className='py-2 px-2'>{item.redemption?.redeemedBy || '—'}</td>
                                <td className='py-2 px-2'>{item.redemption?.unenroledBy || '—'}</td>
                                <td className='py-2 px-2'>{item.redemption?.confirmedUnenroledBy || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || (item.status === 'pending_unenrole' ? 'Pending Unenrole' : 'Unenrole')} /></td>
                                <td className='py-2 px-2 text-center'>{item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</td>
                                <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='redeemed_unenroled' onAction={openConfirmation} /></td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {selectedContract && (
                createPortal(<div className='fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4'>
                    <section
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='confirm-redeem-unenrole-title'
                        className='w-full max-w-lg rounded-lg bg-white p-5 shadow-xl'
                    >
                        <h2 id='confirm-redeem-unenrole-title' className='text-lg font-bold text-gray-800'>Confirm Unenrole</h2>
                        <p className='mt-1 text-sm text-gray-600'>
                            {selectedContract.data?.nameEn || selectedContract.data?.nameKh || 'Customer'} · Contract {formatContractNumber(selectedContract.contractNumber)}
                        </p>
                        <p className='mt-2 text-sm text-gray-600'>
                            Confirming unenrolment updates all Redeem contracts with the same IMEI. Active contracts are not affected.
                        </p>
                        <form onSubmit={confirmUnenrole} className='mt-4 space-y-3'>
                            {!selectedContract.redemption?.redeemedBy && (
                                <label className='block text-sm font-medium text-gray-700'>
                                    Redeem By
                                    <NameSelect
                                        value={redeemedBy}
                                        onChange={setRedeemedBy}
                                        disabled={saving}
                                        placeholder='Select redeem by'
                                        className='mt-1'
                                    />
                                </label>
                            )}
                            {!selectedContract.redemption?.unenroledBy && (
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
                            )}
                            <label className='block text-sm font-medium text-gray-700'>
                                Confirm Unenrole By
                                <NameSelect
                                    value={confirmedUnenroledBy}
                                    onChange={setConfirmedUnenroledBy}
                                    disabled={saving}
                                    placeholder='Select confirm unenrole by'
                                    className='mt-1'
                                />
                            </label>
                            {actionError && <p role='alert' className='text-sm text-red-600'>{actionError}</p>}
                            <div className='flex justify-end gap-2 pt-2'>
                                <button
                                    type='button'
                                    onClick={() => { setSelectedContract(null); setActionError(''); }}
                                    disabled={saving}
                                    className='rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50'
                                >
                                    Cancel
                                </button>
                                <button
                                    type='submit'
                                    disabled={saving}
                                    className='rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50'
                                >
                                    {saving ? 'Confirming…' : 'Confirm Unenrole'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>, document.body)
            )}
        </>
    );
}
