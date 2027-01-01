import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import useContractList from '../../hooks/useContractList';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import formatDateTime from '../../utils/formatDateTime';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import { applyContractAction, getNextOrReceiptNumber } from '../../../../services/contracts';
import NameSelect from '../../../settings/Name/components/NameSelect';
import { hasPaidScheduleMoreCharges } from '../../../installment/installment/repaymentScheduleUtils';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { getCambodiaDate } from '../redeemDateUtils';

export default function TableUnenroleDevice({
    onCountChange,
    currentPage = 1,
    itemsPerPage = 10,
    query,
    pendingOnly = false,
    unenroledOnly = false,
}) {
    const stage = pendingOnly
        ? 'pending_unenrole'
        : unenroledOnly ? 'redeemed_unenroled_only' : 'redeemed_unenroled';
    const { contracts, totalCount, loading, error, refresh } = useContractList(stage, onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const [selectedContract, setSelectedContract] = useState(null);
    const [redeemedBy, setRedeemedBy] = useState('');
    const [unenroledBy, setUnenroledBy] = useState('');
    const [confirmedUnenroledBy, setConfirmedUnenroledBy] = useState('');
    const [moreAmount, setMoreAmount] = useState('');
    const [moreReason, setMoreReason] = useState('');
    const [moreDate, setMoreDate] = useState('');
    const [moreReceipt, setMoreReceipt] = useState('');
    const [showMoreForm, setShowMoreForm] = useState(false);
    const [receiptLoading, setReceiptLoading] = useState(false);
    const [receiptError, setReceiptError] = useState('');
    const [saving, setSaving] = useState(false);
    const [actionError, setActionError] = useState('');
    const [actionMode, setActionMode] = useState('');
    const canManageUnenrole = usePageActionPermissions('/contract/redeem/redeem_list', 'unenrole')('confirm_unenrole');

    const openConfirmation = (contract, action) => {
        if (!['requestRedeemUnenrole', 'confirmRedeemUnenrole', 'rejectRedeemUnenrole'].includes(action)) return;
        setActionMode(action === 'requestRedeemUnenrole'
            ? 'request'
            : action === 'rejectRedeemUnenrole' ? 'reject' : 'confirm');
        setSelectedContract(contract);
        setRedeemedBy(contract.redemption?.redeemedBy || '');
        setUnenroledBy(action === 'requestRedeemUnenrole' ? '' : contract.redemption?.unenroledBy || '');
        setConfirmedUnenroledBy(contract.redemption?.confirmedUnenroledBy || '');
        setMoreAmount('');
        setMoreReason('');
        setMoreDate(getCambodiaDate());
        setMoreReceipt('');
        setShowMoreForm(!hasPaidScheduleMoreCharges(contract.paymentSchedule));
        setActionError('');
    };

    const hasMoreAmount = Number(moreAmount) > 0;
    const hasPaidScheduleMore = hasPaidScheduleMoreCharges(selectedContract?.paymentSchedule);

    useEffect(() => {
        if (!selectedContract || !hasMoreAmount) {
            setMoreReceipt('');
            setReceiptError('');
            setReceiptLoading(false);
            return undefined;
        }
        let isCurrent = true;
        setReceiptLoading(true);
        setReceiptError('');
        getNextOrReceiptNumber(selectedContract._id, moreDate)
            .then((receipt) => {
                if (isCurrent) setMoreReceipt(receipt);
            })
            .catch((requestError) => {
                if (isCurrent) setReceiptError(requestError.message || 'Could not generate OR.Receipt');
            })
            .finally(() => {
                if (isCurrent) setReceiptLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [selectedContract?._id, hasMoreAmount, moreDate]);

    const confirmUnenrole = async (event) => {
        event.preventDefault();
        if (!selectedContract || saving) return;
        if (actionMode === 'request') {
            if (!moreDate || !unenroledBy.trim()) {
                setActionError('Please select Unenrole Date and Unenrole By');
                return;
            }
            setSaving(true);
            setActionError('');
            try {
                await applyContractAction(selectedContract._id, {
                    action: 'requestRedeemUnenrole',
                    unenroledBy: unenroledBy.trim(),
                    unenroleDate: moreDate,
                });
                setSelectedContract(null);
                setActionMode('');
                await refresh();
            } catch (requestError) {
                setActionError(requestError.message || 'Could not request device unenrolment');
            } finally {
                setSaving(false);
            }
            return;
        }
        if (actionMode === 'reject') {
            setSaving(true);
            setActionError('');
            try {
                await applyContractAction(selectedContract._id, { action: 'rejectRedeemUnenrole' });
                setSelectedContract(null);
                setActionMode('');
                await refresh();
            } catch (requestError) {
                setActionError(requestError.message || 'Could not reject device unenrolment');
            } finally {
                setSaving(false);
            }
            return;
        }
        if (!redeemedBy.trim() || !unenroledBy.trim() || !confirmedUnenroledBy.trim()) {
            setActionError('Please select Redeem By, Unenrole By, and Confirm Unenrole By');
            return;
        }
        const extraAmount = Number(moreAmount || 0);
        if (!Number.isFinite(extraAmount) || extraAmount < 0
            || (extraAmount > 0 && (!moreReason.trim() || !moreReceipt))) {
            setActionError('Enter a valid System Fee amount and reason, and wait for its OR.Receipt number');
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
                systemFeeAmount: extraAmount,
                ...(extraAmount > 0 ? {
                    systemFeeReason: moreReason.trim(),
                    systemFeeDate: moreDate,
                    orReceipt: moreReceipt,
                } : {}),
            });
            setSelectedContract(null);
            setActionMode('');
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
                        <th className='py-2 px-2'>Confirm By</th>
                        <th className='py-2 px-2 text-center'>Product</th>
                        <th className='py-2 px-2'>Model</th>
                        <th className='py-2 px-2'>Serial Number</th>
                        <th className='py-2 px-2 text-center'>IMEI</th>
                        <th className='py-2 px-2'>Color</th>
                        <th className='py-2 px-2 text-center'>Device Status</th>
                        <th className='py-2 px-2 text-center'>
                            {pendingOnly ? 'Unenrole Request Date' : unenroledOnly ? 'Unenrole Date' : 'Create Date'}
                        </th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={16} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={16} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={16} className='p-6 text-center text-gray-500'>{pendingOnly ? 'No pending unenrolment records found' : unenroledOnly ? 'No unenroled records found' : 'No unenroled devices found'}</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const actionDate = pendingOnly
                            ? item.redemption?.unenroleRequestedAt || item.createdAt
                            : unenroledOnly
                                ? item.redemption?.unenroledAt || item.createdAt
                                : item.createdAt;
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
                                <td className='py-2 px-2 text-center'>{formatDateTime(actionDate) || '—'}</td>
                                <td className='py-2 px-2 text-right'>
                                    <div className='flex items-center justify-end gap-2'>
                                        {canManageUnenrole && item.status === 'redeemed' && item.deviceStatus === 'Enroled' && (
                                            <button
                                                type='button'
                                                onClick={() => openConfirmation(item, 'requestRedeemUnenrole')}
                                                className='rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800'
                                            >
                                                Unenrole
                                            </button>
                                        )}
                                        {canManageUnenrole && (
                                            item.status === 'pending_unenrole'
                                            || (item.status === 'redeemed' && item.deviceStatus === 'Pending Unenrole')
                                        ) && (
                                            <>
                                                <button
                                                    type='button'
                                                    onClick={() => openConfirmation(item, 'confirmRedeemUnenrole')}
                                                    className='rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800'
                                                >
                                                    Confirm
                                                </button>
                                                <button
                                                    type='button'
                                                    onClick={() => openConfirmation(item, 'rejectRedeemUnenrole')}
                                                    className='rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700'
                                                >
                                                    Reject
                                                </button>
                                            </>
                                        )}
                                        <ContractActionsMenu contract={item} stage='redeemed_unenroled' onAction={openConfirmation} />
                                    </div>
                                </td>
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
                        <h2 id='confirm-redeem-unenrole-title' className='text-lg font-bold text-gray-800'>
                            {actionMode === 'request'
                                ? 'Unenrole Device'
                                : actionMode === 'reject' ? 'Reject Unenrole Request' : 'Confirm Unenrole'}
                        </h2>
                        <p className='mt-1 text-sm text-gray-600'>
                            {selectedContract.data?.nameEn || selectedContract.data?.nameKh || 'Customer'} · Contract {formatContractNumber(selectedContract.contractNumber)}
                        </p>
                        {actionMode === 'request' ? (
                            <p className='mt-2 text-sm text-gray-600'>Enter the date and person performing unenrolment. The device status will change to Pending Unenrole for confirmation.</p>
                        ) : actionMode === 'reject' ? (
                            <p className='mt-2 text-sm text-gray-600'>Reject this request and return the device status to Enroled?</p>
                        ) : (
                            <>
                                <p className='mt-2 text-sm text-gray-600'>
                                    Confirming unenrolment updates all Redeem contracts with the same IMEI. Active contracts are not affected.
                                </p>
                                <p className='mt-2 text-xs text-blue-800'>
                                    System Fees already paid through the Repayment Schedule should not be entered again. Only add a separate amount if another charge is due during unenrolment.
                                </p>
                            </>
                        )}
                        <form onSubmit={confirmUnenrole} className='mt-4 space-y-3'>
                            {actionMode === 'request' ? (
                                <>
                                    <label className='block text-sm font-medium text-gray-700'>
                                        Unenrole Date
                                        <CustomDatePicker
                                            value={moreDate}
                                            onChange={setMoreDate}
                                            valueFormat='iso'
                                            placeholder='DD-MM-YYYY'
                                            ariaLabel='Unenrole Date'
                                            disabled={saving}
                                            className='mt-1'
                                        />
                                    </label>
                                    <label className='block text-sm font-medium text-gray-700'>
                                        Unenrole By
                                        <NameSelect
                                            value={unenroledBy}
                                            onChange={setUnenroledBy}
                                            disabled={saving}
                                            placeholder='Select Unenrole By'
                                            className='mt-1'
                                        />
                                    </label>
                                </>
                            ) : actionMode === 'reject' ? (
                                null
                            ) : (
                                <>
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
                                Confirm By
                                <NameSelect
                                    value={confirmedUnenroledBy}
                                    onChange={setConfirmedUnenroledBy}
                                    disabled={saving}
                                    placeholder='Select Confirm By'
                                    className='mt-1'
                                />
                            </label>
                            <div className='rounded-md border border-blue-100 bg-blue-50/60 p-3'>
                                {hasPaidScheduleMore && !showMoreForm ? (
                                    <div className='text-sm text-gray-700'>
                                        <p>Repayment Schedule System Fee has already been paid, so it will not be added again.</p>
                                        <button
                                            type='button'
                                            onClick={() => setShowMoreForm(true)}
                                            disabled={saving}
                                            className='mt-2 font-semibold text-blue-700 underline hover:text-blue-900 disabled:opacity-50'
                                        >
                                            Add a separate Unenrole System Fee
                                        </button>
                                    </div>
                                ) : (
                                    <>
                                        {hasPaidScheduleMore && (
                                            <button
                                                type='button'
                                                onClick={() => {
                                                    setShowMoreForm(false);
                                                    setMoreAmount('');
                                                    setMoreReason('');
                                                    setMoreReceipt('');
                                                }}
                                                disabled={saving}
                                                className='mb-2 font-semibold text-gray-600 underline hover:text-gray-800 disabled:opacity-50'
                                            >
                                                Cancel separate amount
                                            </button>
                                        )}
                                        <label className='block text-sm font-medium text-gray-700'>
                                            {hasPaidScheduleMore ? 'Separate Unenrole System Fee (optional)' : 'System Fee Amount (optional)'}
                                            <input
                                                type='number'
                                                min='0'
                                                step='0.01'
                                                value={moreAmount}
                                                onChange={(event) => setMoreAmount(event.target.value)}
                                                disabled={saving}
                                                className='mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm'
                                            />
                                        </label>
                                        {hasMoreAmount && (
                                            <>
                                                <label className='mt-3 block text-sm font-medium text-gray-700'>
                                                    System Fee Reason
                                                    <textarea
                                                        value={moreReason}
                                                        onChange={(event) => setMoreReason(event.target.value)}
                                                        disabled={saving}
                                                        rows={2}
                                                        maxLength={1000}
                                                        className='mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm'
                                                        placeholder='Enter the reason for this amount'
                                                    />
                                                </label>
                                                <p className='mt-2 text-xs text-gray-600'>
                                                    OR.Receipt: {receiptLoading ? 'Generating…' : moreReceipt || '—'}
                                                </p>
                                                {receiptError && <p role='alert' className='mt-1 text-xs text-red-600'>{receiptError}</p>}
                                            </>
                                        )}
                                    </>
                                )}
                            </div>
                                </>
                            )}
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
                                    disabled={saving || receiptLoading || Boolean(receiptError)}
                                    className={`rounded-md px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
                                        actionMode === 'reject'
                                            ? 'bg-red-600 hover:bg-red-700'
                                            : 'bg-blue-700 hover:bg-blue-800'
                                    }`}
                                >
                                    {saving ? 'Saving…' : actionMode === 'request'
                                        ? 'Unenrole'
                                        : actionMode === 'reject' ? 'Reject' : 'Confirm Unenrole'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>, document.body)
            )}
        </>
    );
}
