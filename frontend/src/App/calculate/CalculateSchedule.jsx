import { useEffect, useRef, useState } from 'react';
import {
    FaCalculator,
    FaCamera,
    FaCopy,
    FaShareAlt,
    FaUndo,
} from 'react-icons/fa';
import {
    MdCalculate,
    MdCheckCircle,
    MdOutlineSchedule,
} from 'react-icons/md';
import { toPng } from 'html-to-image';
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

const createSummaryText = (result) => [
    'CALCULATE SCHEDULE',
    'LOAN DETAILS',
    `Principal: $${formatMoney(result.principal)}`,
    `Interest rate: ${result.ratePercent}%`,
    `Principal installment rate: ${result.principalRatePercent}%`,
    `Duration: ${result.monthsCount} months`,
    `Monthly interest: $${formatMoney(result.monthlyInterestUSD)}`,
    `Monthly payment: $${formatMoney(result.paymentPerMonth)}`,
    '',
    'REPAYMENT SCHEDULE',
    ...result.schedule.flatMap((row) => [
        `${String(row.monthIndex).padStart(2, '0')}. ${row.dueDate}`,
        `Principal: $${formatMoney(row.principalDue)} | Interest: $${formatMoney(row.interestDue)}`,
        `Total: $${formatMoney(row.totalDueMonth)} | Balance: $${formatMoney(row.remainingPrincipal)}`,
    ]),
    `Total interest: $${formatMoney(result.totalInterest)}`,
    `Total repayment: $${formatMoney(result.totalRepayment)}`,
].join('\n');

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
    const [principalInput, setPrincipalInput] = useState('');
    const [rateInput, setRateInput] = useState('1.5%');
    const [principalRateInput, setPrincipalRateInput] = useState('10%');
    const [durationInput, setDurationInput] = useState('');
    const [durationUnit, setDurationUnit] = useState('months');
    const [startDate, setStartDate] = useState(() => formatDateToYMD(new Date()));
    const [calculationResult, setCalculationResult] = useState(null);
    const [copiedText, setCopiedText] = useState(false);
    const [error, setError] = useState('');
    const resultsRef = useRef(null);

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
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is not available');
            await navigator.clipboard.writeText(createSummaryText(calculationResult));
            setCopiedText(true);
            window.setTimeout(() => setCopiedText(false), 2500);
        } catch (copyError) {
            setError(copyError.message || 'Could not copy the calculation summary');
        }
    };

    const handleShareSummary = async () => {
        if (!calculationResult) return;
        if (!navigator.share) {
            setError('Sharing is not available in this browser.');
            return;
        }
        try {
            await navigator.share({
                title: 'Calculate Schedule',
                text: createSummaryText(calculationResult),
            });
        } catch (shareError) {
            if (shareError.name !== 'AbortError') {
                setError(shareError.message || 'Could not share the calculation summary');
            }
        }
    };

    const handleCaptureSchedule = async () => {
        if (!resultsRef.current) {
            setError('The calculation results are not ready to capture.');
            return;
        }
        setError('');
        try {
            if (document.fonts?.ready) await document.fonts.ready;
            const image = await toPng(resultsRef.current, {
                backgroundColor: '#f8fafc',
                cacheBust: true,
                pixelRatio: 2,
            });
            const link = document.createElement('a');
            link.href = image;
            link.download = `payment-schedule-${new Date().toISOString().slice(0, 10)}.png`;
            document.body.appendChild(link);
            link.click();
            link.remove();
        } catch (captureError) {
            setError(captureError.message || 'Could not capture the calculation schedule');
        }
    };

    return (
        <main className="calculate-schedule-root min-w-0 flex-1 overflow-auto bg-slate-50 p-3 sm:p-5">
            <div data-allow-scroll="true" className="mx-auto max-w-[650px] space-y-4">
                <header className="rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-600 px-5 py-4 text-white shadow-lg shadow-emerald-700/15">
                    <h1 className="flex items-center gap-2 text-lg font-extrabold sm:text-xl">
                        <FaCalculator aria-hidden="true" />
                        MDM Calculate
                    </h1>
                    <p className="mt-1 text-xs font-medium text-emerald-50 sm:text-sm">
                        គណនាការប្រាក់ និងកាលវិភាគបង់ប្រាក់
                    </p>
                </header>

                <section className="rounded-[18px] border border-slate-200 bg-white p-[18px] shadow-sm">
                    <form onSubmit={handleCalculate} className="space-y-4">
                        <div className="flex items-center gap-2 border-b border-slate-200 pb-3">
                            <FaCalculator className="text-emerald-600" />
                            <h2 className="text-sm font-extrabold text-slate-900">បញ្ចូលទិន្នន័យគណនា</h2>
                        </div>

                        <div className="grid grid-cols-1 gap-4">
                            <div className="space-y-1.5">
                                <label htmlFor="schedule-principal" className="block text-xs font-bold text-slate-700">
                                    ប្រាក់ដើមកម្ចី <span className="text-rose-500">*</span>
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
                                        placeholder="ឧ. 1000"
                                        required
                                        className="h-[46px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {AMOUNT_PRESETS.map((amount) => (
                                        <button
                                            key={amount}
                                            type="button"
                                            onClick={() => setPrincipalInput(String(amount))}
                                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                                    អត្រាការប្រាក់ <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">%</span>
                                    <input
                                        id="schedule-interest-rate"
                                        type="text"
                                        list="schedule-interest-rate-options"
                                        value={rateInput}
                                        onChange={(event) => setRateInput(event.target.value)}
                                        placeholder="ឧ. 1.5%"
                                        required
                                        className="h-[46px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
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
                                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                                    អត្រាបង់ប្រាក់ដើម <span className="text-rose-500">*</span>
                                </label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 flex items-center pl-3.5 text-sm font-bold text-slate-400">%</span>
                                    <input
                                        id="schedule-principal-rate"
                                        type="text"
                                        list="schedule-principal-rate-options"
                                        value={principalRateInput}
                                        onChange={(event) => setPrincipalRateInput(event.target.value)}
                                        placeholder="ឧ. 25%"
                                        required
                                        className="h-[46px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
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
                                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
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
                                        រយៈពេលកម្ចី <span className="text-rose-500">*</span>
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
                                                {unit === 'months' ? 'ខែ' : 'ថ្ងៃ'}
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
                                        placeholder={durationUnit === 'months' ? 'ឧ. 4' : 'ឧ. 120'}
                                        required
                                        className="h-[46px] w-full rounded-xl border border-slate-200 bg-white py-2.5 pl-8 pr-3.5 text-sm font-bold text-slate-800 shadow-sm outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/15"
                                    />
                                </div>
                                <div className="flex flex-wrap gap-1 pt-1">
                                    {durationUnit === 'months' && DURATION_PRESETS.map((months) => (
                                        <button
                                            key={months}
                                            type="button"
                                            onClick={() => setDurationInput(String(months))}
                                            className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                                durationInput === String(months)
                                                    ? 'border-emerald-600 bg-emerald-600 text-white'
                                                    : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                                            }`}
                                        >
                                            {months} ខែ
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-slate-700">កាលបរិច្ឆេទចាប់ផ្ដើម</label>
                                <CustomDatePicker
                                    value={startDate}
                                    onChange={setStartDate}
                                    valueFormat="iso"
                                    placeholder="DD-MM-YYYY"
                                    ariaLabel="កាលបរិច្ឆេទចាប់ផ្ដើម"
                                />
                                <p className="text-[11px] font-medium text-slate-400">
                                    កាលបរិច្ឆេទបង់ប្រាក់តាមខែ។ រយៈពេលជាថ្ងៃត្រូវបានបម្លែងជា 30 ថ្ងៃក្នុងមួយខែ។
                                </p>
                            </div>
                        </div>

                        <div className={`grid gap-2.5 pt-1 ${canPerform('calculate') ? 'grid-cols-[2fr_1fr]' : 'grid-cols-1'}`}>
                            {canPerform('calculate') && <button
                                type="submit"
                                className="flex h-12 cursor-pointer items-center justify-center gap-2 rounded-[14px] bg-gradient-to-br from-emerald-600 to-emerald-500 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/25 transition active:scale-[0.97]"
                            >
                                <MdCalculate className="text-lg" />
                                គណនា
                            </button>}
                            <button
                                type="button"
                                onClick={handleReset}
                                className="flex h-12 cursor-pointer items-center justify-center gap-1.5 rounded-[14px] border border-slate-200 bg-slate-100 text-xs font-bold text-slate-600 transition active:scale-[0.97]"
                            >
                                <FaUndo className="text-xs text-slate-500" />
                                កំណត់ថ្មី
                            </button>
                        </div>
                        {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
                    </form>
                </section>

                {calculationResult && (
                    <>
                        <section ref={resultsRef} className="space-y-3">
                            <div className="grid grid-cols-2 gap-2.5">
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-slate-200 bg-white p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-slate-500">ប្រាក់ដើមកម្ចី</span>
                                    <strong className="text-base font-black text-slate-900">${formatMoney(calculationResult.principal)}</strong>
                                    <span className="text-[10px] text-slate-400">Principal amount</span>
                                </article>
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-slate-200 bg-white p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-slate-500">អត្រាការប្រាក់</span>
                                    <strong className="text-base font-black text-indigo-600">{calculationResult.ratePercent}%</strong>
                                    <span className="text-[10px] text-slate-400">Rate per month</span>
                                </article>
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-slate-200 bg-white p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-slate-500">ការប្រាក់ថេរក្នុង ១ ខែ</span>
                                    <strong className="text-base font-black text-amber-600">${formatMoney(calculationResult.monthlyInterestUSD)}</strong>
                                    <span className="text-[10px] text-slate-400">
                                        ${formatMoney(calculationResult.principal)} × ({calculationResult.ratePercent}% + {calculationResult.principalRatePercent}%)
                                    </span>
                                </article>
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-emerald-200 bg-emerald-50 p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-emerald-800">ត្រូវបង់ថេរក្នុង ១ ខែ</span>
                                    <strong className="text-base font-black text-emerald-700">${formatMoney(calculationResult.paymentPerMonth)}</strong>
                                    <span className="text-[10px] text-emerald-700/80">Principal + Interest</span>
                                </article>
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-slate-200 bg-white p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-slate-500">សរុបការប្រាក់ទាំងអស់</span>
                                    <strong className="text-base font-black text-rose-600">${formatMoney(calculationResult.totalInterest)}</strong>
                                    <span className="text-[10px] text-slate-400">Total interest</span>
                                </article>
                                <article className="flex flex-col justify-between gap-1 rounded-[14px] border border-indigo-200 bg-indigo-50 p-3 shadow-sm">
                                    <span className="text-[11px] font-bold text-indigo-900">សរុបត្រូវបង់មកវិញ</span>
                                    <strong className="text-base font-black text-indigo-700">${formatMoney(calculationResult.totalRepayment)}</strong>
                                    <span className="text-[10px] text-indigo-700/80">Total repayment</span>
                                </article>
                            </div>

                            <div className="overflow-hidden rounded-[18px] border border-slate-200 bg-white shadow-sm">
                                <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-4 py-3">
                                    <div className="flex items-center gap-2">
                                        <MdOutlineSchedule className="text-xl text-emerald-600" />
                                        <div>
                                            <h3 className="text-sm font-extrabold text-slate-900">កាលវិភាគបង់ប្រាក់</h3>
                                            <p className="text-[10px] font-medium text-slate-500">ចំនួន {calculationResult.monthsCount} ខែ</p>
                                        </div>
                                    </div>
                                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                                        {calculationResult.monthsCount} ខែ
                                    </span>
                                </header>

                                <div className="flex flex-col gap-2 p-3">
                                    {calculationResult.schedule.map((row) => (
                                        <article key={row.monthIndex} className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-extrabold text-emerald-700">
                                                    ខែទី {row.monthIndex}
                                                </span>
                                                <span className="text-[10px] font-bold text-slate-500">ថ្ងៃត្រូវបង់៖ {row.dueDate}</span>
                                            </div>
                                            <div className="grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg bg-slate-50 p-2.5">
                                                <div className="flex flex-col">
                                                    <span className="text-[9px] text-slate-500">ដើមត្រូវបង់</span>
                                                    <strong className="text-xs font-bold text-slate-800">${formatMoney(row.principalDue)}</strong>
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[9px] text-slate-500">ប្រាក់ដើមនៅសល់</span>
                                                    <strong className="text-xs font-bold text-slate-800">${formatMoney(row.remainingPrincipal)}</strong>
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[9px] text-slate-500">ការប្រាក់</span>
                                                    <strong className="text-xs font-bold text-amber-600">${formatMoney(row.interestDue)}</strong>
                                                </div>
                                                <div className="flex flex-col">
                                                    <span className="text-[9px] text-slate-500">សរុបបង់ខែនេះ</span>
                                                    <strong className="text-xs font-extrabold text-emerald-700">${formatMoney(row.totalDueMonth)}</strong>
                                                </div>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </div>
                        </section>

                        <section aria-label="Schedule actions" className="grid grid-cols-3 gap-2">
                            <button
                                type="button"
                                onClick={handleCopySummary}
                                className={`flex h-11 items-center justify-center gap-1.5 rounded-xl border text-[11px] font-extrabold shadow-sm transition active:scale-[0.97] ${
                                    copiedText
                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                        : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                                }`}
                            >
                                {copiedText ? <MdCheckCircle aria-hidden="true" /> : <FaCopy aria-hidden="true" />}
                                {copiedText ? 'បានចម្លង' : 'ចម្លងព័ត៌មាន'}
                            </button>
                            <button
                                type="button"
                                onClick={handleShareSummary}
                                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-extrabold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-[0.97]"
                            >
                                <FaShareAlt aria-hidden="true" />
                                ចែករំលែក
                            </button>
                            <button
                                type="button"
                                onClick={handleCaptureSchedule}
                                className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[11px] font-extrabold text-slate-700 shadow-sm transition hover:bg-slate-50 active:scale-[0.97]"
                            >
                                <FaCamera aria-hidden="true" />
                                ថតកាលវិភាគ
                            </button>
                        </section>
                    </>
                )}
            </div>
        </main>
    );
}