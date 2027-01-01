import { useContext, useState } from 'react';
import useContractList from '../../hooks/useContractList';
import useContractActions from '../../hooks/useContractActions';
import ContractActionsMenu from '../../components/ContractActionsMenu';
import ModalEditActivatedSchedule from './ModalEditActivatedSchedule';
import StatusBadge from '../../components/StatusBadge';
import formatDateTime from '../../utils/formatDateTime';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import { applyContractAction } from '../../../../services/contracts';
import { PagePermissionsContext, usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import CustomerIdLink from '../../../customer/CustomerIdLink';
import ModalEditContractSys from './ModalEditContractSys';
import ModalEditUdidDevice from './ModalEditUdidDevice';
import ModalConfigMail from './ModalConfigMail';
import ReceiptLink from '../../../installment/Recipt/components/ReceiptLink';

const getHttpUrl = (value) => {
    if (typeof value !== 'string' || !value.trim()) return '';
    const trimmed = value.trim();
    try {
        const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : '';
    } catch {
        return '';
    }
};

const formatMoney = (value) => `$${value.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const TableActivate = ({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) => {
    const { contracts, totalCount, loading, error, refresh } = useContractList('activated_list', onCountChange, false, query);
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const { isSuperAdmin } = useContext(PagePermissionsContext);
    const canPerform = usePageActionPermissions('/contract/activate/activate_list');
    const canViewFacebookUid = canPerform('view_facebook_uid');
    const canViewTelegramUid = canPerform('view_telegram_uid');
    const canViewUrlFile = canPerform('view_url_file');
    const canViewUdidDevice = canPerform('view_udid_device');
    const canViewMailConfig = canPerform('view_mail_config');
    const [scheduleContract, setScheduleContract] = useState(null);
    const [contractSysContract, setContractSysContract] = useState(null);
    const [udidDeviceContract, setUdidDeviceContract] = useState(null);
    const [mailConfigContract, setMailConfigContract] = useState(null);
    const [mailConfigSaving, setMailConfigSaving] = useState(false);
    const actions = useContractActions(refresh);
    const totalAmount = pageContracts.reduce((total, contract) => {
        const value = Number(contract.data?.pawnPrice);
        return Number.isFinite(value) ? total + value : total;
    }, 0);
    const tableColumnCount = 27
        + Number(canViewFacebookUid)
        + Number(canViewTelegramUid)
        + Number(canViewUrlFile)
        + Number(canViewUdidDevice);

    const handleAction = (contract, action) => {
        if (action === 'editSchedule') {
            setScheduleContract(contract);
            return;
        }
        if (action === 'editContractSys') {
            setContractSysContract(contract);
            return;
        }
        if (action === 'editUdidDevice') {
            setUdidDeviceContract(contract);
            return;
        }
        if (action === 'editMailConfig') {
            setMailConfigContract(contract);
            return;
        }
        actions.openAction(contract, action);
    };

    const saveSchedule = async (rows) => {
        await applyContractAction(scheduleContract._id, { action: 'editActivatedSchedule', rows });
        setScheduleContract(null);
        refresh();
    };

    const saveContractSys = async (contractId, contractSys) => {
        await applyContractAction(contractId, { action: 'updateContractSys', contractSys });
        await refresh();
    };

    const saveUdidDevice = async (contractId, udidDevice) => {
        await applyContractAction(contractId, { action: 'updateUdidDevice', udidDevice });
        await refresh();
    };

    const saveMailConfig = async (contractId, configId) => {
        setMailConfigSaving(true);
        try {
            await applyContractAction(contractId, { action: 'setMailConfig', configId });
            await refresh();
        } finally {
            setMailConfigSaving(false);
        }
    };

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
                        <th className='py-2 px-2'>Loan Date</th>
                        <th className='py-2 px-2 text-center'>Contract</th>
                        <th className='py-2 px-2 text-center'>ID.Customer</th>
                        <th className='py-2 px-2 text-center'>Count/Cycle</th>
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
                        <th className='py-2 px-2 text-center'>Expired Date</th>
                        <th className='py-2 px-2 text-center'>Approval Date</th>
                        <th className='py-2 px-2 text-center'>Payment Date</th>
                        <th className='py-2 px-2 text-center'>Contract Sys</th>
                        <th className='py-2 px-2 text-center'>Phone Number</th>
                        {canViewFacebookUid && <th className='py-2 px-2 text-center'>UID/Link Facebook</th>}
                        {canViewTelegramUid && <th className='py-2 px-2 text-center'>UID/Telegram</th>}
                        {canViewUrlFile && <th className='py-2 px-2 text-center'>URL File</th>}
                        {canViewUdidDevice && <th className='py-2 px-2 text-center'>UDID Device</th>}
                        <th className='py-2 px-2 text-center'>Config</th>
                        <th className='py-2 px-2 text-center'>DV</th>
                        <th className='py-2 px-2'></th>
                    </tr>
                </thead>
                <tbody className='divide-y divide-slate-100 font-medium text-slate-800'>
                    {loading && <tr><td colSpan={tableColumnCount} className='p-6 text-center text-gray-500'>Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={tableColumnCount} role='alert' className='p-6 text-center text-red-600'>{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={tableColumnCount} className='p-6 text-center text-gray-500'>No activated contracts found</td></tr>}
                    {!loading && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const nameEn = data.nameEn || '—';
                        const nameKh = data.nameKh || '—';
                        const amount = data.pawnPrice ? `${data.term || ''} / ${data.pawnPrice}`.trim() : '—';
                        const approved = formatDateTime(item.approval?.date, item.approval?.time);
                        const scheduleRows = Array.isArray(item.paymentSchedule?.rows) ? item.paymentSchedule.rows : [];
                        const expiredDate = item.paymentSchedule?.lastDueDate || scheduleRows[scheduleRows.length - 1]?.dueDate;
                        const contractSys = item.contractSys || item.disbursement?.contractSys || '';
                        const registration = item.registrationDate;
                        const registrationDisplay = registration && typeof registration === 'object' && !(registration instanceof Date)
                            ? formatDateTime(registration.date, registration.time)
                            : formatDateTime(registration);
                        const facebookUid = data.facebookUid || data.facebook || '';
                        const facebookUidUrl = facebookUid
                            ? `https://www.facebook.com/profile.php?id=${encodeURIComponent(String(facebookUid))}`
                            : '';
                        const facebookUrl = getHttpUrl(data.facebookLink);
                        const urlFile = getHttpUrl(data.urlFile);
                        const urlFileLabel = formatContractNumber(item.contractNumber);
                        const udidDevice = typeof data.udidDevice === 'string' ? data.udidDevice.trim() : '';
                        const udidDeviceUrl = udidDevice
                            ? `https://mybusiness.mosyle.com/#device_${encodeURIComponent(udidDevice)}`
                            : '';
                        const telegramDisplay = [data.telegramUid, data.telegramPhone].filter(Boolean).join(' / ') || data.telegram || '—';
                        return (
                            <tr key={item._id} className='hover:bg-gray-100'>
                                <td className='py-2 px-2 text-center'>{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.status === 'pending_redeem' ? 'Pending Redeem' : item.termination?.status === 'Pending Terminate' ? 'Pending Terminate' : 'Activated'} /></td>
                                <td className='py-2 px-2 text-center'>{data.brand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.subBrand || '—'}</td>
                                <td className='py-2 px-2 text-center'>{item.registrations || '—'}</td>
                                <td className='py-2 px-2 text-center'>{registrationDisplay}</td>
                                <td className='py-2 px-2 text-center'><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className='py-2 px-2 text-center'><CustomerIdLink customerId={data.customerId} /></td>
                                <td className='py-2 px-2 text-center'>
                                    {item.status === 'activated' ? `${item.customerCount || 1}/${item.cycle || 1}` : '—'}
                                </td>
                                <td className='py-2 px-2'>{nameEn} - {nameKh}</td>
                                <td className='py-2 px-2 text-center'>{data.idNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{amount}</td>
                                <td className='py-2 px-2 text-center'>{data.product || '—'}</td>
                                <td className='py-2 px-2 text-center'><StatusBadge value={item.deviceStatus || 'Enroled'} /></td>
                                <td className='py-2 px-2'>{data.deviceModel || '—'}</td>
                                <td className='py-2 px-2'>{data.serialNumber || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.imei || '—'}</td>
                                <td className='py-2 px-2'>{data.color || '—'}</td>
                                <td className='py-2 px-2 text-center'>{data.lostMode || 'UnlostMode'}</td>
                                <td className='py-2 px-2 text-center'>{expiredDate ? formatDateTime(expiredDate) : '—'}</td>
                                <td className='py-2 px-2 text-center'>{approved}</td>
                                <td className='py-2 px-2 text-center'>{formatDateTime(item.disbursement?.date, item.disbursement?.time)}</td>
                                <td className='py-2 px-2 text-center'>
                                    {contractSys
                                        ? <ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} displayText={contractSys} />
                                        : '—'}
                                </td>
                                <td className='py-2 px-2 text-center'>{Array.isArray(data.phones) ? data.phones.filter(Boolean).join(', ') || '—' : data.phones || '—'}</td>
                                {canViewFacebookUid && <td className='py-2 px-2'>
                                    {facebookUid
                                        ? <a href={facebookUidUrl} target='_blank' rel='noopener noreferrer' className='text-blue-700 underline hover:text-blue-900'>{facebookUid}</a>
                                        : (!facebookUrl && !data.facebookLink ? '—' : '')}
                                    {facebookUid && facebookUrl && ' / '}
                                    {facebookUrl && <a href={facebookUrl} target='_blank' rel='noopener noreferrer' className='text-blue-700 underline hover:text-blue-900'>Facebook Url</a>}
                                </td>}
                                {canViewTelegramUid && <td className='py-2 px-2'>{telegramDisplay}</td>}
                                {canViewUrlFile && <td className='py-2 px-2 text-center'>
                                    {urlFile && urlFileLabel !== '—'
                                        ? <a href={urlFile} target='_blank' rel='noopener noreferrer' className='text-blue-700 underline hover:text-blue-900'>DT-{urlFileLabel}</a>
                                        : '—'}
                                </td>}
                                {canViewUdidDevice && <td className='py-2 px-2 text-center'>
                                    {udidDeviceUrl
                                        ? <a href={udidDeviceUrl} target='_blank' rel='noopener noreferrer' className='text-blue-700 underline hover:text-blue-900'>{udidDevice}</a>
                                        : '—'}
                                </td>}
                                <td className='py-2 px-2 text-center'>
                                    {item.mailConfig
                                        ? canViewMailConfig
                                            ? `${item.mailConfig.type || 'Config'} · ${item.mailConfig.account || '—'}`
                                            : 'Configured'
                                        : '—'}
                                </td>
                                <td className='py-2 px-2 text-center'>
                                    <ReceiptLink type='dv' contractId={item._id} receipt={item.disbursement?.dvReceipt} />
                                </td>
                                <td className='py-2 px-2 text-right'><ContractActionsMenu contract={item} stage='activated' onAction={handleAction} /></td>
                            </tr>
                        );
                    })}
                </tbody>
                {!loading && !error && (
                    <tfoot className='border-t border-slate-200 bg-slate-50 font-semibold text-slate-800'>
                        <tr>
                            <td colSpan={11} className='py-2 px-2'>Total</td>
                            <td className='py-2 px-2 text-center'>{formatMoney(totalAmount)}</td>
                            <td colSpan={tableColumnCount - 12}></td>
                        </tr>
                    </tfoot>
                )}
            </table>
            {actions.overlays}
            {isSuperAdmin && scheduleContract && (
                <ModalEditActivatedSchedule
                    contract={scheduleContract}
                    onClose={() => setScheduleContract(null)}
                    onSave={saveSchedule}
                />
            )}
            {contractSysContract && (
                <ModalEditContractSys
                    contract={contractSysContract}
                    onClose={() => setContractSysContract(null)}
                    onSave={saveContractSys}
                />
            )}
            {udidDeviceContract && (
                <ModalEditUdidDevice
                    contract={udidDeviceContract}
                    onClose={() => setUdidDeviceContract(null)}
                    onSave={saveUdidDevice}
                />
            )}
            {mailConfigContract && (
                <ModalConfigMail
                    contract={mailConfigContract}
                    saving={mailConfigSaving}
                    onClose={() => setMailConfigContract(null)}
                    onSave={saveMailConfig}
                />
            )}
        </>
    );
};

export default TableActivate;
