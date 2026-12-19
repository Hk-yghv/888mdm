import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaDollarSign } from 'react-icons/fa';
import { MdAdd, MdClose } from 'react-icons/md';
import { getNextOrReceiptNumber } from '../../../../services/contracts';
import { listProductSettings } from '../../../../services/productSettings';
import formatContractNumber from '../../../contract/utils/formatContractNumber';
import formatDateTime from '../../../contract/utils/formatDateTime';
import CustomDatePicker from '../../../contract/applicent/components/create_contract/CustomDatePicker';
import CustomTimePicker from '../../../contract/approve/components/CustomTimePicker';
import CustomSelect from '../../../contract/applicent/components/create_contract/CustomSelect';
import NameSelect from '../../../settings/Name/components/NameSelect';
import ReceiptLink from '../../Recipt/components/ReceiptLink';
import { getAutoWaive, getDateDayNumber, getOtherChargesTotal } from '../repaymentScheduleUtils';

const DEFAULT_ACCOUNTS = {
    'ABA Bank': '001 234 567 (MDM HQ)',
    'ACLEDA Bank': '010 888 999 (MDM HQ)',
    'Canadia Bank': '002 333 444 (MDM HQ)',
    'Wing Bank': '012 555 777 (MDM HQ)',
    'Sathapana Bank': '098 111 222 (MDM HQ)',
    Cash: 'Cash Drawer (បេឡាសាច់ប្រាក់)',
};

const DEFAULT_TO_ACCOUNT = 'ROEURN SREYLEN (008546023)';

const formatMoney = (value) => {
    const number = Number(value);
    return Number.isFinite(number)
        ? `$${number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
};

const getCambodiaDate = () => {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.day}-${values.month}-${values.year}`;
};

const getCambodiaTime = () => new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Phnom_Penh',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
}).format(new Date());

const toIsoDate = (value) => {
    const match = String(value || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

const getLatestPayment = (row) => {
    const payments = Array.isArray(row.payments) ? row.payments : [];
    return payments.filter((payment) => payment.status !== 'Rejected' && payment.kind !== 'penalty').pop() || null;
};

function InstallmentStatus({ value }) {
    const color = value === 'Paid' || value === 'Paid off'
        ? 'bg-green-500'
        : value === 'Overdue'
            ? 'bg-red-500'
            : value === 'Pending Paid'
                ? 'bg-amber-500'
                : value === 'Due Today'
                    ? 'bg-orange-500'
                    : 'bg-blue-600';
    return <span className={`block w-fit rounded-full px-2 py-1 text-[10px] font-bold text-white ${color}`}>{value}</span>;
}

export default function RepaymentSchedule({
    contract,
    installments,
    initialMonth,
    initialMode,
    onClose,
    onSubmitPayment,
    onSubmitPayoff,
    onSubmitPenalty,
    onSubmitMore,
    onWaivePenalty,
    onRequestRedeem,
    onRequestRenew,
}) {
    const [activeForm, setActiveForm] = useState(() => {
        const selected = installments.find((item) => item.installment === initialMonth);
        return initialMode === 'penalty' && selected
            ? { type: 'penalty', month: initialMonth }
            : null;
    });
    const [orReceipt, setOrReceipt] = useState('');
    const [receiptLoading, setReceiptLoading] = useState(false);
    const [paymentMethods2, setPaymentMethods2] = useState([]);
    const [paymentMethods2Loading, setPaymentMethods2Loading] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState('');
    const [fromAccount, setFromAccount] = useState('');
    const [toAccount, setToAccount] = useState('');
    const selectedPaymentMethod2Setting = paymentMethods2.find((setting) => setting.name === paymentMethod);
    const showAccountFields = selectedPaymentMethod2Setting ? selectedPaymentMethod2Setting.showAccounts !== false : true;
    const [remark, setRemark] = useState('');
    const [comment, setComment] = useState('');
    const [isPenaltyCommentOptionsOpen, setIsPenaltyCommentOptionsOpen] = useState(false);
    const [submittedBy, setSubmittedBy] = useState('');
    const [penaltyAmount, setPenaltyAmount] = useState('');
    const [penaltyReference, setPenaltyReference] = useState('');
    const [moreAmount, setMoreAmount] = useState('');
    const [moreReason, setMoreReason] = useState('');
    const [redeemedBy, setRedeemedBy] = useState('');
    const [redemptionType, setRedemptionType] = useState('Redeem');
    const [waiveDays, setWaiveDays] = useState('1');
    const [paymentDate, setPaymentDate] = useState(getCambodiaDate());
    const [paymentTime, setPaymentTime] = useState(getCambodiaTime());
    const [confirming, setConfirming] = useState(false);
    const [saving, setSaving] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const [error, setError] = useState('');
    const [openActionMonth, setOpenActionMonth] = useState(null);
    const [openMoreMonth, setOpenMoreMonth] = useState(null);
    const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0 });
    const dropdownRef = useRef(null);
    const [isRedeemConfirmOpen, setIsRedeemConfirmOpen] = useState(false);
    const [isPenaltySubmitModalOpen, setIsPenaltySubmitModalOpen] = useState(false);
    const [penaltySubmitClosing, setPenaltySubmitClosing] = useState(false);

    const schedule = contract.paymentSchedule;
    const data = contract.data || {};
    const customerName = data.nameEn || data.nameKh || '—';
    const selectedInstallment = installments.find((item) => item.installment === activeForm?.month);
    const penaltyHistory = installments.flatMap((item) => (item.row.payments || [])
        .filter((payment) => payment.kind === 'penalty' && payment.status !== 'Rejected')
        .map((payment) => ({ ...payment, installment: item.installment })))
        .sort((left, right) => new Date(right.recordedAt || right.date) - new Date(left.recordedAt || left.date));
    const periodInterest = Number(schedule.rows?.[0]?.interest);
    const periodPrincipal = Number(schedule.rows?.[0]?.principal);
    const loanAmount = Number(schedule.amount);
    const interestRate = schedule.interestRate ?? data.interestRate;
    const principalRate = schedule.principalInstallmentRate ?? data.principal;
    const termPeriods = schedule.termPeriods || schedule.termMonths || schedule.rows?.length || 0;
    const frequencyCode = schedule.frequencyCode || data.frequencyCode || 'Month';
    const waivedDaysNumber = Number(waiveDays);
    const adjustedPenaltyAmount = selectedInstallment
        ? Math.round((Math.max(0, selectedInstallment.penaltyDays - (Number.isInteger(waivedDaysNumber) ? waivedDaysNumber : 0))
            * selectedInstallment.dailyPenaltyAmount + Number.EPSILON) * 100) / 100
        : 0;
    const adjustedPenaltyDays = selectedInstallment
        ? Math.max(0, selectedInstallment.penaltyDays - (Number.isInteger(waivedDaysNumber) ? waivedDaysNumber : 0))
        : 0;

    const paidOffMonth = useMemo(() => {
        const months = installments.flatMap((item) => (item.row.payments || [])
            .filter((payment) => (
                payment.kind === 'payoff'
                && (payment.status === 'Paid' || payment.status === 'Paid off')
            ))
            .flatMap((payment) => {
                const allocatedMonths = Array.isArray(payment.allocations)
                    ? payment.allocations.map((allocation) => Number(allocation.month)).filter(Number.isFinite)
                    : [];
                return allocatedMonths.length ? allocatedMonths : [Number(item.installment)];
            }));
        return months.length ? Math.min(...months) : null;
    }, [installments]);

    const tableRows = useMemo(() => installments.map((item) => {
        const latestPayment = getLatestPayment(item.row);
        const autoWaive = getAutoWaive(latestPayment, item.dailyPenaltyAmount, item.row.dueDate);
        const isConfirmedPayoff = latestPayment?.kind === 'payoff'
            && (latestPayment.status === 'Paid' || latestPayment.status === 'Paid off');
        const pending = (item.row.payments || []).some((payment) => payment.status === 'Pending Paid');
        const isPaidOffRemainder = paidOffMonth !== null && item.installment > paidOffMonth;
        const dueDay = getDateDayNumber(item.row.dueDate);
        const payoffDay = getDateDayNumber(latestPayment?.date);
        const lateDaysAtPayoff = isConfirmedPayoff && dueDay !== null && payoffDay !== null
            ? Math.max(0, payoffDay - dueDay)
            : item.lateDays;
        const penaltyDaysAtPayoff = Math.max(
            Number(item.row.penaltyDays) || 0,
            lateDaysAtPayoff - (Number(item.row.penaltyWaivedDays) || 0),
        );
        const payoffPenalty = Math.round((
            Math.max(0, penaltyDaysAtPayoff) * item.dailyPenaltyAmount + Number.EPSILON
        ) * 100) / 100;
        let status;
        if (isPaidOffRemainder) {
            status = '';
        } else if (isConfirmedPayoff) {
            status = 'Paid off';
        } else if (pending) {
            status = 'Pending Paid';
        } else if (item.remainingDue <= 0.005) {
            status = 'Paid';
        } else if (item.lateDays > 0) {
            status = 'Overdue';
        } else if (item.daysFromDue === 0) {
            status = 'Due Today';
        } else {
            status = 'Upcoming';
        }
        return {
            ...item,
            latestPayment,
            autoWaive,
            pending,
            status,
            isPaidOffRemainder,
            lateDays: isConfirmedPayoff ? lateDaysAtPayoff : item.lateDays,
            penalty: isConfirmedPayoff ? payoffPenalty : item.penalty,
            otherDue: getOtherChargesTotal(item.row),
            totalDue: isConfirmedPayoff
                ? Math.round((item.principal + item.interest + payoffPenalty + getOtherChargesTotal(item.row) + Number.EPSILON) * 100) / 100
                : item.totalDue,
        };
    }), [installments, paidOffMonth]);
    const nextUnpaidInstallment = tableRows.find((item) => item.remainingDue > 0.005);
    const payoffAmount = tableRows.reduce((total, item) => total + item.remainingDue, 0);
    const canRequestRedeem = contract.status === 'activated'
        && tableRows.length > 0
        && !tableRows.some((item) => item.pending)
        && tableRows.every((item) => item.remainingDue <= 0.005);

    useEffect(() => {
        let isCurrent = true;
        setPaymentMethods2Loading(true);
        listProductSettings('Payment Method 2')
            .then((settings) => {
                if (!isCurrent) return;
                setPaymentMethods2(settings);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message || 'Could not load Payment Method 2 settings');
            })
            .finally(() => {
                if (isCurrent) setPaymentMethods2Loading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    useEffect(() => {
        if (!['payment', 'payoff', 'penalty'].includes(activeForm?.type)) return undefined;
        let isCurrent = true;
        setReceiptLoading(true);
        setError('');
        getNextOrReceiptNumber(contract?._id, paymentDate)
            .then((receipt) => {
                if (isCurrent) setOrReceipt(receipt);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message || 'Could not generate OR.Receipt');
            })
            .finally(() => {
                if (isCurrent) setReceiptLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [activeForm?.type, activeForm?.month, contract?._id, paymentDate]);

    const handleRequestClose = useCallback(() => {
        if (saving || isClosing) return;
        setIsClosing(true);
        window.setTimeout(() => {
            onClose();
        }, 180);
    }, [saving, isClosing, onClose]);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !saving) handleRequestClose();
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [handleRequestClose, saving]);

    // Close dropdown when clicking outside
    useEffect(() => {
        if (!openActionMonth) return undefined;
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setOpenActionMonth(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [openActionMonth]);

    const openActionDropdown = useCallback((event, installment) => {
        const rect = event.currentTarget.getBoundingClientRect();
        const dropdownWidth = 128; // min-w-32 = 8rem = 128px
        const spaceBelow = window.innerHeight - rect.bottom;
        const dropdownHeight = 72; // approx 2 items × 36px
        const top = spaceBelow >= dropdownHeight
            ? rect.bottom + 4
            : rect.top - dropdownHeight - 4;
        const left = Math.min(rect.right - dropdownWidth, window.innerWidth - dropdownWidth - 8);
        setDropdownPos({ top, left });
        setOpenActionMonth((month) => month === installment ? null : installment);
    }, []);

    const applyPaymentMethodSelection = useCallback((methodName) => {
        const setting = paymentMethods2.find((row) => row.name === methodName);
        const shouldShow = setting ? setting.showAccounts !== false : true;
        setPaymentMethod(methodName);
        setFromAccount(shouldShow ? (DEFAULT_ACCOUNTS[methodName] || '') : '');
        setToAccount(shouldShow ? DEFAULT_TO_ACCOUNT : '');
    }, [paymentMethods2]);

    const openPaymentForm = (item) => {
        setActiveForm({ type: 'payment', month: item.installment });
        setOpenActionMonth(null);
        setOrReceipt('');
        setPaymentMethod('');
        setFromAccount('');
        setToAccount('');
        setRemark('');
        setComment('');
        setSubmittedBy('');
        setPaymentDate(getCambodiaDate());
        setPaymentTime(getCambodiaTime());
        setConfirming(false);
        setError('');
    };

    const openPayoffForm = () => {
        setActiveForm({ type: 'payoff', month: nextUnpaidInstallment?.installment });
        setOpenActionMonth(null);
        setOrReceipt('');
        setPaymentMethod('');
        setFromAccount('');
        setToAccount('');
        setRemark('');
        setComment('');
        setSubmittedBy('');
        setPaymentDate(getCambodiaDate());
        setPaymentTime(getCambodiaTime());
        setConfirming(false);
        setError('');
    };

    const openWaiveForm = (item) => {
        setActiveForm({ type: 'waive', month: item.installment });
        setWaiveDays('1');
        setConfirming(false);
        setError('');
    };

    const openMoreForm = (item) => {
        setActiveForm({ type: 'more', month: item.installment });
        setMoreAmount('');
        setMoreReason('');
        setConfirming(false);
        setError('');
        setOpenMoreMonth(null);
    };

    const submitMoreCharge = async () => {
        const amount = Number(moreAmount);
        if (!selectedInstallment || !Number.isFinite(amount) || amount <= 0 || !moreReason.trim()) {
            setError('សូមបញ្ចូលចំនួនទឹកប្រាក់ និងមូលហេតុ');
            return;
        }
        setSaving(true);
        setError('');
        try {
            await onSubmitMore(selectedInstallment.installment, {
                amount,
                reason: moreReason.trim(),
            });
        } catch (requestError) {
            setError(requestError.message || 'Could not add the extra charge');
        } finally {
            setSaving(false);
        }
    };

    const submitPayment = async () => {
        const isPayoff = activeForm?.type === 'payoff';
        if ((!isPayoff && !selectedInstallment) || !orReceipt.trim() || !paymentMethod || (showAccountFields && (!fromAccount.trim() || !toAccount.trim())) || !submittedBy.trim()) {
            setError('សូមបំពេញ OR.Receipt ព័ត៌មានគណនី និងឈ្មោះអ្នកដាក់ស្នើ');
            return;
        }
        if (!toIsoDate(paymentDate) || !paymentTime) {
            setError('សូមបញ្ចូលកាលបរិច្ឆេទ និងពេលវេលាបង់ប្រាក់');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const details = {
                orReceipt: orReceipt.trim(),
                paymentMethod,
                fromAccount: showAccountFields ? fromAccount.trim() : '',
                toAccount: showAccountFields ? toAccount.trim() : '',
                submittedBy: submittedBy.trim(),
                remark: remark.trim(),
                comment: comment.trim(),
                date: toIsoDate(paymentDate),
                time: paymentTime,
            };
            if (isPayoff) {
                await onSubmitPayoff(details);
            } else {
                await onSubmitPayment(selectedInstallment.installment, details);
            }
        } catch (requestError) {
            setError(requestError.message || 'Could not submit payment');
        } finally {
            setSaving(false);
        }
    };

    const requestRedeem = async () => {
        if (!redeemedBy.trim()) {
            setError(`សូមបញ្ចូលឈ្មោះ ${redemptionType} By`);
            return;
        }
        setSaving(true);
        setError('');
        try {
            const requestRedemption = redemptionType === 'Renew' ? onRequestRenew : onRequestRedeem;
            await requestRedemption({ redeemedBy: redeemedBy.trim() });
        } catch (requestError) {
            setError(requestError.message || `Could not request ${redemptionType.toLowerCase()}`);
        } finally {
            setSaving(false);
        }
    };

    const submitWaiver = async () => {
        if (!selectedInstallment || !Number.isInteger(waivedDaysNumber) || waivedDaysNumber < 1
            || waivedDaysNumber > selectedInstallment.penaltyDays) {
            setError('ចំនួនថ្ងៃលើកលែងត្រូវតែស្ថិតក្នុងចន្លោះថ្ងៃពិន័យបច្ចុប្បន្ន');
            return;
        }
        setSaving(true);
        setError('');
        try {
            await onWaivePenalty(selectedInstallment.installment, waivedDaysNumber);
        } catch (requestError) {
            setError(requestError.message || 'Could not update penalty');
        } finally {
            setSaving(false);
        }
    };

    const handleOpenPenaltySubmitModal = () => {
        const amount = Number(penaltyAmount);
        if (!selectedInstallment || !Number.isFinite(amount) || amount <= 0
            || !orReceipt.trim() || !paymentMethod
            || (showAccountFields && (!fromAccount.trim() || !toAccount.trim()))
            || !toIsoDate(paymentDate) || !paymentTime) {
            setError('សូមបំពេញ OR.Receipt, Payment Method, Amount, Pay date, Pay time និងព័ត៌មានគណនី');
            return;
        }
        setError('');
        setIsPenaltySubmitModalOpen(true);
    };

    const handleClosePenaltySubmitModal = () => {
        if (saving) return;
        setPenaltySubmitClosing(true);
        window.setTimeout(() => {
            setIsPenaltySubmitModalOpen(false);
            setPenaltySubmitClosing(false);
        }, 180);
    };

    const submitPenalty = async () => {
        const amount = Number(penaltyAmount);
        if (!selectedInstallment || !Number.isFinite(amount) || amount <= 0
            || !orReceipt.trim() || !paymentMethod
            || (showAccountFields && (!fromAccount.trim() || !toAccount.trim()))
            || !toIsoDate(paymentDate) || !paymentTime) {
            setError('សូមបំពេញ OR.Receipt, Payment Method, Amount, Pay date, Pay time និងព័ត៌មានគណនី');
            return;
        }
        if (!submittedBy.trim()) {
            setError('សូមជ្រើសរើសឈ្មោះអ្នកដាក់ស្នើ (Submit by)');
            return;
        }
        setSaving(true);
        setError('');
        try {
            await onSubmitPenalty(selectedInstallment.installment, {
                orReceipt: orReceipt.trim(),
                paymentMethod,
                amount,
                payDate: toIsoDate(paymentDate),
                payTime: paymentTime,
                time: paymentTime,
                submittedBy: submittedBy.trim(),
                comment: comment.trim(),
                fromAccount: showAccountFields ? fromAccount.trim() : '',
                toAccount: showAccountFields ? toAccount.trim() : '',
            });
            setIsPenaltySubmitModalOpen(false);
        } catch (requestError) {
            setError(requestError.message || 'Could not submit penalty for check');
        } finally {
            setSaving(false);
        }
    };

    return createPortal(
        <div
            className={`fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
            role="presentation"
            onMouseDown={(event) => {
                if (event.target === event.currentTarget && !saving) handleRequestClose();
            }}
        >
            <section
                role="dialog"
                aria-modal="true"
                aria-labelledby="repayment-schedule-title"
                className={`flex max-h-[92vh] w-full max-w-[96rem] flex-col overflow-hidden rounded-lg bg-white shadow-xl ${isClosing ? 'animate-modal-out' : 'animate-modal'}`}
            >
                <header className="flex items-start justify-between border-b border-gray-200 px-5 py-4">
                    <div>
                        <h2 id="repayment-schedule-title" className="text-lg font-bold text-gray-800">Repayment Schadule</h2>
                        <p className="mt-1 text-sm text-gray-600">{customerName} · Contract {formatContractNumber(contract.contractNumber)}</p>
                    </div>
                    <button type="button" onClick={handleRequestClose} disabled={saving} className="rounded-full p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-50" aria-label="Close">
                        <MdClose className="text-xl" />
                    </button>
                </header>

                <div className="overflow-auto p-5">
                    <div className="mb-5 grid gap-3 rounded-md bg-gray-50 p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                        <p><span className="text-gray-500">Customer Name: </span><strong>{customerName}</strong></p>
                        <p><span className="text-gray-500">Contract: </span><strong>{formatContractNumber(contract.contractNumber)}</strong></p>
                        <p><span className="text-gray-500">Amount: </span><strong>{formatMoney(loanAmount)}</strong></p>
                        <p><span className="text-gray-500">Interest Rate: </span><strong>{interestRate ?? '—'}%</strong></p>
                        <p><span className="text-gray-500">Principal Rate: </span><strong>{principalRate ?? '—'}%</strong></p>
                        <p><span className="text-gray-500">Term: </span><strong>{termPeriods} {frequencyCode}{termPeriods === 1 ? '' : 's'}</strong></p>
                        <p><span className="text-gray-500">Interest / Period: </span><strong>{formatMoney(periodInterest)}</strong></p>
                        <p><span className="text-gray-500">Principal / Period: </span><strong>{formatMoney(periodPrincipal)}</strong></p>
                    </div>

                    <div className="overflow-x-auto rounded-md border border-gray-200">
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="bg-slate-50 text-slate-700">
                                <tr>
                                    <th className="px-2 py-2">Period</th>
                                    <th className="px-2 py-2">Due Date</th>
                                    <th className="px-2 py-2 text-right">Principal Due</th>
                                    <th className="px-2 py-2 text-right">Interest Due</th>
                                    <th className="px-2 py-2 text-center">Days Late</th>
                                    <th className="px-2 py-2 text-right">Late Penalty</th>
                                    <th className="px-2 py-2 text-right">Waive</th>
                                    <th className="px-2 py-2 text-right">System Fee</th>
                                    <th className="px-2 py-2 text-right">Total Due</th>
                                    <th className="px-2 py-2 text-right">Customer Paid</th>
                                    <th className="px-2 py-2">Payment Date</th>
                                    <th className="px-2 py-2">Payment Remark</th>
                                    <th className="px-2 py-2">OR.Receipt</th>
                                    <th className="px-2 py-2">Submit By</th>
                                    <th className="px-2 py-2">Reviewer</th>
                                    <th className="px-2 py-2">Check Date</th>
                                    <th className="px-2 py-2 text-center">Status</th>
                                    <th className="px-2 py-2 text-center">Action</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 font-medium text-slate-800">
                                {tableRows.map((item) => {
                                    const payment = item.latestPayment;
                                    const paidDate = payment?.date
                                        ? formatDateTime(payment.date, payment.time)
                                        : '—';
                                    const isNextUnpaidInstallment = item.installment === nextUnpaidInstallment?.installment;
                                    const canPay = isNextUnpaidInstallment && !item.pending;
                                    const canWaive = canPay && item.penaltyDays > 0;
                                    return (
                                        <tr key={item.id} className="hover:bg-gray-50">
                                            <td className="px-2 py-2">{item.installment}</td>
                                            <td className="px-2 py-2">{formatDateTime(item.row.dueDate)}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(item.principal)}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(item.interest)}</td>
                                            <td className="px-2 py-2 text-center">{item.lateDays}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(item.penalty)}</td>
                                            <td className="px-2 py-2 text-right">
                                                {item.autoWaive?.days > 0
                                                    ? `${item.autoWaive.days} day${item.autoWaive.days === 1 ? '' : 's'} / ${formatMoney(item.autoWaive.amount)}`
                                                    : '—'}
                                            </td>
                                            <td className="relative px-2 py-2 text-right">
                                                {item.otherDue > 0 ? (
                                                    <button
                                                        type="button"
                                                        onClick={() => setOpenMoreMonth((month) => month === item.installment ? null : item.installment)}
                                                        aria-expanded={openMoreMonth === item.installment}
                                                        className="text-blue-700 underline decoration-dotted underline-offset-2"
                                                    >
                                                        {formatMoney(item.otherDue)}
                                                    </button>
                                                ) : '—'}
                                                {openMoreMonth === item.installment && (
                                                    <div className="absolute right-0 top-full z-30 mt-1 max-w-xs min-w-48 whitespace-normal rounded border border-gray-200 bg-white p-2 text-left shadow-lg">
                                                        {item.row.otherCharges.map((charge, index) => (
                                                            <p key={`${charge.recordedAt || charge.reason}-${index}`} className="border-b border-gray-100 py-1 last:border-0">
                                                                <strong>{formatMoney(charge.amount)}</strong> · {charge.reason}
                                                            </p>
                                                        ))}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-2 py-2 text-right">{formatMoney(item.totalDue)}</td>
                                            <td className="px-2 py-2 text-right">{formatMoney(item.customerPaid)}</td>
                                            <td className="px-2 py-2">{item.isPaidOffRemainder ? <span className="text-gray-400"><i>Paid off</i></span> : paidDate}</td>
                                            <td className="max-w-40 truncate px-2 py-2" title={payment?.remark || ''}>{payment?.remark || ''}</td>
                                            <td className="px-2 py-2"><ReceiptLink type="or" contractId={contract._id} receipt={payment?.orReceipt} /></td>
                                            <td className="px-2 py-2">{payment?.submittedBy || ''}</td>
                                            <td className="px-2 py-2">{payment?.checkedBy || ''}</td>
                                            <td className="px-2 py-2">{formatDateTime(payment?.checkedDate || payment?.checkedAt, payment?.checkedTime)}</td>
                                            <td className="px-2 py-2">{item.status && <InstallmentStatus value={item.status} />}</td>
                                            <td className="px-2 py-2">
                                                <div className="flex items-center justify-center gap-1">
                                                    {canPay && (
                                                        <div className="relative">
                                                            <button
                                                                type="button"
                                                                onClick={(event) => openActionDropdown(event, item.installment)}
                                                                title="Payment options"
                                                                aria-label={`Payment options for installment ${item.installment}`}
                                                                aria-expanded={openActionMonth === item.installment}
                                                                className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                                                            >
                                                                <FaDollarSign />
                                                            </button>
                                                        </div>
                                                    )}
                                                    {canPay && canWaive && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openWaiveForm(item)}
                                                            title="Waive penalty days"
                                                            aria-label={`Waive penalty for installment ${item.installment}`}
                                                            className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full bg-amber-100 text-amber-700 hover:bg-amber-200"
                                                        >
                                                            <FaDollarSign />
                                                        </button>
                                                    )}
                                                    {canPay && (
                                                        <button
                                                            type="button"
                                                            onClick={() => openMoreForm(item)}
                                                            title="Add System Fee"
                                                            aria-label={`Add System Fee for installment ${item.installment}`}
                                                            className="flex h-7 cursor-pointer items-center justify-center gap-1 rounded-full bg-blue-100 px-2 text-blue-700 hover:bg-blue-200"
                                                        >
                                                            <MdAdd />
                                                            <span>System Fee</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>

                    {activeForm && selectedInstallment && (
                        <section className="mt-5 rounded-lg border border-blue-200 bg-blue-50/50 p-4">
                            <div className="mb-4 flex items-center justify-between">
                                <h3 className="font-semibold text-gray-800">
                                    {activeForm.type === 'payment'
                                        ? `Payment for Month ${selectedInstallment.installment}`
                                        : activeForm.type === 'payoff'
                                            ? 'Pay off contract balance'
                                            : activeForm.type === 'penalty'
                                                ? `Penalty for Non-Compliance · Month ${selectedInstallment.installment}`
                                                : activeForm.type === 'more'
                                                    ? `System Fee for Month ${selectedInstallment.installment}`
                                                    : `Wave Penalty for Month ${selectedInstallment.installment}`}
                                </h3>
                                <button type="button" onClick={() => { setActiveForm(null); setConfirming(false); setError(''); }} className="text-sm text-gray-500 hover:text-gray-800">
                                    Cancel
                                </button>
                            </div>

                            {activeForm.type === 'more' ? (
                                <div className="grid items-end gap-3 sm:grid-cols-3">
                                    <label className="text-xs font-medium text-gray-700">
                                        System Fee Amount
                                        <input
                                            type="number"
                                            min="0.01"
                                            step="0.01"
                                            value={moreAmount}
                                            onChange={(event) => setMoreAmount(event.target.value)}
                                            disabled={saving}
                                            className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                                        />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-2">
                                        System Fee Reason
                                        <textarea
                                            value={moreReason}
                                            onChange={(event) => setMoreReason(event.target.value)}
                                            disabled={saving}
                                            rows={2}
                                            maxLength={1000}
                                            className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                                            placeholder="Enter the reason for this System Fee"
                                        />
                                    </label>
                                    <div className="flex gap-2 sm:col-span-3">
                                        <button type="button" disabled={saving} onClick={submitMoreCharge} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                                            {saving ? 'Saving…' : 'Add System Fee'}
                                        </button>
                                    </div>
                                </div>
                            ) : activeForm.type === 'penalty' ? (
                                <div className="space-y-5">
                                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                        <label className="text-xs font-medium text-gray-700">
                                            OR.Receipt
                                            <input value={orReceipt} readOnly aria-readonly="true" className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" placeholder="Generating OR.Receipt…" />
                                        </label>
                                        <label className="text-xs font-medium text-gray-700">
                                            Payment Method
                                            <CustomSelect
                                                value={paymentMethod}
                                                onChange={applyPaymentMethodSelection}
                                                className="mt-1 w-full"
                                                options={paymentMethods2.map((setting) => ({ value: setting.name, label: setting.name }))}
                                                placeholder={paymentMethods2Loading ? 'កំពុងផ្ទុក...' : 'Select payment method'}
                                                disabled={paymentMethods2Loading || saving}
                                            />
                                        </label>
                                        <label className="text-xs font-medium text-gray-700">
                                            Amount
                                            <input type="number" min="0.01" step="0.01" value={penaltyAmount} onChange={(event) => setPenaltyAmount(event.target.value)} disabled={saving} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                        </label>
                                        <label className="text-xs font-medium text-gray-700">
                                            Pay Date
                                            <div className="mt-1">
                                                <CustomDatePicker value={paymentDate} onChange={setPaymentDate} placeholder="DD-MM-YYYY" />
                                            </div>
                                        </label>
                                        <label className="text-xs font-medium text-gray-700">
                                            Pay Time
                                            <div className="mt-1">
                                                <CustomTimePicker value={paymentTime} onChange={setPaymentTime} />
                                            </div>
                                        </label>
                                        {showAccountFields && (
                                            <>
                                                <label className="text-xs font-medium text-gray-700">
                                                    From Account
                                                    <input value={fromAccount} onChange={(event) => setFromAccount(event.target.value)} disabled={saving} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                                </label>
                                                <label className="text-xs font-medium text-gray-700">
                                                    To Account
                                                    <input value={toAccount} onChange={(event) => setToAccount(event.target.value)} disabled={saving} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                                </label>
                                            </>
                                        )}
                                        <label className="text-xs font-medium text-gray-700 sm:col-span-2">
                                            Comment
                                            <div
                                                className="relative mt-1"
                                                onBlur={(event) => {
                                                    if (!event.currentTarget.contains(event.relatedTarget)) {
                                                        setIsPenaltyCommentOptionsOpen(false);
                                                    }
                                                }}
                                            >
                                                <textarea
                                                    name="penalty-comment"
                                                    autoComplete="off"
                                                    value={comment}
                                                    onChange={(event) => setComment(event.target.value)}
                                                    onFocus={() => setIsPenaltyCommentOptionsOpen(true)}
                                                    onClick={() => setIsPenaltyCommentOptionsOpen(true)}
                                                    disabled={saving}
                                                    rows={2}
                                                    className="w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm"
                                                    placeholder="Enter any comment"
                                                />
                                                {isPenaltyCommentOptionsOpen && !saving && (
                                                    <div role="listbox" aria-label="Comment suggestions" className="absolute left-0 right-0 top-full z-20 mt-1 rounded border border-gray-200 bg-white py-1 shadow-lg">
                                                        <button
                                                            type="button"
                                                            role="option"
                                                            aria-selected={comment.trim().toUpperCase() === 'ERASE PHONE'}
                                                            onMouseDown={(event) => event.preventDefault()}
                                                            onClick={() => {
                                                                setComment('ERASE PHONE');
                                                                setIsPenaltyCommentOptionsOpen(false);
                                                            }}
                                                            className="w-full px-3 py-2 text-left text-sm hover:bg-gray-100"
                                                        >
                                                            ERASE PHONE
                                                        </button>
                                                    </div>
                                                )}
                                            </div>
                                        </label>
                                    </div>
                                    <div className="flex justify-end">
                                        <button type="button" disabled={saving || receiptLoading || !orReceipt} onClick={handleOpenPenaltySubmitModal} className="rounded bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50">
                                            Submit for Check
                                        </button>
                                    </div>
                                    <section aria-label="Penalty history">
                                        <h4 className="mb-2 text-sm font-semibold text-gray-800">Penalty History</h4>
                                        <div className="overflow-x-auto rounded border border-gray-200 bg-white">
                                            <table className="min-w-full whitespace-nowrap text-left text-xs">
                                                <thead className="bg-slate-50 text-slate-700">
                                                    <tr>
                                                        <th className="px-2 py-2">Installment</th>
                                                        <th className="px-2 py-2">Pay Date</th>
                                                        <th className="px-2 py-2">Payment Method</th>
                                                        <th className="px-2 py-2">Received By</th>
                                                        <th className="px-2 py-2 text-right">Amount</th>
                                                        <th className="px-2 py-2">OR.Receipt</th>
                                                        <th className="px-2 py-2">Reference</th>
                                                        <th className="px-2 py-2">Comment</th>
                                                        <th className="px-2 py-2">Remark</th>
                                                        <th className="px-2 py-2">From Account</th>
                                                        <th className="px-2 py-2">To Account</th>
                                                        <th className="px-2 py-2">Status</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-100">
                                                    {penaltyHistory.map((payment) => (
                                                        <tr key={payment.paymentId || `${payment.installment}-${payment.reference || payment.comment}-${payment.date}`}>
                                                            <td className="px-2 py-2">{payment.installment}</td>
                                                            <td className="px-2 py-2">{formatDateTime(payment.date, payment.time)}</td>
                                                            <td className="px-2 py-2">{payment.paymentMethod || payment.payBy || '—'}</td>
                                                            <td className="px-2 py-2">{payment.checkedBy || payment.submittedBy || '—'}</td>
                                                            <td className="px-2 py-2 text-right">{formatMoney(payment.paymentAmount)}</td>
                                                            <td className="px-2 py-2"><ReceiptLink type="or" contractId={contract._id} receipt={payment.orReceipt} /></td>
                                                            <td className="px-2 py-2">{payment.reference && payment.reference !== payment.comment ? payment.reference : '—'}</td>
                                                            <td className="px-2 py-2">{payment.comment || '—'}</td>
                                                            <td className="px-2 py-2">{payment.remark || '—'}</td>
                                                            <td className="px-2 py-2">{payment.fromAccount || '—'}</td>
                                                            <td className="px-2 py-2">{payment.toAccount || '—'}</td>
                                                            <td className="px-2 py-2"><InstallmentStatus value={payment.status} /></td>
                                                        </tr>
                                                    ))}
                                                    {!penaltyHistory.length && (
                                                        <tr><td colSpan={12} className="px-3 py-4 text-center text-gray-500">No penalty history found</td></tr>
                                                    )}
                                                </tbody>
                                            </table>
                                        </div>
                                    </section>
                                </div>
                            ) : ['payment', 'payoff'].includes(activeForm.type) ? (
                                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                    <label className="text-xs font-medium text-gray-700">
                                        Customer Name (English)
                                        <input value={data.nameEn || '—'} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700">
                                        Customer Name (Khmer)
                                        <input value={data.nameKh || '—'} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700">
                                        OR.Receipt
                                        <input value={orReceipt} onChange={(event) => setOrReceipt(event.target.value)} disabled={receiptLoading || saving} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm disabled:opacity-60" placeholder="LC-B07-00000013" />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700">
                                        {activeForm.type === 'payoff' ? 'Full Payoff Amount' : 'Full Outstanding Amount'}
                                        <input value={formatMoney(activeForm.type === 'payoff' ? payoffAmount : selectedInstallment.remainingDue)} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                    </label>
                                    {activeForm.type === 'payment' && (
                                        <>
                                            <label className="text-xs font-medium text-gray-700">
                                                Principal
                                                <input value={formatMoney(selectedInstallment.principal)} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                            </label>
                                            <label className="text-xs font-medium text-gray-700">
                                                Interest
                                                <input value={formatMoney(selectedInstallment.interest)} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                            </label>
                                        </>
                                    )}
                                    {activeForm.type === 'payoff' ? (
                                        <p className="self-end rounded bg-blue-100 p-2 text-xs text-blue-900 lg:col-span-2">
                                            Includes all outstanding installments and current penalties.
                                        </p>
                                    ) : (
                                        <>
                                            <label className="text-xs font-medium text-gray-700">
                                                Late Days
                                                <input value={selectedInstallment.lateDays} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                            </label>
                                            <label className="text-xs font-medium text-gray-700">
                                                Late Penalty
                                                <input value={formatMoney(selectedInstallment.penalty)} readOnly className="mt-1 w-full rounded border border-gray-300 bg-gray-100 px-3 py-2 text-sm" />
                                            </label>
                                        </>
                                    )}
                                    <label className="text-xs font-medium text-gray-700">
                                        Bank / Payment Account
                                        <CustomSelect
                                            value={paymentMethod}
                                            onChange={applyPaymentMethodSelection}
                                            className="mt-1 w-full"
                                            options={paymentMethods2.map((setting) => ({ value: setting.name, label: setting.name }))}
                                            placeholder={paymentMethods2Loading ? 'កំពុងផ្ទុក...' : 'Select payment account'}
                                            disabled={paymentMethods2Loading}
                                        />
                                    </label>
                                    {showAccountFields && (
                                        <>
                                            <label className="text-xs font-medium text-gray-700">
                                                From Account
                                                <input value={fromAccount} onChange={(event) => setFromAccount(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                            </label>
                                            <label className="text-xs font-medium text-gray-700">
                                                To Account
                                                <input value={toAccount} onChange={(event) => setToAccount(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                            </label>
                                        </>
                                    )}
                                    <label className="text-xs font-medium text-gray-700">
                                        Remark
                                        <input value={remark} onChange={(event) => setRemark(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                    </label>
                                    <label className="text-xs font-medium text-gray-700 sm:col-span-2">
                                        Comment
                                        <textarea value={comment} onChange={(event) => setComment(event.target.value)} rows={2} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                    </label>
                                    {confirming && (
                                        <>
                                            <label className="text-xs font-medium text-gray-700">
                                                Payment Date
                                                <div className="mt-1">
                                                    <CustomDatePicker value={paymentDate} onChange={setPaymentDate} placeholder="DD-MM-YYYY" />
                                                </div>
                                            </label>
                                            <label className="text-xs font-medium text-gray-700">
                                                Payment Time
                                                <div className="mt-1">
                                                    <CustomTimePicker value={paymentTime} onChange={setPaymentTime} />
                                                </div>
                                            </label>
                                            <label className="text-xs font-medium text-gray-700">
                                                Submit By
                                                <NameSelect
                                                    value={submittedBy}
                                                    onChange={setSubmittedBy}
                                                    disabled={saving}
                                                    placeholder="Select submitter name"
                                                    className="mt-1"
                                                />
                                            </label>
                                        </>
                                    )}
                                    <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-4">
                                        {!confirming ? (
                                            <button type="button" disabled={saving || receiptLoading} onClick={() => { setConfirming(true); setError(''); }} className="rounded bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                                                Submit
                                            </button>
                                        ) : (
                                            <>
                                                <button type="button" disabled={saving} onClick={() => setConfirming(false)} className="rounded border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">
                                                    Back
                                                </button>
                                                <button type="button" disabled={saving} onClick={submitPayment} className="rounded bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50">
                                                    {saving ? 'Submitting…' : 'Confirm Submit'}
                                                </button>
                                            </>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="grid items-end gap-3 sm:grid-cols-3">
                                    <div className="rounded bg-gray-100 p-3 text-sm">
                                        Current penalty: <strong>{selectedInstallment.penaltyDays} days / {formatMoney(selectedInstallment.penalty)}</strong>
                                        <span className="block text-xs text-gray-600">{formatMoney(selectedInstallment.dailyPenaltyAmount)} per day</span>
                                    </div>
                                    <label className="text-xs font-medium text-gray-700">
                                        Days to waive
                                        <input type="number" min="1" max={selectedInstallment.penaltyDays} value={waiveDays} onChange={(event) => setWaiveDays(event.target.value)} className="mt-1 w-full rounded border border-gray-300 bg-white px-3 py-2 text-sm" />
                                    </label>
                                    <div className="rounded bg-green-50 p-3 text-sm">
                                        After waive: <strong>{adjustedPenaltyDays} days / {formatMoney(adjustedPenaltyAmount)}</strong>
                                    </div>
                                    <div className="flex gap-2 sm:col-span-3">
                                        <button type="button" disabled={saving} onClick={submitWaiver} className="rounded bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50">
                                            {saving ? 'Saving…' : 'Confirm Wave Penalty'}
                                        </button>
                                    </div>
                                </div>
                            )}
                            {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
                            {['payment', 'payoff', 'penalty'].includes(activeForm.type) && receiptLoading && <p className="mt-3 text-xs text-gray-500">Generating OR.Receipt…</p>}
                        </section>
                    )}
                    {error && !activeForm && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
                </div>

                <footer className="flex justify-end border-t border-gray-200 px-5 py-3">
                    {canRequestRedeem && (
                        <>
                            <button
                                type="button"
                                onClick={() => {
                                    setRedemptionType('Redeem');
                                    setRedeemedBy('');
                                    setIsRedeemConfirmOpen(true);
                                    setError('');
                                }}
                                disabled={saving}
                                className="mr-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                                Redeem
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setRedemptionType('Renew');
                                    setRedeemedBy('');
                                    setIsRedeemConfirmOpen(true);
                                    setError('');
                                }}
                                disabled={saving}
                                className="mr-2 rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white hover:bg-green-800 disabled:opacity-50"
                            >
                                Renew
                            </button>
                        </>
                    )}
                    <button type="button" onClick={handleRequestClose} disabled={saving} className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                        Close
                    </button>
                </footer>
            </section>
            {isRedeemConfirmOpen && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="confirm-redeem-title"
                        className="w-full max-w-md rounded-lg bg-white p-5 shadow-xl"
                    >
                        <h3 id="confirm-redeem-title" className="text-lg font-bold text-gray-800">Confirm {redemptionType} Request</h3>
                        <p className="mt-2 text-sm text-gray-600">
                            Request to {redemptionType.toLowerCase()} this fully paid contract? It will remain Pending until confirmed on the Redeem page.
                        </p>
                        <label className="mt-4 block text-sm font-medium text-gray-700">
                            {redemptionType} By
                            <NameSelect
                                value={redeemedBy}
                                onChange={setRedeemedBy}
                                disabled={saving}
                                placeholder={`Select the name of the person requesting ${redemptionType.toLowerCase()}`}
                                className="mt-1"
                            />
                        </label>
                        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => { setIsRedeemConfirmOpen(false); setError(''); }}
                                disabled={saving}
                                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={requestRedeem}
                                disabled={saving}
                                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                            >
                                {saving ? 'Requesting…' : `Confirm ${redemptionType}`}
                            </button>
                        </div>
                    </section>
                </div>
            )}
            {isPenaltySubmitModalOpen && (
                <div
                    className={`fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4 ${penaltySubmitClosing ? 'animate-backdrop-out' : 'animate-backdrop'}`}
                    role="presentation"
                    onClick={() => !saving && handleClosePenaltySubmitModal()}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="confirm-penalty-submit-title"
                        className={`w-full max-w-md rounded-lg bg-white p-5 shadow-xl ${penaltySubmitClosing ? 'animate-modal-out' : 'animate-modal'}`}
                        onClick={(event) => event.stopPropagation()}
                    >
                        <h3 id="confirm-penalty-submit-title" className="text-lg font-bold text-gray-800">
                            Submit for Check
                        </h3>
                        <p className="mt-2 text-sm text-gray-600">
                            Penalty for Non-Compliance · Month {selectedInstallment?.installment} · Amount: <strong>{formatMoney(penaltyAmount)}</strong> · Pay Date: <strong>{paymentDate} {paymentTime}</strong>
                        </p>
                        <label className="mt-4 block text-sm font-medium text-gray-700">
                            Submit By <span className="text-red-500">*</span>
                            <NameSelect
                                value={submittedBy}
                                onChange={setSubmittedBy}
                                disabled={saving}
                                placeholder="Select submitter name"
                                className="mt-1"
                            />
                        </label>
                        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={handleClosePenaltySubmitModal}
                                disabled={saving}
                                className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={submitPenalty}
                                disabled={saving || !submittedBy.trim()}
                                className="rounded-md bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
                            >
                                {saving ? 'Submitting…' : 'Confirm Submit'}
                            </button>
                        </div>
                    </section>
                </div>
            )}
            {openActionMonth && createPortal(
                <div
                    ref={dropdownRef}
                    style={{ position: 'fixed', top: dropdownPos.top, left: dropdownPos.left, zIndex: 9999 }}
                    className="min-w-32 rounded-md border border-gray-200 bg-white py-1 text-left shadow-lg"
                >
                    {tableRows.filter((item) => item.installment === openActionMonth).map((item) => {
                        const isLastMonth = item.installment === tableRows[tableRows.length - 1]?.installment;
                        return (
                            <div key={item.id}>
                                {!isLastMonth && (
                                    <button
                                        type="button"
                                        onClick={() => { openPaymentForm(item); setOpenActionMonth(null); }}
                                        className="block w-full px-3 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-emerald-50"
                                    >
                                        Paid
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => { openPayoffForm(); setOpenActionMonth(null); }}
                                    disabled={payoffAmount <= 0.005 || tableRows.some((row) => row.pending)}
                                    className="block w-full px-3 py-2 text-left text-xs font-semibold text-gray-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    Paid off
                                </button>
                            </div>
                        );
                    })}
                </div>,
                document.body
            )}
        </div>,
        document.body
    );
}
