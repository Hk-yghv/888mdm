import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { MdClose } from 'react-icons/md';
import formatDateTime from '../../utils/formatDateTime';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import {
    createPaymentScheduleRows,
    formatDateInput,
    getDueDates,
    getSuggestedFirstDueDate,
    parseDateInput,
    parseScheduleAmount,
    parseScheduleRate,
    parseTermPeriods,
    roundMoney,
} from '../../utils/paymentSchedule';

const formatMoney = (value) => {
    const number = Number(value);
    return Number.isFinite(number) ? `$${number.toFixed(2)}` : '—';
};

const deriveRows = (rows, amount, dailyPenaltyAmount) => {
    let repaidPrincipal = 0;
    return rows.map((row) => {
        const principal = Number(row.principal) || 0;
        const interest = Number(row.interest) || 0;
        const penaltyDays = Number(row.penaltyDays) || 0;
        const customerPaid = Number(row.customerPaid) || 0;
        const penalty = roundMoney(penaltyDays * dailyPenaltyAmount);
        const amountDue = roundMoney(principal + interest);
        const totalDue = roundMoney(amountDue + penalty);
        if (totalDue > 0 && customerPaid >= totalDue) {
            repaidPrincipal = roundMoney(repaidPrincipal + principal);
        }
        return {
            ...row,
            penalty,
            amountDue,
            totalDue,
            remainingPrincipal: roundMoney(Math.max(0, amount - repaidPrincipal)),
            customerPaid,
        };
    });
};

export default function ModalPaymentSchedule({ contract, onClose, onSetSchedule, readOnly = false, isSuperAdmin = false }) {
    const [isRendered, setIsRendered] = useState(Boolean(contract));
    const [isClosing, setIsClosing] = useState(false);
    const [firstDueDate, setFirstDueDate] = useState('');
    const [rows, setRows] = useState([]);
    const [amountInput, setAmountInput] = useState('');
    const [interestRateInput, setInterestRateInput] = useState('');
    const [principalInstallmentInput, setPrincipalInstallmentInput] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const savedSchedule = contract?.paymentSchedule;
    const canEditFinancialFields = isSuperAdmin && !readOnly;
    const amount = readOnly && savedSchedule
        ? Number(savedSchedule.amount)
        : canEditFinancialFields
            ? parseScheduleAmount(amountInput)
            : parseScheduleAmount(contract?.disbursement?.amount);
    const periods = readOnly && savedSchedule
        ? Number(savedSchedule.termPeriods ?? savedSchedule.termMonths)
        : Number(contract?.data?.termPeriods) || parseTermPeriods(contract?.data?.term);
    const frequencyCode = (readOnly && savedSchedule?.frequencyCode)
        || contract?.data?.frequencyCode
        || 'Month';
    const paymentMethod = contract?.data?.paymentMethod1 || contract?.data?.paymentMethod || '';
    const isFixedInstallment = String(paymentMethod).toLowerCase().replace(/[\s_-]/g, '') === 'fixedinstallment';
    const interestRate = readOnly && savedSchedule
        ? Number(savedSchedule.interestRate)
        : canEditFinancialFields
            ? parseScheduleRate(interestRateInput)
            : parseScheduleRate(contract?.data?.interestRate);
    const principalInstallmentRate = readOnly && savedSchedule
        ? Number(savedSchedule.principalInstallmentRate)
        : canEditFinancialFields
            ? parseScheduleRate(principalInstallmentInput)
            : parseScheduleRate(contract?.data?.principal);
    const configuredPenaltyAmount = Number(contract?.dailyPenaltyAmount ?? 1);
    const dailyPenaltyAmount = Number.isFinite(configuredPenaltyAmount) && configuredPenaltyAmount >= 0
        ? configuredPenaltyAmount
        : 1;
    const customerName = contract?.data?.nameEn || contract?.data?.nameKh || '—';
    const calculatedRows = useMemo(() => deriveRows(rows, amount, dailyPenaltyAmount), [rows, amount, dailyPenaltyAmount]);
    const totals = useMemo(() => ({
        principal: roundMoney(calculatedRows.reduce((total, row) => total + row.principal, 0)),
        interest: roundMoney(calculatedRows.reduce((total, row) => total + row.interest, 0)),
        penaltyDays: calculatedRows.reduce((total, row) => total + Number(row.penaltyDays || 0), 0),
        penalty: roundMoney(calculatedRows.reduce((total, row) => total + row.penalty, 0)),
        amountDue: roundMoney(calculatedRows.reduce((total, row) => total + row.amountDue, 0)),
        totalDue: roundMoney(calculatedRows.reduce((total, row) => total + row.totalDue, 0)),
        customerPaid: roundMoney(calculatedRows.reduce((total, row) => total + row.customerPaid, 0)),
    }), [calculatedRows]);

    useEffect(() => {
        if (contract) {
            setIsRendered(true);
            setIsClosing(false);
            setError('');
            setIsSaving(false);
            const initialAmount = parseScheduleAmount(contract.disbursement?.amount);
            const initialInterestRate = parseScheduleRate(contract.data?.interestRate);
            const initialPrincipalInstallment = parseScheduleRate(contract.data?.principal);
            setAmountInput(Number.isFinite(initialAmount) ? String(initialAmount) : '');
            setInterestRateInput(Number.isFinite(initialInterestRate) ? String(initialInterestRate) : '');
            setPrincipalInstallmentInput(Number.isFinite(initialPrincipalInstallment) ? String(initialPrincipalInstallment) : '');
            const suggestedDate = readOnly && contract.paymentSchedule?.firstDueDate
                ? contract.paymentSchedule.firstDueDate
                : getSuggestedFirstDueDate(contract.disbursement?.date, frequencyCode);
            setFirstDueDate(suggestedDate);
            setRows(readOnly && contract.paymentSchedule?.rows
                ? contract.paymentSchedule.rows.map((row) => ({
                    dueDate: row.dueDate,
                    principal: row.principal,
                    interest: row.interest,
                    penaltyDays: row.penaltyDays,
                    customerPaid: row.customerPaid,
                }))
                : isFixedInstallment ? createPaymentScheduleRows({
                    amount: parseScheduleAmount(contract.disbursement?.amount),
                    periods,
                    frequencyCode,
                    interestRate: parseScheduleRate(contract.data?.interestRate),
                    principalInstallmentRate: parseScheduleRate(contract.data?.principal),
                    firstDueDate: suggestedDate,
                }) : []);
        } else if (isRendered) {
            setIsClosing(true);
            const timer = window.setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => window.clearTimeout(timer);
        }
    }, [contract, isRendered]);

    useEffect(() => {
        if (!contract) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !isSaving) onClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [contract, isSaving, onClose]);

    if (!isRendered || !contract) return null;

    const updateFinancialValue = (field, value) => {
        let nextAmount = amount;
        let nextInterestRate = interestRate;
        let nextPrincipalInstallmentRate = principalInstallmentRate;

        if (field === 'amount') {
            setAmountInput(value);
            nextAmount = parseScheduleAmount(value);
        } else if (field === 'interestRate') {
            setInterestRateInput(value);
            nextInterestRate = parseScheduleRate(value);
        } else {
            setPrincipalInstallmentInput(value);
            nextPrincipalInstallmentRate = parseScheduleRate(value);
        }

        setRows(createPaymentScheduleRows({
            amount: nextAmount,
            periods,
            frequencyCode,
            interestRate: nextInterestRate,
            principalInstallmentRate: nextPrincipalInstallmentRate,
            firstDueDate,
        }));
        setError('');
    };

    const updateDueDates = (date) => {
        setFirstDueDate(date);
        const dueDates = getDueDates(date, periods, frequencyCode);
        setRows((current) => current.length
            ? current.map((row, index) => ({ ...row, dueDate: dueDates[index] || '' }))
            : isFixedInstallment ? createPaymentScheduleRows({
                amount,
                periods,
                frequencyCode,
                interestRate,
                principalInstallmentRate,
                firstDueDate: date,
            }) : []);
        setError('');
    };

    const updateRow = (index, field, value) => {
        if (field === 'dueDate' && index === 0) {
            updateDueDates(value);
            return;
        }
        setRows((current) => current.map((row, rowIndex) => (
            rowIndex === index
                ? { ...row, [field]: value }
                : row
        )));
        setError('');
    };

    const principalMatchesAmount = roundMoney(totals.principal) === roundMoney(amount);
    const isScheduleValid = Number.isFinite(amount) && amount > 0
        && Number.isInteger(periods) && periods >= 1 && periods <= 600
        && ['Day', 'Week', 'Month', 'Year'].includes(frequencyCode)
        && isFixedInstallment
        && Number.isFinite(interestRate) && Number.isFinite(principalInstallmentRate)
        && calculatedRows.length === periods
        && calculatedRows.every((row) => row.dueDate && Number.isInteger(Number(row.penaltyDays))
            && Number(row.penaltyDays) >= 0
            && Number.isFinite(Number(row.principal)) && Number(row.principal) >= 0
            && Number.isFinite(Number(row.interest)) && Number(row.interest) >= 0
            && Number.isFinite(Number(row.customerPaid)) && Number(row.customerPaid) >= 0)
        && principalMatchesAmount;

    const submitSchedule = async () => {
        if (!isScheduleValid || isSaving) return;
        setIsSaving(true);
        setError('');
        try {
            await onSetSchedule(calculatedRows.map((row) => ({
                dueDate: row.dueDate,
                principal: roundMoney(Number(row.principal)),
                interest: roundMoney(Number(row.interest)),
                penaltyDays: Number(row.penaltyDays),
                customerPaid: roundMoney(Number(row.customerPaid)),
            })), {
                amount: roundMoney(amount),
                interestRate,
                principalInstallmentRate,
            });
            onClose();
        } catch (requestError) {
            setError(requestError.message || 'Could not save payment schedule');
        } finally {
            setIsSaving(false);
        }
    };

    return createPortal(
        <div
            className={`fixed inset-0 z-[70] flex items-center justify-center bg-black/40 backdrop-blur-xs p-3 sm:p-5 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
            onClick={() => !isSaving && onClose()}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="payment-schedule-title"
                className={`flex max-h-[94vh] w-full max-w-[1500px] flex-col overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-2xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
                onClick={(event) => event.stopPropagation()}
            >
                <header className="flex items-start justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
                    <div>
                        <h2 id="payment-schedule-title" className="text-base font-bold text-gray-800">{readOnly ? 'Payment Schedule' : 'Set Payment Schedule'}</h2>
                        <p className="mt-1 text-xs text-gray-500">{customerName} · {contract.contractNumber || '—'}</p>
                    </div>
                    <button type="button" onClick={onClose} disabled={isSaving} className="rounded-full p-1.5 text-gray-400 hover:bg-gray-100 disabled:opacity-50" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </header>

                <div className="min-h-0 flex-1 space-y-4 overflow-auto p-4 sm:p-6">
                    {error && <div role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}
                    {!isFixedInstallment && <div role="alert" className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">Payment schedule is currently supported only for Fixed Installment.</div>}
                    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                        <Summary label="Customer" value={customerName} />
                        {canEditFinancialFields
                            ? <EditableSummary label="Interest Rate (%)" value={interestRateInput} onChange={(value) => updateFinancialValue('interestRate', value)} disabled={isSaving} />
                            : <Summary label="Interest Rate" value={`${Number.isFinite(interestRate) ? interestRate : '—'}%`} />}
                        {canEditFinancialFields
                            ? <EditableSummary label="Principal Installment (%)" value={principalInstallmentInput} onChange={(value) => updateFinancialValue('principalInstallmentRate', value)} disabled={isSaving} />
                            : <Summary label="Principal Installment" value={`${Number.isFinite(principalInstallmentRate) ? principalInstallmentRate : '—'}%`} />}
                        <Summary label="Late Penalty / Day" value={formatMoney(dailyPenaltyAmount)} />
                        {canEditFinancialFields
                            ? <EditableSummary label="Amount" value={amountInput} onChange={(value) => updateFinancialValue('amount', value)} min="0.01" disabled={isSaving} />
                            : <Summary label="Amount" value={Number.isFinite(amount) ? formatMoney(amount) : '—'} />}
                        <Summary label="Submitted Term" value={periods ? `${periods} ${frequencyCode}${periods === 1 ? '' : 's'}` : '—'} />
                    </div>

                    <div className="grid grid-cols-1 gap-3 rounded-lg border border-blue-100 bg-blue-50/60 p-3 sm:grid-cols-3">
                        <DateSummary label="First Due Date" value={firstDueDate} onChange={updateDueDates} disabled={readOnly} />
                        <Summary label="Last Due Date" value={calculatedRows.at(-1)?.dueDate ? formatDateTime(calculatedRows.at(-1).dueDate) : '—'} />
                        <Summary label="Total Payment (Principal + Interest)" value={formatMoney(roundMoney(amount + totals.interest))} />
                    </div>

                    <div className="overflow-auto rounded-lg border border-gray-200">
                        <table className="min-w-[1550px] w-full text-left text-xs">
                            <thead className="sticky top-0 z-10 bg-slate-50 text-[10px] uppercase tracking-wide text-slate-700">
                                <tr>
                                    <Header>No/Period</Header>
                                    <Header>Due Date</Header>
                                    <Header>Loan Amount</Header>
                                    <Header>Principal / Period</Header>
                                    <Header>Interest</Header>
                                    <Header>Penalty Days</Header>
                                    <Header>Penalty (${dailyPenaltyAmount.toFixed(2)}/day)</Header>
                                    <Header>Amount Due</Header>
                                    <Header>Total Due</Header>
                                    <Header>Customer Paid</Header>
                                    <Header>Remaining Principal</Header>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {calculatedRows.map((row, index) => (
                                    <tr key={index} className="hover:bg-gray-50">
                                        <Cell>{index + 1}</Cell>
                                        <Cell>
                                            <ScheduleDateInput
                                                ariaLabel={`Period ${index + 1} due date`}
                                                value={row.dueDate}
                                                onChange={(value) => updateRow(index, 'dueDate', value)}
                                                disabled={readOnly}
                                                className="w-40"
                                            />
                                        </Cell>
                                        <Cell>{formatMoney(amount)}</Cell>
                                        <EditableCell label={`Period ${index + 1} principal`} value={row.principal} onChange={(value) => updateRow(index, 'principal', value)} disabled={readOnly} />
                                        <EditableCell label={`Period ${index + 1} interest`} value={row.interest} onChange={(value) => updateRow(index, 'interest', value)} disabled={readOnly} />
                                        <EditableCell label={`Period ${index + 1} penalty days`} value={row.penaltyDays} onChange={(value) => updateRow(index, 'penaltyDays', value)} step="1" disabled={readOnly} />
                                        <Cell>{formatMoney(row.penalty)}</Cell>
                                        <Cell>{formatMoney(row.amountDue)}</Cell>
                                        <Cell>{formatMoney(row.totalDue)}</Cell>
                                        <EditableCell label={`Period ${index + 1} customer paid`} value={row.customerPaid} onChange={(value) => updateRow(index, 'customerPaid', value)} disabled={readOnly} />
                                        <Cell>{formatMoney(row.remainingPrincipal)}</Cell>
                                    </tr>
                                ))}
                                {calculatedRows.length === 0 && (
                                    <tr><td colSpan={11} className="p-6 text-center text-red-600">Schedule data is incomplete. Check Amount, Interest Rate, Principal Installment, and submitted term.</td></tr>
                                )}
                            </tbody>
                            {calculatedRows.length > 0 && (
                                <tfoot className="border-t-2 border-slate-200 bg-slate-50 font-bold text-slate-800">
                                    <tr>
                                        <Cell>Total</Cell>
                                        <Cell>—</Cell>
                                        <Cell>{formatMoney(amount)}</Cell>
                                        <Cell>{formatMoney(totals.principal)}</Cell>
                                        <Cell>{formatMoney(totals.interest)}</Cell>
                                        <Cell>{totals.penaltyDays}</Cell>
                                        <Cell>{formatMoney(totals.penalty)}</Cell>
                                        <Cell>{formatMoney(totals.amountDue)}</Cell>
                                        <Cell>{formatMoney(totals.totalDue)}</Cell>
                                        <Cell>{formatMoney(totals.customerPaid)}</Cell>
                                        <Cell>{formatMoney(calculatedRows.at(-1).remainingPrincipal)}</Cell>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                    {!principalMatchesAmount && calculatedRows.length > 0 && (
                        <p role="alert" className="text-xs text-red-600">The principal installments must add up to {formatMoney(amount)}. Adjust the period values before setting the schedule.</p>
                    )}
                    {calculatedRows.length > 0 && (
                        <p className="text-[11px] text-gray-500">Remaining Principal is reduced by a period’s principal installment when Customer Paid covers that period’s full Amount Due.</p>
                    )}
                </div>

                <footer className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-3.5 sm:px-6">
                    <button type="button" onClick={onClose} disabled={isSaving} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                        {readOnly ? 'Close' : 'Cancel'}
                    </button>
                    {!readOnly && (
                        <button type="button" onClick={submitSchedule} disabled={!isScheduleValid || isSaving} className="rounded-md bg-blue-700 px-5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50">
                            {isSaving ? 'Saving…' : 'Set Schedule'}
                        </button>
                    )}
                </footer>
            </section>
        </div>,
        document.body,
    );
}

function Summary({ label, value }) {
    return (
        <div className="min-w-0 rounded-md border border-gray-100 bg-white p-2.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
            <p className="mt-1 truncate text-xs font-bold text-gray-800" title={String(value)}>{value}</p>
        </div>
    );
}

function EditableSummary({ label, value, onChange, min = '0', disabled }) {
    return (
        <div className="min-w-0 rounded-md border border-blue-200 bg-white p-2.5">
            <label className="block text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                {label}
                <input
                    aria-label={label}
                    type="number"
                    min={min}
                    step="0.01"
                    value={value}
                    onChange={(event) => onChange(event.target.value)}
                    disabled={disabled}
                    className="mt-1 w-full rounded border border-gray-200 bg-white px-2 py-1.5 text-xs font-bold text-gray-800 disabled:opacity-60"
                />
            </label>
        </div>
    );
}

function DateSummary({ label, value, onChange, disabled }) {
    return (
        <div className="min-w-0 rounded-md border border-gray-100 bg-white p-2.5">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">{label}</span>
            <ScheduleDateInput
                ariaLabel={label}
                value={value}
                onChange={onChange}
                disabled={disabled}
                className="mt-1 w-full"
            />
        </div>
    );
}

function ScheduleDateInput({ ariaLabel, value, onChange, disabled, className = '' }) {
    const normalizedValue = (() => {
        const date = parseDateInput(value);
        return date ? formatDateInput(date) : '';
    })();

    return (
        <div className={className}>
            <CustomDatePicker
                ariaLabel={ariaLabel}
                value={normalizedValue}
                valueFormat="iso"
                placeholder="DD-MM-YYYY"
                onChange={onChange}
                disabled={disabled}
            />
        </div>
    );
}

function Header({ children }) {
    return <th className="whitespace-nowrap px-2 py-2 text-center">{children}</th>;
}

function Cell({ children }) {
    return <td className="whitespace-nowrap px-2 py-2 text-center">{children}</td>;
}

function EditableCell({ label, value, onChange, step = '0.01', disabled = false }) {
    return (
        <Cell>
            <input
                aria-label={label}
                type="number"
                min="0"
                step={step}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                disabled={disabled}
                className="w-24 rounded border border-gray-200 bg-white px-2 py-1.5 text-right text-xs"
            />
        </Cell>
    );
}
