import React, { useState, useEffect, useRef } from 'react';
import { MdClose, MdCheckCircleOutline, MdOutlineCancel, MdOutlineNotes, MdReceiptLong, MdAccountBalance } from 'react-icons/md';
import { FaUserCheck, FaUserTimes, FaCalendarAlt, FaClock, FaBarcode, FaMoneyBillWave, FaCommentDots } from 'react-icons/fa';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import CustomTimePicker from './CustomTimePicker';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';
import { getNextDvReceiptNumber } from '../../../../services/contracts';
import { listProductSettings } from '../../../../services/productSettings';
import NameSelect from '../../../settings/Name/components/NameSelect';

const formatImei = (value) => {
    const digits = String(value).replace(/\D/g, '');
    return [
        digits.slice(0, 1),
        digits.slice(1, 7),
        digits.slice(7, 13),
        digits.slice(13),
    ].filter(Boolean).join(' ');
};

const getCursorAfterDigits = (value, digitCount) => {
    if (!digitCount) return 0;
    let seenDigits = 0;
    for (let index = 0; index < value.length; index += 1) {
        if (/\d/.test(value[index])) seenDigits += 1;
        if (seenDigits === digitCount) return index + 1;
    }
    return value.length;
};

const ACTION_COPY = {
    approve: {
        title: 'CEO Approve Contract',
        subtitle: 'អនុម័តកុងត្រាដោយ CEO',
        nameLabel: 'Approve By (អនុម័តដោយ)',
        confirmText: 'Confirm Approve (អនុម័ត)',
    },
    reject: {
        title: 'CEO Reject Contract',
        subtitle: 'បដិសេធកុងត្រាដោយ CEO',
        nameLabel: 'Rejected By (បដិសេធដោយ)',
        dateLabel: 'Rejection Date (កាលបរិច្ឆេទបដិសេធ)',
        commentLabel: 'Comment Reject (មូលហេតុបដិសេធ)',
        commentPlaceholder: 'បញ្ចូលមូលហេតុនៃការបដិសេធ...',
        confirmText: 'Confirm Reject (បដិសេធ)',
    },
    enrole: {
        title: 'Enrole Device',
        subtitle: 'ចុះឈ្មោះឧបករណ៍សម្រាប់អតិថិជន',
        nameLabel: 'Enrole By (ចុះឈ្មោះដោយ)',
        confirmText: 'Confirm Enrole (ចុះឈ្មោះ)',
    },
    failed: {
        title: 'Failed Enrole Device',
        subtitle: 'កត់ត្រាការបរាជ័យក្នុងការចុះឈ្មោះឧបករណ៍',
        nameLabel: 'Failed By (កត់ត្រាដោយ)',
        dateLabel: 'Failure Date (កាលបរិច្ឆេទបរាជ័យ)',
        commentLabel: 'Comment Failed (មូលហេតុបរាជ័យ)',
        commentPlaceholder: 'បញ្ចូលមូលហេតុនៃការបរាជ័យ...',
        confirmText: 'Confirm Failure (បញ្ជាក់ការបរាជ័យ)',
    },
    disburse: {
        title: 'Payment Accounting',
        subtitle: 'កត់ត្រាការទូទាត់ដោយគណនេយ្យ',
        nameLabel: 'Payment By (ទូទាត់ដោយ)',
        confirmText: 'Confirm Payment (បញ្ជាក់ការទូទាត់)',
    },
    cancel: {
        title: 'Cancel Contract',
        subtitle: 'បោះបង់កុងត្រា',
        nameLabel: 'Cancelled By (បោះបង់ដោយ)',
        dateLabel: 'Cancellation Date (កាលបរិច្ឆេទបោះបង់)',
        commentLabel: 'Comment Cancelled (មូលហេតុបោះបង់)',
        commentPlaceholder: 'បញ្ចូលមូលហេតុនៃការបោះបង់...',
        confirmText: 'Confirm Cancellation (បញ្ជាក់ការបោះបង់)',
    },
};

const DEFAULT_FROM_ACCOUNT = 'ROEURN SREYLEN (008546023)';

const ModalCEOApprovalAction = ({
    isOpen,
    onClose,
    onConfirm,
    actionType = 'approve', // 'approve' | 'reject' | 'enrole' | 'failed' | 'disburse' | 'cancel'
    itemData = null,
    customTitle = '',
    customSubtitle = '',
    customNameLabel = '',
    customConfirmText = '',
    theme = null // 'emerald' | 'red' | 'blue'
}) => {
    const isApprove = theme 
        ? (theme === 'emerald' || theme === 'blue') 
        : (actionType === 'approve' || actionType === 'enrole' || actionType === 'disburse');

    const isEnrole = actionType === 'enrole';
    const isDisburse = actionType === 'disburse';
    const isNegativeAction = actionType === 'reject' || actionType === 'failed' || actionType === 'cancel';

    // Get current date string DD-MM-YYYY
    const getTodayDateStr = () => {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = now.getFullYear();
        return `${dd}-${mm}-${yyyy}`;
    };

    const normalizePickerDate = (value, fallback) => {
        if (!value) return fallback;
        const text = String(value).trim();
        if (/^\d{2}-\d{2}-\d{4}$/.test(text)) return text;
        const isoMatch = text.match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (isoMatch) return `${isoMatch[3]}-${isoMatch[2]}-${isoMatch[1]}`;
        const parsed = new Date(text);
        if (!Number.isNaN(parsed.getTime())) {
            const dd = String(parsed.getDate()).padStart(2, '0');
            const mm = String(parsed.getMonth() + 1).padStart(2, '0');
            const yyyy = parsed.getFullYear();
            return `${dd}-${mm}-${yyyy}`;
        }
        return fallback;
    };

    // Get current time string hh:mm AM/PM
    const getNowTimeStr = () => {
        const now = new Date();
        let h = now.getHours();
        const m = String(now.getMinutes()).padStart(2, '0');
        const p = h >= 12 ? 'PM' : 'AM';
        h = h % 12;
        h = h ? h : 12;
        return `${String(h).padStart(2, '0')}:${m} ${p}`;
    };

    // Form states
    const [officerName, setOfficerName] = useState('');
    const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
    const [selectedTime, setSelectedTime] = useState(getNowTimeStr());
    
    // Enrole specific state
    const [imei, setImei] = useState('');
    const imeiInputRef = useRef(null);
    const imeiSpacingIsManual = useRef(false);

    // Disburse specific states
    const [amount, setAmount] = useState('');
    const [paymentMethod2, setPaymentMethod2] = useState('');
    const [paymentMethod2SettingId, setPaymentMethod2SettingId] = useState('');
    const [paymentMethods2, setPaymentMethods2] = useState([]);
    const [paymentMethods2Loading, setPaymentMethods2Loading] = useState(false);
    const [fromAccount, setFromAccount] = useState('');
    const [toAccount, setToAccount] = useState('');
    const [referent, setReferent] = useState('');
    const [dvReceipt, setDvReceipt] = useState('');
    const [dvReceiptLoading, setDvReceiptLoading] = useState(false);
    const [remark, setRemark] = useState('');

    // Negative action specific state (Reject / Failed / Cancelled)
    const [comment, setComment] = useState('');

    const [error, setError] = useState('');
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setOfficerName('');
            const todayDateStr = getTodayDateStr();
            setSelectedDate(
                actionType === 'disburse' && itemData?.enrollment?.date
                    ? normalizePickerDate(itemData.enrollment.date, todayDateStr)
                    : todayDateStr
            );
            setSelectedTime(getNowTimeStr());

            // Initialize IMEI for enrole
            const initialImei = itemData?.imei || '';
            setImei(initialImei);
            imeiSpacingIsManual.current = /\s/.test(initialImei);

            // Initialize Accounting Disburse fields
            const extractedAmount = itemData?.monthlyAmount 
                ? (itemData.monthlyAmount.includes('/') ? itemData.monthlyAmount.split('/')[1].trim() : itemData.monthlyAmount)
                : (itemData?.data?.pawnPrice || '200$');
            setAmount(extractedAmount);
            setPaymentMethod2('');
            setPaymentMethod2SettingId('');
            setFromAccount(DEFAULT_FROM_ACCOUNT);
            setToAccount('');
            setReferent('');
            setDvReceipt('');
            setRemark('');

            // Initialize Comment
            setComment('');
            setError('');
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered, itemData, actionType]);

    useEffect(() => {
        if (!isOpen || !isDisburse) return undefined;

        let isCurrent = true;
        setDvReceiptLoading(true);
        getNextDvReceiptNumber(itemData?._id)
            .then((number) => {
                if (isCurrent) setDvReceipt(number);
            })
            .catch((requestError) => {
                if (isCurrent) setError(requestError.message || 'Could not generate DV.Receipt number');
            })
            .finally(() => {
                if (isCurrent) setDvReceiptLoading(false);
            });

        return () => {
            isCurrent = false;
        };
    }, [isOpen, isDisburse, itemData?._id]);

    useEffect(() => {
        if (!isOpen || !isDisburse) return undefined;

        let isCurrent = true;
        setPaymentMethods2Loading(true);
        listProductSettings('Payment Method 2')
            .then((settings) => {
                if (isCurrent) setPaymentMethods2(settings);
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
    }, [isOpen, isDisburse]);

    // Handle Escape key to close
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && isOpen) {
                onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onClose]);

    if (!isRendered) return null;

    // Filter to allow ONLY letters (English & Khmer) and spaces
    const filterLettersOnly = (text) => {
        return text.replace(/[^a-zA-Z\u1780-\u17FF\s]/g, '');
    };

    const handleNameChange = (e) => {
        const lettersOnly = filterLettersOnly(e.target.value);
        setOfficerName(lettersOnly);
        if (error) setError('');
    };

    const handleBankChange = (settingId) => {
        const setting = paymentMethods2.find((row) => row._id === settingId);
        setPaymentMethod2SettingId(setting?._id || '');
        setPaymentMethod2(setting?.name || '');
        setFromAccount(setting?.showAccounts !== false ? DEFAULT_FROM_ACCOUNT : '');
        setToAccount('');
        if (error) setError('');
    };

    const actionCopy = ACTION_COPY[actionType] || ACTION_COPY.approve;
    const displayTitle = customTitle || actionCopy.title;
    const displaySubtitle = customSubtitle || actionCopy.subtitle;
    const displayNameLabel = customNameLabel || actionCopy.nameLabel;
    const displayDateLabel = actionCopy.dateLabel || (isApprove
        ? 'Date (កាលបរិច្ឆេទអនុវត្ត)'
        : 'Date (កាលបរិច្ឆេទបដិសេធ)');
    const displayCommentLabel = actionCopy.commentLabel || 'Comment (មូលហេតុ / មតិយោបល់)';
    const displayCommentPlaceholder = actionCopy.commentPlaceholder || 'បញ្ចូលមូលហេតុ ឬមតិយោបល់...';
    const displayConfirmText = customConfirmText || actionCopy.confirmText;

    const handleSubmit = (e) => {
        e.preventDefault();
        
        // 1. Officer Name validation
        if (!officerName.trim()) {
            setError(`សូមបញ្ចូលឈ្មោះក្នុងប្រអប់ ${displayNameLabel}`);
            return;
        }

        // 2. IMEI validation for Enrole Device
        if (isEnrole && !imei.trim()) {
            setError('សូមបញ្ចូលលេខសម្គាល់ IMEI (IMEI Number)');
            return;
        }

        // 3. Disburse validations for Accounting
        if (isDisburse) {
            if (!amount.trim()) {
                setError('សូមបញ្ចូលចំនួនទឹកប្រាក់ (Amount)');
                return;
            }
            if (!dvReceipt.trim()) {
                setError('សូមបញ្ចូលលេខ DV.Recipt');
                return;
            }
            if (!paymentMethod2SettingId || !selectedPaymentMethod2Setting) {
                setError('សូមជ្រើសរើស Payment Method 2');
                return;
            }
            if (showAccountFields && !fromAccount.trim()) {
                setError('សូមបញ្ចូលគណនីផ្ទេរចេញ (From Account)');
                return;
            }
            if (showAccountFields && !toAccount.trim()) {
                setError('សូមបញ្ចូលគណនីទទួល (To Account)');
                return;
            }
        }

        // 4. Date validation
        if (!selectedDate) {
            setError('សូមជ្រើសរើសកាលបរិច្ឆេទ (Date)');
            return;
        }

        // 5. Time validation
        if (!isEnrole && !selectedTime) {
            setError('សូមជ្រើសរើសម៉ោង និងនាទី (Time)');
            return;
        }

        // 6. Comment validation for Negative actions (Reject / Failed / Cancel)
        if (isNegativeAction && !comment.trim()) {
            setError('សូមបញ្ចូលមូលហេតុ ឬមតិយោបល់ក្នុងប្រអប់ Comment (មូលហេតុ / មតិយោបល់)');
            return;
        }

        onConfirm({
            actionType,
            officerName: officerName.trim(),
            date: selectedDate,
            time: selectedTime,
            imei: imei.trim(),
            amount: amount.trim(),
            paymentMethod2: paymentMethod2,
            paymentMethod2SettingId,
            fromAccount: fromAccount.trim(),
            toAccount: toAccount.trim(),
            referent: referent.trim(),
            dvReceipt: dvReceipt.trim(),
            remark: remark.trim(),
            comment: comment.trim(),
            item: itemData
        });
        onClose();
    };

    const customerName = itemData?.customerName || itemData?.data?.nameEn || itemData?.data?.nameKh || 'Unknown Customer';
    const deviceModel = itemData?.model || itemData?.data?.deviceModel || '';
    const monthlyAmount = itemData?.monthlyAmount || (itemData?.data?.pawnPrice ? `${itemData?.data?.term || ''} / ${itemData.data.pawnPrice}` : '');
    const selectedPaymentMethod2Setting = paymentMethods2.find((setting) => setting._id === paymentMethod2SettingId);
    const showAccountFields = selectedPaymentMethod2Setting?.showAccounts === true;

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${
                isClosing ? 'animate-backdrop-out' : 'animate-backdrop'
            }`}
            onClick={onClose}
        >
            {/* Modal Card */}
            <div
                className={`bg-white w-full ${
                    isDisburse ? 'max-w-2xl' : 'max-w-lg'
                } rounded-2xl shadow-2xl border border-gray-100 overflow-visible select-none transition-all ${
                    isClosing ? 'animate-modal-out' : 'animate-modal'
                }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center text-lg ${
                                isApprove ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-600'
                            }`}
                        >
                            {isApprove ? <MdCheckCircleOutline /> : <MdOutlineCancel />}
                        </div>
                        <div>
                            <h2 className="font-bold text-base text-gray-800 leading-tight">
                                {displayTitle}
                            </h2>
                            <p className="text-[11px] text-gray-500 font-khmer">
                                {displaySubtitle}
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-full hover:bg-gray-100 text-gray-400 hover:text-gray-700 cursor-pointer transition"
                        title="Close"
                    >
                        <MdClose className="text-xl" />
                    </button>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmit}>
                    <div className="p-6 space-y-3.5">
                        {/* Target Customer info banner */}
                        <div
                            className={`rounded-xl p-3 border flex items-center justify-between ${
                                isApprove
                                    ? 'bg-emerald-50/50 border-emerald-200'
                                    : 'bg-red-50/50 border-red-200'
                            }`}
                        >
                            <div className="min-w-0">
                                <span className="block text-[10px] uppercase font-bold tracking-wider text-gray-500">
                                    Customer / អតិថិជន
                                </span>
                                <span className="font-bold text-xs text-gray-800 truncate block">
                                    {customerName}
                                </span>
                            </div>
                            {(deviceModel || monthlyAmount) && (
                                <div className="text-right flex-shrink-0">
                                    <span className="block text-[11px] font-semibold text-gray-700">
                                        {deviceModel}
                                    </span>
                                    <span className="text-[11px] font-bold text-blue-900">
                                        {monthlyAmount}
                                    </span>
                                </div>
                            )}
                        </div>

                        {error && (
                            <div className="p-2.5 rounded-[5px] bg-red-50 border border-red-200 text-red-600 text-xs font-khmer">
                                {error}
                            </div>
                        )}

                        {/* Field: Name (letters only) */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    {isApprove ? (
                                        <FaUserCheck className="text-emerald-600 text-xs" />
                                    ) : (
                                        <FaUserTimes className="text-red-600 text-xs" />
                                    )}
                                    <span>{displayNameLabel}</span>
                                    <span className="text-red-500">*</span>
                                </label>
                                <span className="text-[10px] text-gray-400 font-khmer">
                                    (អក្សរតែប៉ុណ្ណោះ / Letters only)
                                </span>
                            </div>
                            <NameSelect
                                value={officerName}
                                onChange={setOfficerName}
                                className="w-full"
                                autoFocus
                            />
                        </div>

                        {/* Field for Enrole Device: IMEI */}
                        {isEnrole && (
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                        <FaBarcode className="text-emerald-600 text-xs" />
                                        <span>IMEI Number (លេខសម្គាល់ IMEI)</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <span className="text-[10px] text-gray-400 font-khmer">
                                        (លេខកូដសម្គាល់ឧបករណ៍)
                                    </span>
                                </div>
                                <input
                                    type="text"
                                    ref={imeiInputRef}
                                    value={imei}
                                    onPaste={(event) => {
                                        if (/\s/.test(event.clipboardData.getData('text'))) {
                                            imeiSpacingIsManual.current = true;
                                        }
                                    }}
                                    onChange={(event) => {
                                        const { value, selectionStart } = event.target;
                                        const inputType = event.nativeEvent?.inputType;
                                        const enteredSpace = inputType === 'insertText' && /\s/.test(event.nativeEvent?.data || '');
                                        const pastedSpace = inputType === 'insertFromPaste' && /\s/.test(value);

                                        if ((enteredSpace || pastedSpace) && /\s/.test(value)) {
                                            imeiSpacingIsManual.current = true;
                                            setImei(value);
                                        } else if (imeiSpacingIsManual.current && /\s/.test(value)) {
                                            setImei(value);
                                        } else {
                                            imeiSpacingIsManual.current = false;
                                            const digitsBeforeCursor = value.slice(0, selectionStart ?? value.length).replace(/\D/g, '').length;
                                            const formattedImei = formatImei(value);
                                            setImei(formattedImei);
                                            window.requestAnimationFrame(() => {
                                                if (!imeiInputRef.current) return;
                                                const cursor = getCursorAfterDigits(formattedImei, digitsBeforeCursor);
                                                imeiInputRef.current.setSelectionRange(cursor, cursor);
                                            });
                                        }
                                        if (error) setError('');
                                    }}
                                    placeholder="បញ្ចូលលេខសម្គាល់ IMEI (ឧ. 1 123456 123456 12)"
                                    className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-medium placeholder:text-gray-400"
                                />
                            </div>
                        )}

                        {/* Fields for Disburse Accounting */}
                        {isDisburse && (
                            <>
                                {/* Row 1: Amount, Receipt, and Referent */}
                                <div className={`grid grid-cols-1 gap-3 ${showAccountFields ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                                    {/* Amount */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                <FaMoneyBillWave className="text-emerald-600 text-xs" />
                                                <span>Amount (ចំនួនទឹកប្រាក់)</span>
                                                <span className="text-red-500">*</span>
                                            </label>
                                        </div>
                                        <input
                                            type="text"
                                            value={amount}
                                            onChange={(e) => {
                                                setAmount(e.target.value);
                                                if (error) setError('');
                                            }}
                                            placeholder="ឧ. 200$"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-medium placeholder:text-gray-400"
                                        />
                                    </div>

                                    {/* DV.Receipt */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                <MdReceiptLong className="text-blue-600 text-xs" />
                                                <span>DV.Recipt</span>
                                                <span className="text-red-500">*</span>
                                            </label>
                                            {dvReceiptLoading && <span className="text-[10px] text-gray-400">កំពុងបង្កើត...</span>}
                                        </div>
                                        <input
                                            type="text"
                                            value={dvReceipt}
                                            onChange={(e) => {
                                                setDvReceipt(e.target.value);
                                                if (error) setError('');
                                            }}
                                            disabled={dvReceiptLoading}
                                            placeholder="LC-B07-00000013"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-[11px] text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-medium placeholder:text-gray-400 disabled:cursor-wait disabled:opacity-70"
                                        />
                                    </div>

                                    {showAccountFields && (
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                    <MdReceiptLong className="text-blue-600 text-xs" />
                                                    <span>Referent (លេខយោង / Ref No.)</span>
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                value={referent}
                                                onChange={(e) => setReferent(e.target.value.toUpperCase())}
                                                placeholder="ឧ. REF-0091823"
                                                className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-medium placeholder:text-gray-400"
                                            />
                                        </div>
                                    )}
                                </div>

                                {/* Row 2: Payment Method 2 (ជ្រើសរើសធនាគារ) & From Account (ចេញពី Account ណា) */}
                                <div className={`grid grid-cols-1 gap-3 ${showAccountFields ? 'sm:grid-cols-2' : 'sm:grid-cols-1'}`}>
                                    {/* Payment Method 2: Bank Selection */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                <MdAccountBalance className="text-emerald-600 text-xs" />
                                                <span>Payment Method 2 (ជ្រើសរើសធនាគារ)</span>
                                                <span className="text-red-500">*</span>
                                            </label>
                                        </div>
                                        <CustomSelect
                                            value={paymentMethod2SettingId}
                                            onChange={handleBankChange}
                                            options={paymentMethods2.map((setting) => ({ value: setting._id, label: setting.name }))}
                                            placeholder={paymentMethods2Loading ? 'កំពុងផ្ទុក...' : 'ជ្រើសរើស Payment Method 2...'}
                                            disabled={paymentMethods2Loading}
                                        />
                                    </div>

                                    {showAccountFields && (
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                    <MdAccountBalance className="text-emerald-600 text-xs" />
                                                    <span>From Account (ចេញពី Account ណា)</span>
                                                    <span className="text-red-500">*</span>
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                value={fromAccount}
                                                onChange={(e) => {
                                                    setFromAccount(e.target.value);
                                                    if (error) setError('');
                                                }}
                                                placeholder="ឧ. 001 234 567 (MDM HQ)"
                                                className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400"
                                            />
                                        </div>
                                    )}
                                </div>

                                {/* Row 3: To Account & Remark */}
                                {showAccountFields && (
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {/* To Account */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                    <MdAccountBalance className="text-blue-600 text-xs" />
                                                    <span>To Account (ទៅគណនីអតិថិជន)</span>
                                                    <span className="text-red-500">*</span>
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                value={toAccount}
                                                onChange={(e) => {
                                                    setToAccount(e.target.value);
                                                    if (error) setError('');
                                                }}
                                                placeholder="ឧ. ABA 009 876 543 - SOK CHANTHA"
                                                className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400"
                                            />
                                        </div>

                                        {/* Remark */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1.5">
                                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                                    <MdOutlineNotes className="text-gray-500 text-xs" />
                                                    <span>Remark (ចំណាំ / កំណត់សម្គាល់)</span>
                                                </label>
                                            </div>
                                            <input
                                                type="text"
                                                value={remark}
                                                onChange={(e) => setRemark(e.target.value)}
                                                placeholder="បញ្ចូលចំណាំបន្ថែម (ប្រសិនបើមាន)..."
                                                className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400"
                                            />
                                        </div>
                                    </div>
                                )}
                            </>
                        )}

                        {/* Date (Custom UI Picker, No Native Date Input) */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    <FaCalendarAlt className="text-blue-600 text-xs" />
                                    <span>
                                        {displayDateLabel}
                                    </span>
                                    <span className="text-red-500">*</span>
                                </label>
                                <span className="text-[10px] text-gray-400 font-khmer">
                                    (ទម្រង់ UI Calendar)
                                </span>
                            </div>
                            <CustomDatePicker
                                value={selectedDate}
                                onChange={(d) => {
                                    setSelectedDate(d);
                                    if (error) setError('');
                                }}
                                placeholder="DD-MM-YYYY"
                            />
                        </div>

                        {!isEnrole && (
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                        <FaClock className="text-blue-600 text-xs" />
                                        <span>Time (ម៉ោង នាទី និង AM/PM)</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <span className="text-[10px] text-gray-400 font-khmer">
                                        (ជ្រើសរើសម៉ោង នាទី ពេល)
                                    </span>
                                </div>
                                <CustomTimePicker
                                    value={selectedTime}
                                    onChange={(t) => {
                                        setSelectedTime(t);
                                        if (error) setError('');
                                    }}
                                />
                            </div>
                        )}

                        {/* Comment field for negative actions: Reject / Failed / Cancel */}
                        {isNegativeAction && (
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                        <FaCommentDots className="text-red-500 text-xs" />
                                        <span>{displayCommentLabel}</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                    <span className="text-[10px] text-gray-400 font-khmer">
                                        (សូមបញ្ជាក់មូលហេតុ)
                                    </span>
                                </div>
                                <textarea
                                    rows={3}
                                    value={comment}
                                    onChange={(e) => {
                                        setComment(e.target.value);
                                        if (error) setError('');
                                    }}
                                    placeholder={displayCommentPlaceholder}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-xs text-gray-800 transition focus:bg-white focus:border-red-400 focus:ring-2 focus:ring-red-100 outline-none font-khmer placeholder:text-gray-400 resize-none"
                                />
                            </div>
                        )}
                    </div>

                    {/* Footer Buttons */}
                    <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-gray-50/70 border-t border-gray-100 rounded-b-2xl">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-[5px] border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold shadow-2xs transition duration-200 cursor-pointer active:scale-95"
                        >
                            Cancel (បោះបង់)
                        </button>
                        <button
                            type="submit"
                            className={`flex items-center gap-1.5 px-6 py-2 rounded-[5px] text-white text-xs font-semibold shadow-sm transition duration-200 cursor-pointer active:scale-95 ${
                                isApprove
                                    ? 'bg-emerald-600 hover:bg-emerald-700'
                                    : 'bg-red-600 hover:bg-red-700'
                            }`}
                        >
                            {isApprove ? (
                                <MdCheckCircleOutline className="text-sm" />
                            ) : (
                                <MdOutlineCancel className="text-sm" />
                            )}
                            <span>{displayConfirmText}</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ModalCEOApprovalAction;