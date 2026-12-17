import { useContext, useState } from 'react';
import { applyContractAction } from '../../../../services/contracts';
import { PagePermissionsContext, usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import useContractList from '../../hooks/useContractList';
import StatusBadge from '../../components/StatusBadge';
import formatDateTime from '../../utils/formatDateTime';
import formatContractNumber from '../../utils/formatContractNumber';
import ContractNumberLink from '../../components/ContractNumberLink';
import {
    getDueDates,
    getSuggestedFirstDueDate,
    parseScheduleAmount,
    parseScheduleRate,
    parseTermPeriods,
    roundMoney,
} from '../../utils/paymentSchedule';
import ModalPaymentSchedule from './ModalPaymentSchedule';
import CustomerIdLink from '../../../customer/CustomerIdLink';

const formatMoney = (value) => Number.isFinite(value) ? `$${value.toFixed(2)}` : '—';

export default function TablePaymentSchedule({ onCountChange, currentPage = 1, itemsPerPage = 10, query }) {
    const { contracts, totalCount, loading, error, refresh } = useContractList('pending_schedule', onCountChange, false, query, 5000);
    const { isSuperAdmin = false } = useContext(PagePermissionsContext);
    const canPerform = usePageActionPermissions('/contract/approve/approval_list', 'schedule');
    const canSetSchedule = canPerform('edit');
    const pageContracts = query ? contracts : contracts.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);
    const rowCount = query ? totalCount : contracts.length;
    const [selectedContract, setSelectedContract] = useState(null);
    const [readOnlySchedule, setReadOnlySchedule] = useState(false);
    const [saveError, setSaveError] = useState('');

    const saveSchedule = async (rows, overrides) => {
        setSaveError('');
        try {
            const result = await applyContractAction(selectedContract._id, {
                action: 'setSchedule',
                rows,
                ...(isSuperAdmin ? overrides : {}),
            });
            const alertWarnings = Array.isArray(result?.alertWarnings) ? result.alertWarnings : [];
            if (alertWarnings.length) {
                setSaveError(`Schedule saved, but the Telegram alert has an issue: ${alertWarnings.join('; ')}`);
            }
            await refresh();
        } catch (requestError) {
            setSaveError(requestError.message);
            throw requestError;
        }
    };

    return (
        <>
            <table className="min-w-full text-left text-xs whitespace-nowrap">
                <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-slate-700">
                    <tr className="select-none uppercase tracking-wider">
                        <th className="px-2 py-2 text-center">No</th>
                        <th className="px-2 py-2 text-center">Status</th>
                        <th className="px-2 py-2 text-center">First Due Date</th>
                        <th className="px-2 py-2 text-center">Last Due Date</th>
                        <th className="px-2 py-2 text-center">Brand</th>
                        <th className="px-2 py-2 text-center">SubBrand</th>
                        <th className="px-2 py-2 text-center">ID.Customer</th>
                        <th className="px-2 py-2 text-center">Contract</th>
                        <th className="px-2 py-2">Customer Name</th>
                        <th className="px-2 py-2 text-center">ID Number</th>
                        <th className="px-2 py-2 text-center">Period / Amount</th>
                        <th className="px-2 py-2 text-center">Total Payment</th>
                        <th className="px-2 py-2 text-center">Total Interest</th>
                        <th className="px-2 py-2 text-center">Interest / Period</th>
                        <th className="px-2 py-2 text-center">Total Principal</th>
                        <th className="px-2 py-2 text-center">Principal / Period</th>
                        <th className="px-2 py-2 text-center">Action</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                    {loading && <tr><td colSpan={17} className="p-6 text-center text-gray-500">Loading…</td></tr>}
                    {!loading && error && <tr><td colSpan={17} role="alert" className="p-6 text-center text-red-600">{error}</td></tr>}
                    {!loading && !error && contracts.length === 0 && <tr><td colSpan={17} className="p-6 text-center text-gray-500">No contracts are waiting for a payment schedule</td></tr>}
                    {!loading && !error && pageContracts.map((item, index) => {
                        const data = item.data || {};
                        const schedule = item.paymentSchedule;
                        const isScheduled = Boolean(schedule?.finalizedAt);
                        const amount = isScheduled && schedule.amount != null
                            ? Number(schedule.amount)
                            : parseScheduleAmount(item.disbursement?.amount);
                        const periods = Number(data.termPeriods) || parseTermPeriods(data.term);
                        const frequencyCode = schedule?.frequencyCode || data.frequencyCode || 'Month';
                        const paymentMethod = String(data.paymentMethod1 || data.paymentMethod || '')
                            .toLowerCase()
                            .replace(/[\s_-]/g, '');
                        const isFixedInstallment = paymentMethod === 'fixedinstallment';
                        const interestRate = parseScheduleRate(data.interestRate);
                        const principalRate = parseScheduleRate(data.principal);
                        const firstDueDate = schedule?.firstDueDate || getSuggestedFirstDueDate(item.disbursement?.date, frequencyCode);
                        const dueDates = getDueDates(firstDueDate, periods, frequencyCode);
                        const lastDueDate = schedule?.lastDueDate || dueDates[dueDates.length - 1];
                        const periodInterest = isScheduled
                            ? Number(schedule.rows?.[0]?.interest)
                            : isFixedInstallment && Number.isFinite(amount) && Number.isFinite(interestRate) && Number.isFinite(principalRate)
                                ? roundMoney(amount * (interestRate + principalRate) / 100)
                                : NaN;
                        const totalInterest = isScheduled
                            ? Number(schedule.totalInterest)
                            : Number.isFinite(periodInterest) && periods
                                ? roundMoney(periodInterest * periods)
                                : NaN;
                        const periodPrincipal = isScheduled
                            ? Number(schedule.rows?.[0]?.principal)
                            : isFixedInstallment && Number.isFinite(amount) && periods
                                ? roundMoney(amount / periods)
                                : NaN;
                        const totalPayment = isScheduled
                            ? Number(schedule.totalPayment)
                            : Number.isFinite(amount) && Number.isFinite(totalInterest)
                                ? roundMoney(amount + totalInterest)
                                : NaN;

                        return (
                            <tr key={item._id} className="hover:bg-gray-50">
                                <td className="px-2 py-2 text-center">{rowCount - ((currentPage - 1) * itemsPerPage + index)}</td>
                                <td className="px-2 py-2"><StatusBadge value={isScheduled ? 'Scheduled' : 'Pending Schedule'} /></td>
                                <td className="px-2 py-2 text-center">{firstDueDate ? formatDateTime(firstDueDate) : 'Set in modal'}</td>
                                <td className="px-2 py-2 text-center">{lastDueDate ? formatDateTime(lastDueDate) : '—'}</td>
                                <td className="px-2 py-2 text-center">{data.brand || '—'}</td>
                                <td className="px-2 py-2 text-center">{data.subBrand || '—'}</td>
                                <td className="px-2 py-2 text-center"><CustomerIdLink customerId={data.customerId} /></td>
                                <td className="px-2 py-2 text-center"><ContractNumberLink contractId={item._id} contractNumber={item.contractNumber} /></td>
                                <td className="px-2 py-2">{data.nameEn || '—'} - {data.nameKh || '—'}</td>
                                <td className="px-2 py-2 text-center">{data.idNumber || '—'}</td>
                                <td className="px-2 py-2 text-center">{data.term || '—'} / {formatMoney(amount)}</td>
                                <td className="px-2 py-2 text-center">{formatMoney(totalPayment)}</td>
                                <td className="px-2 py-2 text-center">{formatMoney(totalInterest)}</td>
                                <td className="px-2 py-2 text-center">{formatMoney(periodInterest)}</td>
                                <td className="px-2 py-2 text-center">{formatMoney(amount)}</td>
                                <td className="px-2 py-2 text-center">{formatMoney(periodPrincipal)}</td>
                                <td className="px-2 py-2 text-center">
                                    {isScheduled || canSetSchedule ? (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSaveError('');
                                                setReadOnlySchedule(isScheduled);
                                                setSelectedContract(item);
                                            }}
                                            className={`${isScheduled ? 'bg-blue-600 hover:bg-blue-800' : 'bg-yellow-600 hover:bg-yellow-700'} rounded-md px-3 py-1.5 text-[11px] font-semibold text-white`}>
                                            {isScheduled ? 'View Schedule' : 'Set Schedule'}
                                        </button>
                                    ) : <span className="text-gray-400">—</span>}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            {saveError && !selectedContract && <div role="alert" className="p-2 text-center text-xs text-red-600">{saveError}</div>}
            <ModalPaymentSchedule
                contract={selectedContract}
                readOnly={readOnlySchedule}
                isSuperAdmin={isSuperAdmin}
                onClose={() => {
                    setSelectedContract(null);
                    setReadOnlySchedule(false);
                    setSaveError('');
                }}
                onSetSchedule={saveSchedule}
            />
        </>
    );
}
