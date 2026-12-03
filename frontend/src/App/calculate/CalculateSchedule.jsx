import { useEffect, useState } from 'react';
import {
    FaCalculator,
    FaChartPie,
    FaDollarSign,
    FaMoneyBillWave,
    FaPercentage,
    FaUndo,
} from 'react-icons/fa';
import {
    MdCalculate,
    MdCheckCircle,
    MdContentCopy,
    MdOutlinePayments,
    MdOutlineSchedule,
} from 'react-icons/md';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import {
    createPaymentScheduleRows,
    getSuggestedFirstDueDate,
    parseScheduleAmount,
    parseScheduleRate,
    roundMoney,
} from '../contract/utils/paymentSchedule';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';

const RATE_PRESETS = ['1.5%', '3%', '5%', '8%', '10%', '11.5%', '12%', '15%'];
const PRINCIPAL_RATE_PRESETS = ['25%', '20%', '15%', '10%', '5%'];
const DURATION_PRESETS = [1, 2, 3, 4, 6, 12];
const AMOUNT_PRESETS = [100, 200, 300, 500, 1000, 2000, 5000];

const formatDateToYMD = (date) => {
    if (!(date instanceof Date) || Number.isNaN(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const formatMoney = (value) => Number(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const createScheduleResult = ({ principalInput, rateInput, principalRateInput, durationInput, durationUnit, startDate }) => {
    const principal = parseScheduleAmount(principalInput);
    const ratePercent = parseScheduleRate(rateInput);
    const principalRatePercent = parseScheduleRate(principalRateInput);
    const duration = Number(durationInput);

    if (!Number.isFinite(principal) || principal <= 0) {
        return { error: 'Please enter a valid principal amount greater than 0.' };
    }
    if (!Number.isFinite(ratePercent) || !Number.isFinite(principalRatePercent)) {
        return { error: 'Please enter valid interest and principal installment rates.' };
    }
    if (!Number.isInteger(duration) || duration <= 0) {
        return { error: 'Please enter a valid loan duration greater than 0.' };
    }

    const monthsCount = durationUnit === 'days' ? Math.max(1, Math.ceil(duration / 30)) : duration;
    const firstDueDate = getSuggestedFirstDueDate(startDate);
    if (!firstDueDate) return { error: 'Please enter a valid start date.' };

    const rows = createPaymentScheduleRows({
        amount: principal,
        months: monthsCount,
        interestRate: ratePercent,
        principalInstallmentRate: principalRatePercent,
        firstDueDate,
    });
    if (rows.length !== monthsCount) {
        return { error: 'Could not create the payment schedule with these values.' };
    }

    let principalPaid = 0;
    const schedule = rows.map((row, index) => {
        principalPaid = roundMoney(principalPaid + row.principal);
        return {
            monthIndex: index + 1,
            label: `Month ${index + 1}`,
            dueDate: row.dueDate,
            principalDue: row.principal,
            interestDue: row.interest,
            totalDueMonth: roundMoney(row.principal + row.interest),
            remainingPrincipal: Math.max(0, roundMoney(principal - principalPaid)),
        };
    });

    const monthlyInterestUSD = schedule[0]?.interestDue || 0;
    const principalPerMonth = schedule[0]?.principalDue || 0;
    const paymentPerMonth = schedule[0]?.totalDueMonth || 0;
    const totalInterest = roundMoney(schedule.reduce((total, row) => total + row.interestDue, 0));
    const totalRepayment = roundMoney(schedule.reduce((total, row) => total + row.totalDueMonth, 0));

    return {
        result: {
            principal,
            ratePercent,
            principalRatePercent,
            monthsCount,
            duration,
            durationUnit,
            monthlyInterestUSD,
            principalPerMonth,
            paymentPerMonth,
            totalInterest,
            totalRepayment,
            schedule,
        },
    };
};

export default function CalculateSchedule() {
    const canPerform = usePageActionPermissions('/calculate/schedule');
    const [principalInput, setPrincipalInput] = useState('1000');
    const [rateInput, setRateInput] = useState('1.5%');
    const [principalRateInput, setPrincipalRateInput] = useState('25%');
    const [durationInput, setDurationInput] = useState('4');
    const [durationUnit, setDurationUnit] = useState('months');
    const [startDate, setStartDate] = useState(() => formatDateToYMD(new Date()));
    const [calculationResult, setCalculationResult] = useState(null);
    const [copiedText, setCopiedText] = useState(false);
    const [error, setError] = useState('');

    const handleCalculate = (event) => {
        event?.preventDefault();
        const calculation = createScheduleResult({
            principalInput,
            rateInput,
            principalRateInput,
            durationInput,
            durationUnit,
            startDate,
        });
        if (calculation.error) {
            setError(calculation.error);
            setCalculationResult(null);
            return;
        }
        setError('');
        setCalculationResult(calculation.result);
    };

    const handleReset = () => {
        setPrincipalInput('');
        setRateInput('1.5%');
        setPrincipalRateInput('25%');
        setDurationInput('4');
        setDurationUnit('months');
        setStartDate(formatDateToYMD(new Date()));
        setCalculationResult(null);
        setCopiedText(false);
        setError('');
    };

    useEffect(() => {
        const calculation = createScheduleResult({
            principalInput: '1000',
            rateInput: '1.5%',
            principalRateInput: '25%',
            durationInput: '4',
            durationUnit: 'months',
            startDate: formatDateToYMD(new Date()),
        });
        if (calculation.result) setCalculationResult(calculation.result);
    }, []);

    const handleCopySummary = async () => {
        if (!calculationResult) return;
        const text = [
            '📋 CALCULATE SCHEDULE',
            '━━━━━━━━━━━━━━━━━━━━━━━━━━━━',
            '💼 LOAN DETAILS',
            `💰 Principal: $${formatMoney(calculationResult.principal)}`,
            `📊 Interest rate: ${calculationResult.ratePercent}%`,
            `📉 Principal installment rate: ${calculationResult.principalRatePercent}%`,
            `🗓️ Duration: ${calculationResult.monthsCount} months`,
            `💸 Monthly interest: $${formatMoney(calculationResult.monthlyInterestUSD)}`,
            `💳 Monthly payment: $${formatMoney(calculationResult.paymentPerMonth)}`,
            '',
            '📅 REPAYMENT SCHEDULE',
            '────────────────────────────',
            ...calculationResult.schedule.flatMap((row) => [
                `${String(row.monthIndex).padStart(2, '0')}. ${row.dueDate}`,
                `   Principal: $${formatMoney(row.principalDue)}  |  Interest: $${formatMoney(row.interestDue)}`,
                `   Total: $${formatMoney(row.totalDueMonth)}  |  Balance: $${formatMoney(row.remainingPrincipal)}`,
            ]),
            '────────────────────────────',
            `🧾 Total interest: $${formatMoney(calculationResult.totalInterest)}`,
            `✅ Total repayment: $${formatMoney(calculationResult.totalRepayment)}`,
        ].join('\n');

        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is not available');
            await navigator.clipboard.writeText(text);
            setCopiedText(true);
            window.setTimeout(() => setCopiedText(false), 2500);
        } catch (copyError) {
            setError(copyError.message || 'Could not copy the calculation summary');
        }
    };

    return (
        <main className="calculate-schedule-root flex-1 min-w-0 overflow-auto p-4 sm:p-6 h-[90dvh]">
            <div data-allow-scroll="true" className="mx-auto max-w-7xl space-y-6 p-2">
                <header className="flex flex-col justify-between gap-4 rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.7))] p-5 shadow-xs backdrop-blur-md sm:flex-row sm:items-center">
                    <h1 className="flex items-center gap-2 text-xl font-black text-slate-900 sm:text-2xl">
                        Calculate Schedule
                    </h1>
                    {calculationResult && (
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={handleCopySummary}
                                className={`flex cursor-pointer items-center gap-1.5 rounded-[5px] px-3.5 py-2 text-xs font-bold shadow-xs transition-all ${
                                    copiedText
                                        ? 'border border-emerald-600 bg-emerald-600 text-white shadow-emerald-500/20'
                                        : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/60'
                                }`}
                            >
                                <span className={`grid h-7 w-7 place-items-center rounded-[5px] ${
                                    copiedText ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-700'
                                }`}>
                                    {copiedText ? <MdCheckCircle className="text-lg" /> : <MdContentCopy className="text-lg" />}
                                </span>
                                <span className={`h-4 w-px ${copiedText ? 'bg-white/40' : 'bg-slate-200'}`} aria-hidden="true" />
                                <span>{copiedText ? 'Copied successfully!' : 'Copy Info'}</span>
                            </button>
                        </div>
                    )}
                </header>

                <section className="rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.75))] p-5 shadow-sm backdrop-blur-md sm:p-4">
                    <form onSubmit={handleCalculate} className="space-y-5">
                        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                            <FaCalculator className="text-emerald-600" />
                            <h2 className="text-base font-bold text-slate-800">Calculation Inputs</h2>
                        </div>

                        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
                            <div className="space-y-1.5">
                                <label htmlFor="schedule-principal" className="block text-xs font-bold text-slate-700">
                                    Principal Amount <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">$</span>
                                    <input
                                        id="schedule-principal"
                                        type="number"
                                        step="any"
                                        min="0"
                                        value={principalInput}
                                        onChange={(event) => setPrincipalInput(event.target.value)}
                                        placeholder="e.g. 1000"
                                        required
                                        className="w-full rounded-[5px] border border-slate-300 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {AMOUNT_PRESETS.map((amount) => (
                                        <button
                                            key={amount}
                                            type="button"
                                            onClick={() => setPrincipalInput(String(amount))}
                                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                                principalInput === String(amount)
                                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            ${amount.toLocaleString()}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="schedule-interest-rate" className="block text-xs font-bold text-slate-700">
                                    Interest Rate <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">%</span>
                                    <input
                                        id="schedule-interest-rate"
                                        type="text"
                                        list="schedule-interest-rate-options"
                                        value={rateInput}
                                        onChange={(event) => setRateInput(event.target.value)}
                                        placeholder="e.g. 1.5%"
                                        required
                                        className="w-full rounded-[5px] border border-slate-300 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                    <datalist id="schedule-interest-rate-options">
                                        {RATE_PRESETS.map((rate) => <option key={rate} value={rate} />)}
                                    </datalist>
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {RATE_PRESETS.slice(0, 4).map((rate) => (
                                        <button
                                            key={rate}
                                            type="button"
                                            onClick={() => setRateInput(rate)}
                                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                                rateInput === rate
                                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {rate}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="schedule-principal-rate" className="block text-xs font-bold text-slate-700">
                                    Principal Installment Rate <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">%</span>
                                    <input
                                        id="schedule-principal-rate"
                                        type="text"
                                        list="schedule-principal-rate-options"
                                        value={principalRateInput}
                                        onChange={(event) => setPrincipalRateInput(event.target.value)}
                                        placeholder="e.g. 25%"
                                        required
                                        className="w-full rounded-[5px] border border-slate-300 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                    <datalist id="schedule-principal-rate-options">
                                        {PRINCIPAL_RATE_PRESETS.map((rate) => <option key={rate} value={rate} />)}
                                    </datalist>
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {PRINCIPAL_RATE_PRESETS.slice(0, 4).map((rate) => (
                                        <button
                                            key={rate}
                                            type="button"
                                            onClick={() => setPrincipalRateInput(rate)}
                                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                                principalRateInput === rate
                                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {rate}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <div className="flex items-center justify-between">
                                    <label htmlFor="schedule-duration" className="block text-xs font-bold text-slate-700">
                                        Duration <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-0.5">
                                        {['months', 'days'].map((unit) => (
                                            <button
                                                key={unit}
                                                type="button"
                                                onClick={() => setDurationUnit(unit)}
                                                className={`rounded-md px-2 py-0.5 text-[10px] font-bold transition-all ${
                                                    durationUnit === unit
                                                        ? 'bg-white text-emerald-700 shadow-xs'
                                                        : 'text-slate-500 hover:text-slate-800'
                                                }`}
                                            >
                                                {unit === 'months' ? 'Months' : 'Days'}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">#</span>
                                    <input
                                        id="schedule-duration"
                                        type="number"
                                        min="1"
                                        step="1"
                                        value={durationInput}
                                        onChange={(event) => setDurationInput(event.target.value)}
                                        placeholder={durationUnit === 'months' ? 'e.g. 4' : 'e.g. 120'}
                                        required
                                        className="w-full rounded-[5px] border border-slate-300 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-xs focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {durationUnit === 'months' && DURATION_PRESETS.map((months) => (
                                        <button
                                            key={months}
                                            type="button"
                                            onClick={() => setDurationInput(String(months))}
                                            className={`cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-bold transition-colors ${
                                                durationInput === String(months)
                                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {months} {months === 1 ? 'month' : 'months'}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-slate-700">Start Date</label>
                                <CustomDatePicker
                                    value={startDate}
                                    onChange={setStartDate}
                                    valueFormat="iso"
                                    placeholder="DD-MM-YYYY"
                                    ariaLabel="Start Date"
                                />
                                <p className="text-[11px] font-medium text-slate-400">
                                    Calculate each monthly payment due date. Day durations are converted to 30-day periods.
                                </p>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-2">
                            {canPerform('calculate') && <button
                                type="submit"
                                className="flex cursor-pointer items-center gap-2 rounded-[5px] bg-gradient-to-r from-emerald-600 to-teal-600 px-6 py-2.5 text-sm font-black text-white shadow-md shadow-emerald-600/25 transition-all hover:from-emerald-700 hover:to-teal-700 active:scale-95"
                            >
                                <MdCalculate className="text-lg" />
                                Calculate
                            </button>}
                            <button
                                type="button"
                                onClick={handleReset}
                                className="flex cursor-pointer items-center gap-1.5 rounded-[5px] bg-slate-100 px-4 py-2.5 text-sm font-bold text-slate-700 transition-colors hover:bg-slate-200"
                            >
                                <FaUndo className="text-xs text-slate-500" />
                                Reset
                            </button>
                        </div>
                        {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
                    </form>
                </section>

                {calculationResult && (
                    <section className="space-y-6">
                        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                            <div className="flex flex-col justify-between rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.8))] p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-500">
                                    <span>Principal Amount</span><FaDollarSign className="text-emerald-500" />
                                </div>
                                <strong className="text-xl font-black text-slate-900">${formatMoney(calculationResult.principal)}</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-slate-400">Loan principal</span>
                            </div>
                            <div className="flex flex-col justify-between rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.8))] p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-500">
                                    <span>Interest Rate</span><FaPercentage className="text-indigo-500" />
                                </div>
                                <strong className="text-xl font-black text-indigo-600">{calculationResult.ratePercent}%</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-slate-400">Rate per month</span>
                            </div>
                            <div className="flex flex-col justify-between rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.8))] p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-500">
                                    <span>Monthly Interest</span><FaMoneyBillWave className="text-amber-500" />
                                </div>
                                <strong className="text-xl font-black text-amber-600">${formatMoney(calculationResult.monthlyInterestUSD)}</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-slate-400">
                                    ${formatMoney(calculationResult.principal)} × ({calculationResult.ratePercent}% + {calculationResult.principalRatePercent}%)
                                </span>
                            </div>
                            <div className="flex flex-col justify-between rounded-[5px] border border-emerald-300 bg-emerald-50/40 p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-emerald-800">
                                    <span>Monthly Payment</span><MdOutlinePayments className="text-lg text-emerald-600" />
                                </div>
                                <strong className="text-xl font-black text-emerald-700">${formatMoney(calculationResult.paymentPerMonth)}</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-emerald-600/80">
                                    Principal (${formatMoney(calculationResult.principalPerMonth)}) + Interest (${formatMoney(calculationResult.monthlyInterestUSD)})
                                </span>
                            </div>
                            <div className="flex flex-col justify-between rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.8))] p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-slate-500">
                                    <span>Total Interest</span><FaChartPie className="text-rose-500" />
                                </div>
                                <strong className="text-xl font-black text-rose-600">${formatMoney(calculationResult.totalInterest)}</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-slate-400">
                                    Total interest ({calculationResult.monthsCount} months)
                                </span>
                            </div>
                            <div className="flex flex-col justify-between rounded-[5px] border border-indigo-300 bg-indigo-50/40 p-3 shadow-xs backdrop-blur-md">
                                <div className="mb-1 flex items-center justify-between text-xs font-bold text-indigo-900">
                                    <span>Total Repayment</span><FaDollarSign className="text-indigo-600" />
                                </div>
                                <strong className="text-xl font-black text-indigo-700">${formatMoney(calculationResult.totalRepayment)}</strong>
                                <span className="mt-0.5 text-[10px] font-semibold text-indigo-600/80">Total repayment return</span>
                            </div>
                        </div>

                        <div className="overflow-hidden rounded-[5px] border border-[var(--app-border,rgba(226,232,240,0.8))] bg-[var(--app-card,rgba(255,255,255,0.8))] shadow-sm backdrop-blur-md">
                            <div className="flex flex-col justify-between gap-2 border-b border-slate-200 p-3 sm:flex-row sm:items-center">
                                <div className="flex items-center gap-2.5">
                                    <MdOutlineSchedule className="text-xl text-emerald-600" />
                                    <div>
                                        <h3 className="text-base font-black text-slate-900">Repayment Schedule</h3>
                                        <p className="text-xs font-medium text-slate-500">
                                            Monthly installment schedule with {calculationResult.monthsCount} periods
                                        </p>
                                    </div>
                                </div>
                                <span className="w-fit rounded-full border border-slate-200 bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                                    Duration: {calculationResult.monthsCount} {calculationResult.monthsCount === 1 ? 'month' : 'months'}
                                </span>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                                    <thead>
                                        <tr className="border-b border-slate-200 bg-slate-100/80 text-[11px] font-black uppercase tracking-wider text-slate-700">
                                            <th className="w-16 px-4 py-3.5 text-center">No</th>
                                            <th className="px-4 py-3.5">Period / Month</th>
                                            <th className="px-4 py-3.5 text-center">Due Date</th>
                                            <th className="px-4 py-3.5 text-right">Principal Due</th>
                                            <th className="px-4 py-3.5 text-right">Interest Due</th>
                                            <th className="px-4 py-3.5 text-right font-black text-emerald-800">Total Due Per Month</th>
                                            <th className="px-4 py-3.5 text-right text-slate-600">Remaining Principal</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-200/70 font-medium text-slate-800">
                                        {calculationResult.schedule.map((row) => (
                                            <tr key={row.monthIndex} className="transition-colors hover:bg-emerald-50/30">
                                                <td className="px-4 py-2 text-center font-bold text-slate-500">{row.monthIndex}</td>
                                                <td className="px-4 py-2 font-bold text-slate-900">
                                                    <span className="rounded-lg border border-emerald-300 bg-emerald-100/80 px-2.5 py-1 text-xs font-bold text-emerald-800">
                                                        {row.label}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-2 text-center font-mono font-bold text-slate-700">{row.dueDate}</td>
                                                <td className="px-4 py-2 text-right font-mono font-bold text-slate-800">${formatMoney(row.principalDue)}</td>
                                                <td className="px-4 py-2 text-right font-mono font-bold text-amber-600">${formatMoney(row.interestDue)}</td>
                                                <td className="bg-emerald-50/20 px-4 py-2 text-right font-mono font-black text-emerald-700">${formatMoney(row.totalDueMonth)}</td>
                                                <td className="px-4 py-2 text-right font-mono text-slate-500">${formatMoney(row.remainingPrincipal)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t-2 border-slate-300 bg-slate-100 font-black text-slate-900">
                                            <td colSpan={3} className="px-4 py-3.5 text-center text-xs font-bold uppercase tracking-wider text-slate-700">
                                                Grand Total ({calculationResult.monthsCount} months)
                                            </td>
                                            <td className="px-4 py-3.5 text-right font-mono text-sm">${formatMoney(calculationResult.principal)}</td>
                                            <td className="px-4 py-3.5 text-right font-mono text-sm text-rose-600">${formatMoney(calculationResult.totalInterest)}</td>
                                            <td className="bg-emerald-100/50 px-4 py-3.5 text-right font-mono text-base text-emerald-800">${formatMoney(calculationResult.totalRepayment)}</td>
                                            <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-500">$0.00</td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>
                    </section>
                )}
            </div>
        </main>
    );
}