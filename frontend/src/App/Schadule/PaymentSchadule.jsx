import { useEffect, useRef, useState } from 'react';
import { MdArrowBack, MdPrint } from 'react-icons/md';
import { FaCamera } from 'react-icons/fa';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createPortal, flushSync } from 'react-dom';
import { toPng } from 'html-to-image';
import { listContracts } from '../../services/contracts';
import formatContractNumber from '../contract/utils/formatContractNumber';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import ReceiptLink from '../installment/Recipt/components/ReceiptLink';

const DEFAULT_SCHEDULE_ADDRESS = 'អគារលេខ ៣៧៨A ផ្លូវ ១៩២៨ ភូមិកោះអណ្តែត សង្កាត់ទួលសង្កែទី២ ខណ្ឌឫស្សីកែវ រាជធានីភ្នំពេញ';

const createScheduleImage = async () => {
    const node = document.getElementById('cs2-print-area');
    if (!node) throw new Error('Payment schedule is not ready to capture');
    if (document.fonts?.ready) await document.fonts.ready;
    node.classList.add('cs2-capturing');
    try {
        await new Promise((resolve) => window.requestAnimationFrame(resolve));
        return await toPng(node, {
            backgroundColor: '#ffffff',
            cacheBust: true,
            pixelRatio: 2,
        });
    } finally {
        node.classList.remove('cs2-capturing');
    }
};

const formatNumber = (value, minimumFractionDigits = 0) => {
    if (value === null || value === undefined || value === '') return '';
    const number = Number(value);
    return Number.isFinite(number)
        ? number.toLocaleString('km-KH', { minimumFractionDigits, maximumFractionDigits: 2 })
        : '';
};

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const formatDate = (value) => {
    if (!value) return '';
    const text = String(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : text;
};

const formatDateWithWeekday = (value) => {
    if (!value) return '—';
    const text = String(value);
    const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return text;
    const [, year, month, day] = match;
    const date = new Date(`${year}-${month}-${day}T00:00:00`);
    if (Number.isNaN(date.getTime())) return text;
    const weekdays = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
    return `${day}-${month}-${year} ${weekdays[date.getDay()]}`;
};

const getScheduleRows = (contract) => {
    const schedule = contract.paymentSchedule;
    const configuredPenaltyAmount = Number(contract.dailyPenaltyAmount ?? 1);
    const dailyPenaltyAmount = Number.isFinite(configuredPenaltyAmount) && configuredPenaltyAmount >= 0
        ? configuredPenaltyAmount
        : 1;
    const loanAmount = Number(schedule.amount ?? contract.disbursement?.amount) || 0;
    let principalPaid = 0;

    return (Array.isArray(schedule.rows) ? schedule.rows : []).map((row, index) => {
        const principal = Number(row.principal) || 0;
        const interest = Number(row.interest) || 0;
        const penalty = row.penaltyDays == null
            ? Number(row.penalty) || 0
            : roundMoney((Number(row.penaltyDays) || 0) * dailyPenaltyAmount);
        const amountDue = row.amountDue == null ? principal + interest : Number(row.amountDue);
        const otherDue = (Array.isArray(row.otherCharges) ? row.otherCharges : [])
            .reduce((total, charge) => total + (Number(charge.amount) || 0), 0);
        principalPaid = roundMoney(principalPaid + principal);

        return {
            no: row.month || index + 1,
            dueDate: row.dueDate,
            totalDueMonth: roundMoney(amountDue + penalty + otherDue),
            interest,
            remainingBalance: roundMoney(Math.max(0, loanAmount - principalPaid)),
        };
    });
};

export default function PaymentSchadule() {
    const canPerform = usePageActionPermissions('/contract/activate/payment_schedule/:contractId');
    const { contractId } = useParams();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const isInstallmentSource = searchParams.get('source') === 'installment';
    const requestedMonth = Number(searchParams.get('month'));
    const highlightMonth = isInstallmentSource && Number.isInteger(requestedMonth) && requestedMonth > 0
        ? requestedMonth
        : null;
    const [contract, setContract] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [printImage, setPrintImage] = useState('');
    const [screenshotMessage, setScreenshotMessage] = useState('');
    const [isCapturing, setIsCapturing] = useState(false);
    const printInProgress = useRef(false);

    useEffect(() => {
        let isCurrent = true;
        setLoading(true);
        setError('');

        listContracts('all')
            .then((contracts) => {
                const found = contracts.find((item) => String(item._id) === contractId);
                if (!found?.paymentSchedule) {
                    throw new Error('Payment schedule was not found for this contract');
                }
                if (isCurrent) setContract(found);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message || 'Could not load payment schedule');
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });

        return () => {
            isCurrent = false;
        };
    }, [contractId]);

    useEffect(() => {
        const handleAfterPrint = () => {
            printInProgress.current = false;
        };
        window.addEventListener('afterprint', handleAfterPrint);
        return () => window.removeEventListener('afterprint', handleAfterPrint);
    }, []);

    const printSchedule = async () => {
        if (isCapturing || printInProgress.current) return;
        setScreenshotMessage('');
        printInProgress.current = true;
        setIsCapturing(true);
        try {
            if (!printImage) {
                const image = await createScheduleImage();
                flushSync(() => setPrintImage(image));
            }
            window.requestAnimationFrame(() => window.print());
        } catch (captureError) {
            printInProgress.current = false;
            setScreenshotMessage(captureError.message || 'Could not prepare the schedule for printing');
        } finally {
            setIsCapturing(false);
        }
    };

    const screenshotAndCopy = async () => {
        if (isCapturing || printInProgress.current) return;
        setScreenshotMessage('');
        setIsCapturing(true);
        try {
            const image = await createScheduleImage();
            setPrintImage(image);
            if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
                throw new Error('Clipboard image copy is not supported in this browser or connection');
            }
            const blob = await (await fetch(image)).blob();
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            setScreenshotMessage('Screenshot copied to clipboard. Printing will use this same image.');
        } catch (captureError) {
            setScreenshotMessage(captureError.message || 'Could not capture or copy the schedule');
        } finally {
            setIsCapturing(false);
        }
    };

    return (
        <>
            <main className="payment-schedule-page flex-1 min-w-0 overflow-auto bg-gray-50 p-4 sm:p-6">
                <div lang="km" data-allow-scroll="true" className="calculate-schedule-root mx-auto max-w-7xl bg-white p-2">
                    <style>{`
                    .cs2-print-image {
                        display: none;
                    }
                    #cs2-print-root {
                        display: none;
                    }
                    #cs2-print-area.cs2-capturing {
                        overflow: visible !important;
                        scrollbar-width: none !important;
                    }
                    #cs2-print-area.cs2-capturing .overflow-x-auto,
                    #cs2-print-area.cs2-capturing [class*="overflow-x-auto"] {
                        overflow: visible !important;
                        scrollbar-width: none !important;
                    }
                    #cs2-print-area.cs2-capturing::-webkit-scrollbar,
                    #cs2-print-area.cs2-capturing *::-webkit-scrollbar {
                        display: none !important;
                        width: 0 !important;
                        height: 0 !important;
                    }
                    @page {
                        size: A4 landscape;
                        margin: 8mm;
                    }
                    @media print {
                        html, body {
                            width: 100% !important;
                            height: auto !important;
                            min-height: 100% !important;
                            max-height: none !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            background: #ffffff !important;
                            color: #000000 !important;
                            overflow: visible !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        body * {
                            visibility: hidden !important;
                        }
                        #cs2-print-area,
                        #cs2-print-area * {
                            visibility: visible !important;
                        }
                        .no-print,
                        .no-print *,
                        header,
                        aside,
                        nav {
                            display: none !important;
                            height: 0 !important;
                            min-height: 0 !important;
                            max-height: 0 !important;
                            margin: 0 !important;
                            padding: 0 !important;
                            visibility: hidden !important;
                            overflow: hidden !important;
                        }
                        #root,
                        #root > div,
                        #root > .flex,
                        main,
                        .payment-schedule-page,
                        .calculate-schedule-root,
                        .max-w-7xl,
                        .space-y-6 {
                            margin: 0 !important;
                            padding: 0 !important;
                            height: auto !important;
                            max-height: none !important;
                            min-height: 0 !important;
                            width: 100% !important;
                            max-width: 100% !important;
                            display: block !important;
                            position: static !important;
                            overflow: visible !important;
                            background: transparent !important;
                            box-shadow: none !important;
                            border: none !important;
                        }
                        #root > header,
                        #root > .flex > :not(.payment-schedule-page) {
                            display: none !important;
                        }
                        #cs2-print-area {
                            display: flex !important;
                            flex-direction: column !important;
                            justify-content: center !important;
                            position: relative !important;
                            width: 100% !important;
                            max-width: 281mm !important;
                            min-height: 194mm !important;
                            margin-right: auto !important;
                            margin-left: auto !important;
                            box-sizing: border-box !important;
                            padding: 0 !important;
                            box-shadow: none !important;
                            border: none !important;
                            background: #ffffff !important;
                            overflow: visible !important;
                            page-break-inside: auto !important;
                            break-inside: auto !important;
                        }
                        #cs2-print-area > * {
                            flex-shrink: 0 !important;
                        }
                        #cs2-print-area > :not(.cs2-print-image) {
                            display: none !important;
                            visibility: hidden !important;
                        }
                        #cs2-print-area .cs2-print-image {
                            display: block !important;
                            width: 100% !important;
                            max-width: 281mm !important;
                            max-height: 194mm !important;
                            height: auto !important;
                            margin: auto !important;
                            object-fit: contain !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        #cs2-print-area div.overflow-x-auto,
                        #cs2-print-area div[class*="overflow-x-auto"] {
                            min-height: auto !important;
                            padding-bottom: 0 !important;
                            overflow: visible !important;
                            display: block !important;
                        }
                        #cs2-print-area table {
                            width: 100% !important;
                            border-collapse: collapse !important;
                            margin: 0 auto !important;
                            page-break-inside: auto !important;
                            break-inside: auto !important;
                        }
                        #cs2-print-area tr {
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
                        }
                        #cs2-print-area table th,
                        #cs2-print-area table td {
                            border: 1px solid #000000 !important;
                            color: #000000 !important;
                            vertical-align: middle !important;
                            -webkit-print-color-adjust: exact !important;
                            print-color-adjust: exact !important;
                        }
                        #cs2-print-area table td.cs2-highlighted-row {
                            border-top: 3px solid #dc2626 !important;
                            border-bottom: 3px solid #dc2626 !important;
                        }
                        #cs2-print-area table td.cs2-highlight-left {
                            border-left: 3px solid #dc2626 !important;
                        }
                        #cs2-print-area table td.cs2-highlight-right {
                            border-right: 3px solid #dc2626 !important;
                        }
                        #cs2-print-area table th > span,
                        #cs2-print-area table td > .cs2-cell-text {
                            position: relative !important;
                            top: -2px !important;
                        }
                        #cs2-print-area .cs2-meta-grid {
                            display: grid !important;
                            grid-template-columns: 1fr 1fr !important;
                            width: 100% !important;
                            column-gap: 32px !important;
                        }
                        #cs2-print-area .cs2-meta-row {
                            display: flex !important;
                            justify-content: space-between !important;
                            align-items: center !important;
                            width: 100% !important;
                        }
                        #cs2-print-area .cs2-page-margin {
                            padding-left: 150px !important;
                            padding-right: 150px !important;
                        }
                        #cs2-print-area .cs2-signature-grid {
                            display: grid !important;
                            grid-template-columns: 1fr 1fr !important;
                            width: 100% !important;
                            column-gap: 32px !important;
                            text-align: center !important;
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
                        }
                        #cs2-print-area .cs2-signature-col {
                            display: flex !important;
                            flex-direction: column !important;
                            align-items: center !important;
                            justify-content: center !important;
                            text-align: center !important;
                            width: 100% !important;
                        }
                        #cs2-print-area .cs2-signature-line {
                            width: 180px !important;
                            margin: 48px auto 0 auto !important;
                        }
                        #cs2-print-area .cs2-address-footer {
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
                        }
                        html body > #root {
                            display: none !important;
                        }
                        html body > #cs2-print-root {
                            display: flex !important;
                            visibility: visible !important;
                            position: fixed !important;
                            inset: 0 !important;
                            width: 100% !important;
                            height: 100% !important;
                            align-items: center !important;
                            justify-content: center !important;
                            overflow: hidden !important;
                            page-break-inside: avoid !important;
                            break-inside: avoid !important;
                        }
                        #cs2-print-root,
                        #cs2-print-root * {
                            visibility: visible !important;
                        }
                        #cs2-print-root img {
                            display: block !important;
                            width: 281mm !important;
                            height: 194mm !important;
                            max-width: 100% !important;
                            max-height: 100% !important;
                            object-fit: contain !important;
                        }
                    }
                    #cs2-print-area .cs2-page-margin {
                        padding-left: 150px;
                        padding-right: 150px;
                    }
                    #cs2-print-area .cs2-signature-line {
                        margin: 64px auto 0 auto;
                    }
                    @media (max-width: 768px) {
                        #cs2-print-area .cs2-page-margin {
                            padding-left: 16px;
                            padding-right: 16px;
                        }
                    }
                `}</style>

                    <div className="no-print flex flex-col gap-4 rounded-[5px] bg-white shadow-xs sm:flex-row sm:items-center sm:justify-between">
                        <div className="no-print flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => navigate(isInstallmentSource
                                    ? '/installment/installment/installment_list'
                                    : '/contract/activate/activate_list')}
                                className="flex cursor-pointer items-center gap-2 rounded-[5px] border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600 transition-all hover:bg-slate-100 sm:text-sm"
                            >
                                <MdArrowBack /> ត្រឡប់ក្រោយ
                            </button>
                            {canPerform('print') && <button
                                type="button"
                                onClick={printSchedule}
                                disabled={!contract || loading || Boolean(error) || isCapturing}
                                className="flex cursor-pointer items-center gap-2 rounded-[5px] bg-green-800 px-4 py-2.5 text-xs text-white shadow-md transition-all hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                            >
                                <MdPrint /> បោះពុម្ព
                            </button>}
                            {canPerform('export') && <button
                                type="button"
                                onClick={screenshotAndCopy}
                                disabled={!contract || loading || Boolean(error) || isCapturing}
                                className="flex cursor-pointer items-center gap-2 rounded-[5px] bg-blue-800 px-4 py-2.5 text-xs text-white shadow-md transition-all hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
                            >
                                <FaCamera /> Screenshot &amp; Copy
                            </button>}
                        </div>
                        {screenshotMessage && (
                            <p role="status" className="text-xs text-slate-600">{screenshotMessage}</p>
                        )}
                    </div>

                    {loading && <p className="no-print rounded-[5px] border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">កំពុងទាញយកកាលវិភាគ...</p>}
                    {!loading && error && <p role="alert" className="no-print rounded-[5px] border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700">{error}</p>}
                    {!loading && !error && contract && (
                        <>
                            <PaymentScheduleDocument
                                contract={contract}
                                highlightMonth={highlightMonth}
                            />
                            {Array.isArray(contract.redemption?.otherPayments) && contract.redemption.otherPayments.length > 0 && (
                                <section aria-label="Unenrole System Fee payments" className="mt-5 rounded border border-gray-200 bg-white p-4">
                                    <h2 className="mb-3 text-sm font-semibold text-gray-800">Unenrole System Fee Payments</h2>
                                    <div className="overflow-x-auto">
                                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                                            <thead className="bg-slate-50 text-slate-700">
                                                <tr>
                                                    <th className="px-3 py-2">Date</th>
                                                    <th className="px-3 py-2 text-right">System Fee</th>
                                                    <th className="px-3 py-2">Reason</th>
                                                    <th className="px-3 py-2">OR.Receipt</th>
                                                    <th className="px-3 py-2">Confirm Unenrole By</th>
                                                    <th className="px-3 py-2 text-center">Status</th>
                                                </tr>
                                            </thead>
                                            <tbody className="divide-y divide-slate-100">
                                                {contract.redemption.otherPayments.map((payment) => (
                                                    <tr key={payment.paymentId || payment.orReceipt}>
                                                        <td className="px-3 py-2">{formatDate(payment.date || payment.recordedAt)}</td>
                                                        <td className="px-3 py-2 text-right">{formatNumber(payment.otherAmount ?? payment.paymentAmount, 2)}</td>
                                                        <td className="max-w-md whitespace-normal px-3 py-2">{payment.otherReason || '—'}</td>
                                                        <td className="px-3 py-2"><ReceiptLink type="or" contractId={contract._id} receipt={payment.orReceipt} /></td>
                                                        <td className="px-3 py-2">{payment.confirmedUnenroledBy || '—'}</td>
                                                        <td className="px-3 py-2 text-center">
                                                            <span className={`rounded-full px-2 py-1 text-[10px] font-semibold text-white ${
                                                                payment.status === 'Paid' ? 'bg-green-600' : payment.status === 'Rejected' ? 'bg-red-600' : 'bg-amber-500'
                                                            }`}>
                                                                {payment.status === 'Paid' ? 'Checked' : payment.status === 'Rejected' ? 'Rejected' : 'Pending Check'}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </section>
                            )}
                        </>
                    )}
                </div>
            </main>
            {printImage && createPortal(
                <div id="cs2-print-root">
                    <img src={printImage} alt="Payment schedule print image" />
                </div>,
                document.body,
            )}
        </>
    );
}

function PaymentScheduleDocument({ contract, highlightMonth }) {
    const data = contract.data || {};
    const savedSchedule = contract.paymentSchedule;
    const amount = Number(savedSchedule.amount ?? contract.disbursement?.amount);
    const rows = getScheduleRows(contract);
    const periodInterest = rows[0]?.interest ?? 0;
    const termPeriods = savedSchedule.termPeriods || savedSchedule.termMonths || rows.length;
    const frequencyCode = savedSchedule.frequencyCode || data.frequencyCode || 'Month';
    const assetName = data.product
        || data.deviceModel
        || [data.brand, data.subBrand].filter(Boolean).join(' / ')
        || '—';
    const scheduleAddress = data.scheduleAddress || data.companyAddress || DEFAULT_SCHEDULE_ADDRESS;

    return (
        <div
            id="cs2-print-area"
            className="mx-auto w-full overflow-hidden bg-white"
            style={{ fontFamily: "'Noto Serif Khmer', 'Khmer OS Battambang', serif" }}
        >
            <div className="px-8 pt-8 text-center">
                <p className="text-sm tracking-widest text-slate-700" style={{ fontFamily: 'moul' }}>
                    ព្រះរាជាណាចក្រកម្ពុជា
                </p>
                <p className="text-sm tracking-widest text-slate-700" style={{ fontFamily: 'moul' }}>
                    ជាតិ សាសនា ព្រះមហាក្សត្រ
                </p>
                <p className="text-[18px] tracking-widest text-slate-700">
                    {'\u{1F65C}'}{'\u{1F65C}'}{'\u{1F66A}'}{'\u{1F65E}'}{'\u{1F65E}'}
                </p>
                <div className="my-2 flex justify-center">
                    <div className="h-0.5 w-32 rounded" />
                </div>
                <h4 className="mt-2 text-[14px] text-[#2750F5]" style={{ fontFamily: 'moul' }}>
                    កាលវិភាគសងប្រាក់
                </h4>
            </div>

            <div className="cs2-meta-grid cs2-page-margin grid w-full grid-cols-2 gap-x-12 gap-y-2 py-4 text-xs">
                <div className="w-full space-y-2">
                    <MetaRow label="ថ្ងៃខែឆ្នាំដាក់បញ្ចាំ៖" value={formatDate(contract.disbursement?.date || savedSchedule.firstDueDate)} />
                    <MetaRow label="ចំនួនទឹកប្រាក់បញ្ចាំ៖" value={`${formatNumber(amount)} USD`} />
                    <MetaRow label="រយៈពេល (ចំនួនកាលបង់)៖" value={`${termPeriods} ${frequencyCode}${termPeriods === 1 ? '' : 's'}`} />
                    <MetaRow label="ការប្រាក់ និងសេវាជួលក្នុងមួយកាលបង់៖" value={`${formatNumber(periodInterest, 1)} $`} />
                </div>
                <div className="w-full space-y-2">
                    <MetaRow label="ឈ្មោះអតិថិជន៖" value={data.nameKh || data.nameEn || '—'} />
                    <MetaRow label="ប្រភេទទ្រព្យបញ្ចាំ៖" value={assetName} />
                    <MetaRow label="លេខកិច្ចសន្យា៖" value={formatContractNumber(contract.contractNumber)} />
                </div>
            </div>

            <div className="cs2-page-margin overflow-x-auto">
                <table className="w-full border-collapse border border-black text-xs sm:text-sm">
                    <thead>
                        <tr className="border border-black">
                            <PrintHeader><span className="text-[13px] text-black">លើកទី</span></PrintHeader>
                            <PrintHeader><span className="text-[13px] text-black">ថ្ងៃបង់ប្រាក់</span></PrintHeader>
                            <PrintHeader><span className="text-[13px] text-black">ទឹកប្រាក់ត្រូវបង់សរុប</span></PrintHeader>
                            <PrintHeader><span className="text-[13px] text-black">ការប្រាក់ត្រូវបង់</span></PrintHeader>
                            <PrintHeader><span className="text-[13px] text-black">សមតុល្យនៅសល់</span></PrintHeader>
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => {
                            const highlighted = Number(row.no) === highlightMonth;
                            const borderStyle = (side) => highlighted
                                ? {
                                    borderTop: '3px solid #dc2626',
                                    borderBottom: '3px solid #dc2626',
                                    ...(side === 'left' ? { borderLeft: '3px solid #dc2626' } : {}),
                                    ...(side === 'right' ? { borderRight: '3px solid #dc2626' } : {}),
                                }
                                : undefined;
                            const highlightClass = highlighted ? 'cs2-highlighted-row' : '';
                            return (
                                <tr key={row.no} className="break-inside-avoid text-center">
                                    <PrintCell className={`px-3 ${highlightClass} ${highlighted ? 'cs2-highlight-left' : ''}`} style={borderStyle('left')}><span className="cs2-cell-text">{row.no}</span></PrintCell>
                                    <PrintCell className={`px-4 py-1 text-left ${highlightClass}`} style={borderStyle()}><span className="cs2-cell-text">{formatDateWithWeekday(row.dueDate)}</span></PrintCell>
                                    <PrintCell className={`px-4 ${highlightClass}`} style={borderStyle()}><span className="cs2-cell-text">{formatNumber(row.totalDueMonth, 1)}</span></PrintCell>
                                    <PrintCell className={`px-4 ${highlightClass}`} style={borderStyle()}><span className="cs2-cell-text">{formatNumber(row.interest, 1)}</span></PrintCell>
                                    <PrintCell className={`px-3 ${highlightClass} ${highlighted ? 'cs2-highlight-right' : ''}`} style={borderStyle('right')}><span className="cs2-cell-text">{formatNumber(row.remainingBalance)}</span></PrintCell>
                                </tr>
                            );
                        })}
                        {rows.length === 0 && (
                            <tr><td colSpan={5} className="border border-black p-4 text-center text-red-700">No payment schedule rows are available.</td></tr>
                        )}
                    </tbody>
                </table>
                <p className="mt-4 text-left text-[12px] font-bold">
                    <span className="text-red-900">ចំណាំ៖</span> ករណីអតិថិជនបានបង់ការប្រាក់រួចហើយ មិនអាចដកប្រាក់វិញបានទេ (ដោយគ្មានលក្ខខណ្ឌ)។
                </p>
            </div>

            <div className="cs2-signature-grid mt-6 grid w-full grid-cols-2 gap-12 pb-1 text-xs text-slate-800">
                <div className="cs2-signature-col flex w-full flex-col items-center justify-center text-center">
                    <p className="w-full text-center text-[13px] font-bold text-slate-800" style={{ fontFamily: 'moul' }}></p>
                    <div className="cs2-signature-line mt-16 mx-auto w-45" />
                </div>
                <div className="cs2-signature-col flex w-full flex-col items-center justify-center text-center">
                    <p className="w-full text-center text-[13px] font-bold text-blue-500">ឈ្មោះអតិថិជន</p>
                    <div className="cs2-signature-line mt-16 mx-auto w-45 text-blue-500 font-bold">{data.nameKh || data.nameEn || '—'}</div>
                </div>
            </div>

            <div className="cs2-address-footer mt-6 cs2-page-margin pt-8 pb-4 text-center text-[12px]" style={{ fontFamily: 'khmer' }}>
                {/* អាសយដ្ឋាន៖ {scheduleAddress} */}
            </div>
        </div>
    );
}

function MetaRow({ label, value }) {
    return (
        <div className="cs2-meta-row flex w-full items-center justify-between">
            <span className="whitespace-nowrap text-[13px] text-slate-800">{label}</span>
            <span className="text-right text-[13px] font-bold text-blue-500">{value || '—'}</span>
        </div>
    );
}

function PrintHeader({ children }) {
    return <th className="border border-black px-4 py-1 text-[11px]">{children}</th>;
}

function PrintCell({ children, className = '', style }) {
    return <td className={`border border-black text-slate-900 ${className}`} style={style}>{children}</td>;
}