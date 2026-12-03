import React, { useState, useEffect } from 'react';
import { FaCheck, FaCalendarAlt, FaClock } from 'react-icons/fa';
import CustomDatePicker from './CustomDatePicker';
import CustomTimePicker from '../../../approve/components/CustomTimePicker';
import NameSelect from '../../../../settings/Name/components/NameSelect';

const ModalSubmitContract = ({ isOpen, onClose, onSubmit, customerName, initialCreateBy = '' }) => {
    // Get current date string DD-MM-YYYY
    const getTodayDateStr = () => {
        const now = new Date();
        const dd = String(now.getDate()).padStart(2, '0');
        const mm = String(now.getMonth() + 1).padStart(2, '0');
        const yyyy = now.getFullYear();
        return `${dd}-${mm}-${yyyy}`;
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

    const [createBy, setCreateBy] = useState('');
    const [executedBy, setExecutedBy] = useState('');
    const [registrationsBy, setRegistrationsBy] = useState('');
    const [selectedDate, setSelectedDate] = useState(getTodayDateStr());
    const [selectedTime, setSelectedTime] = useState(getNowTimeStr());
    const [error, setError] = useState('');

    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setCreateBy(initialCreateBy);
            setExecutedBy('');
            setRegistrationsBy('');
            setSelectedDate(getTodayDateStr());
            setSelectedTime(getNowTimeStr());
            setError('');
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered, initialCreateBy]);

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

    const handleCreateByChange = (e) => {
        const lettersOnly = filterLettersOnly(e.target.value);
        setCreateBy(lettersOnly);
        if (error) setError('');
    };

    const handleExecutedByChange = (e) => {
        const lettersOnly = filterLettersOnly(e.target.value);
        setExecutedBy(lettersOnly);
        if (error) setError('');
    };

    const handleRegistrationsByChange = (e) => {
        const lettersOnly = filterLettersOnly(e.target.value);
        setRegistrationsBy(lettersOnly);
        if (error) setError('');
    };

    const handleSubmitClick = async (e) => {
        e.preventDefault();
        if (!createBy.trim()) {
            setError('សូមបញ្ចូលឈ្មោះអ្នកបង្កើត (Create By)');
            return;
        }
        if (!executedBy.trim()) {
            setError('សូមបញ្ចូលឈ្មោះអ្នកអនុវត្ត (Signed By)');
            return;
        }
        if (!registrationsBy.trim()) {
            setError('សូមបញ្ចូលឈ្មោះអ្នកចុះឈ្មោះ (Registrations By)');
            return;
        }
        if (!selectedDate) {
            setError('សូមជ្រើសរើសកាលបរិច្ឆេទចុះឈ្មោះ (Date)');
            return;
        }
        if (!selectedTime) {
            setError('សូមជ្រើសរើសពេលវេលាចុះឈ្មោះ (Time)');
            return;
        }

        const submitted = await onSubmit({
            createBy: createBy.trim(),
            executedBy: executedBy.trim(),
            registrationsBy: registrationsBy.trim(),
            date: selectedDate,
            time: selectedTime,
        });
        if (submitted !== false) onClose();
    };

    const displayName = customerName && customerName.trim() !== ''
        ? customerName.trim()
        : 'Unknown Customer';

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${
                isClosing ? 'animate-backdrop-out' : 'animate-backdrop'
            }`}
            onClick={onClose}
        >
            {/* Modal Card */}
            <div
                className={`bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-gray-100 overflow-visible select-none transition-all ${
                    isClosing ? 'animate-modal-out' : 'animate-modal'
                }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <div>
                            <h2 className="font-bold text-base text-gray-800 leading-tight">Submit Contract</h2>
                            <p className="text-[11px] text-gray-500 font-khmer">
                                បញ្ជូនកុងត្រាទៅកាន់ការអនុម័ត (CEO Approval)
                            </p>
                        </div>
                    </div>
                </div>

                {/* Form Body */}
                <form onSubmit={handleSubmitClick}>
                    <div className="p-6 space-y-3.5">
                        {/* Target Customer info banner */}
                        <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/50 border border-blue-100 flex items-center justify-between">
                            <span className="text-xs text-gray-500 font-khmer">អតិថិជន / Customer:</span>
                            <span className="text-xs font-bold text-blue-900 font-khmer">{displayName}</span>
                        </div>

                        {error && (
                            <div className="p-2.5 rounded-[5px] bg-red-50 border border-red-200 text-red-600 text-xs font-khmer">
                                {error}
                            </div>
                        )}

                        {/* Row: Create By & Signed By */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            {/* Field 1: Create By */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                        <span>Create By</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                </div>
                                <NameSelect
                                    value={createBy}
                                    onChange={setCreateBy}
                                    className="w-full"
                                    autoFocus
                                />
                            </div>

                            {/* Field 2: Executed By / Signed By */}
                            <div>
                                <div className="flex items-center justify-between mb-1.5">
                                    <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                        <span>Signed By</span>
                                        <span className="text-red-500">*</span>
                                    </label>
                                </div>
                                <NameSelect
                                    value={executedBy}
                                    onChange={setExecutedBy}
                                    className="w-full"
                                />
                            </div>
                        </div>

                        {/* Field 3: Registrations By */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    <span>Registrations By (ឈ្មោះអ្នកចុះឈ្មោះ)</span>
                                    <span className="text-red-500">*</span>
                                </label>
                                <span className="text-[10px] text-gray-400 font-khmer">
                                    (អក្សរតែប៉ុណ្ណោះ)
                                </span>
                            </div>
                            <NameSelect
                                value={registrationsBy}
                                onChange={setRegistrationsBy}
                                className="w-full"
                            />
                        </div>

                        {/* Field 4: Registration Date */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    <FaCalendarAlt className="text-blue-600 text-xs" />
                                    <span>Registration Date (កាលបរិច្ឆេទចុះឈ្មោះ)</span>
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

                        {/* Field 5: Registration Time */}
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <label className="flex items-center gap-1.5 text-xs font-bold text-gray-700 font-khmer">
                                    <FaClock className="text-blue-600 text-xs" />
                                    <span>Registration Time (ពេលវេលាចុះឈ្មោះ)</span>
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

                    </div>

                    {/* Footer Buttons */}
                    <div className="flex items-center justify-end gap-2.5 px-6 py-3.5 bg-gray-50/70 border-t border-gray-100 rounded-b-2xl">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 rounded-[5px] border border-gray-300 bg-white hover:bg-gray-100 text-gray-700 text-xs font-semibold shadow-2xs transition duration-200 cursor-pointer active:scale-95"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            className="flex items-center gap-1.5 px-6 py-2 rounded-[5px] bg-blue-950 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition duration-200 cursor-pointer active:scale-95"
                        >
                            <FaCheck className="text-xs" />
                            <span>Confirm Submit</span>
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default ModalSubmitContract;