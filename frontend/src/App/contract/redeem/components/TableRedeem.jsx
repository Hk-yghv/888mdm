import { useState } from 'react';
import { createPortal } from 'react-dom';
import useContractList from '../../hooks/useContractList';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import StatusBadge from '../../components/StatusBadge';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import { applyContractAction } from '../../../../services/contracts';
import CustomerIdLink from '../../../customer/CustomerIdLink';
import formatDateTime from '../../utils/formatDateTime';
import NameSelect from '../../../settings/Name/components/NameSelect';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { getCambodiaDate, getPaidPaymentComment, getRedeemDate } from '../redeemDateUtils';
import { getRedeemStatus } from '../redeemStatusUtils';

const TableRedeem = ({
    onCountChange,
    currentPage = 1,
    itemsPerPage = 10,
    query,
    redeemedOnly = false,
}) => {
    const stage = redeemedOnly ? 'redeemed_only' : 'redeemed';
    const { contracts, totalCount, loading, error, refresh } = useContractList(stage, onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const [selectedAction, setSelectedAction] = useState(null);
    const [saving, setSaving] = useState(false);
    const [redeemError, setRedeemError] = useState('');
    const [selectedUnenroleContract, setSelectedUnenroleContract] = useState(null);
    const [unenroleDate, setUnenroleDate] = useState(() => getCambodiaDate());
    const [unenroledBy, setUnenroledBy] = useState('');
    const [unenroleSaving, setUnenroleSaving] = useState(false);
    const [unenroleError, setUnenroleError] = useState('');
    const canRequestUnenrole = usePageActionPermissions(
        '/contract/redeem/redeem_list',
        'unenrole',
    )('confirm_unenrole');

    const handleRedeemAction = (contract, action) => {
        setSelectedAction({ contract, action });
        setRedeemError('');
    };

    const openUnenroleRequest = (contract) => {
        setSelectedUnenroleContract(contract);
        setUnenroleDate(getCambodiaDate());
        setUnenroledBy('');
        setUnenroleError('');
    };

    const submitUnenroleRequest = async (event) => {
        event.preventDefault();
        if (!selectedUnenroleContract || unenroleSaving) return;
        if (!unenroleDate || !unenroledBy.trim()) {
            setUnenroleError('Please select Unenrole Date and Unenrole By');
            return;
        }
        setUnenroleSaving(true);
        setUnenroleError('');
        try {
            await applyContractAction(selectedUnenroleContract._id, {
                action: 'requestRedeemUnenrole',
                unenroleDate,
                unenroledBy: unenroledBy.trim(),
            });
            setSelectedUnenroleContract(null);
            await refresh();
        } catch (requestError) {
            setUnenroleError(requestError.message || 'Could not request device unenrolment');
        } finally {
            setUnenroleSaving(false);
        }
    };

    const submitRedeemAction = async (event) => {
        event.preventDefault();
        if (!selectedAction || saving) return;
        const { contract, action } = selectedAction;
        setSaving(true);
        setRedeemError('');
        try {
            await applyContractAction(contract._id, {
                action: action === 'releaseRedeem'
                    ? 'releaseRedeem'
                    : action === 'reopenRedeemDecision' ? 'reopenRedeemDecision' : 'finalizeRedeem',
            });
            setSelectedAction(null);
            await refresh();
        } catch (requestError) {
            setRedeemError(requestError.message || (
                action === 'reopenRedeemDecision'
                    ? 'Could not reopen the Redeem/Renew decision'
                    : `Could not ${action === 'releaseRedeem' ? 'release' : 'confirm'} ${action === 'confirmRenew' ? 'renew' : 'redeem'}`
            ));
        } finally {
            setSaving(false);
        }
    };

    const isReleaseAction = selectedAction?.action === 'releaseRedeem';
    const isReopenAction = selectedAction?.action === 'reopenRedeemDecision';
    const releaseLabel = selectedAction?.contract?.redemption?.type === 'Renew'
        ? 'Release Renew'
        : 'Release Redeem';
    const actionLabel = selectedAction?.action === 'confirmRenew'
        ? 'Confirm Renew'
        : isReleaseAction ? releaseLabel
            : isReopenAction ? 'Reopen Redeem Decision'
                : 'Confirm Redeem';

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
                        const redeemDate = getRedeemDate(item);
                        const paidPaymentComment = getPaidPaymentComment(item);
                        const redemptionStatus = getRedeemStatus(item);
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={redemptionStatus} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2'>{item.redemption?.redeemedBy || item.redeemedBy || '—'}</td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(redeemDate?.date, redeemDate?.time) || '—'}</td>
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
                                <td className='py-2 px-2'>{paidPaymentComment || '—'}</td>
                                <td className='py-2 px-2 text-right'>
                                    <div className='flex items-center justify-end gap-2'>
                                        {canRequestUnenrole
                                            && item.status === 'redeemed'
                                            && item.deviceStatus === 'Enroled'
                                            && (
                                                <button
                                                    type='button'
                                                    onClick={() => openUnenroleRequest(item)}
                                                    className='rounded-md bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800'
                                                >
                                                    Unenrole
                                                </button>
                                            )}
                                        <ContractActionsMenu contract={item} stage='redeemed' onAction={handleRedeemAction} />
                                    </div>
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
                            {actionLabel}
                        </h2>
                        <p className='mt-2 text-sm text-gray-600'>
                            {isReopenAction
                                ? 'Return this confirmed request to Activate so you can choose Redeem or Renew again. This is only available before the device is unenroled.'
                                : selectedAction.action === 'confirmRenew'
                                ? 'Confirm this renew request? It will move to Unenrole Device as Renew and remain enrolled until you confirm unenrolment.'
                                : selectedAction.action === 'confirmRedeem'
                                    ? 'Confirm this redeem request? It will move to Unenrole Device as Redeem and remain enrolled until you confirm unenrolment.'
                                    : `Release this ${selectedAction.contract?.redemption?.type === 'Renew' ? 'renew' : 'redeem'} request and return the contract to Activate? You can decide later whether to Renew or Redeem.`}
                        </p>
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
                                    isReleaseAction || isReopenAction ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-700 hover:bg-blue-800'
                                }`}
                            >
                                {saving ? 'Saving…' : actionLabel}
                            </button>
                        </div>
                    </form>
                </div>, document.body)
            )}
            {selectedUnenroleContract && (
                createPortal(<div className='fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4'>
                    <form
                        onSubmit={submitUnenroleRequest}
                        role='dialog'
                        aria-modal='true'
                        aria-labelledby='redeem-unenrole-request-title'
                        className='w-full max-w-md rounded-lg bg-white p-5 shadow-xl'
                    >
                        <h2 id='redeem-unenrole-request-title' className='text-lg font-bold text-gray-800'>
                            Request Device Unenrolment
                        </h2>
                        <p className='mt-2 text-sm text-gray-600'>
                            {selectedUnenroleContract.data?.nameEn
                                || selectedUnenroleContract.data?.nameKh
                                || 'Customer'} · Contract {selectedUnenroleContract.contractNumber || '—'}
                        </p>
                        <label className='mt-4 block text-sm font-medium text-gray-700'>
                            Unenrole Date
                            <CustomDatePicker
                                value={unenroleDate}
                                onChange={setUnenroleDate}
                                valueFormat='iso'
                                placeholder='DD-MM-YYYY'
                                ariaLabel='Unenrole Date'
                                disabled={unenroleSaving}
                                className='mt-1'
                            />
                        </label>
                        <label className='mt-3 block text-sm font-medium text-gray-700'>
                            Unenrole By
                            <NameSelect
                                value={unenroledBy}
                                onChange={setUnenroledBy}
                                disabled={unenroleSaving}
                                placeholder='Select Unenrole By'
                                className='mt-1'
                            />
                        </label>
                        {unenroleError && <p role='alert' className='mt-3 text-sm text-red-600'>{unenroleError}</p>}
                        <div className='mt-5 flex justify-end gap-2'>
                            <button
                                type='button'
                                onClick={() => setSelectedUnenroleContract(null)}
                                disabled={unenroleSaving}
                                className='rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50'
                            >
                                Cancel
                            </button>
                            <button
                                type='submit'
                                disabled={unenroleSaving}
                                className='rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50'
                            >
                                {unenroleSaving ? 'Saving…' : 'Unenrole'}
                            </button>
                        </div>
                    </form>
                </div>, document.body)
            )}
        </>
    );
};

export default TableRedeem;
