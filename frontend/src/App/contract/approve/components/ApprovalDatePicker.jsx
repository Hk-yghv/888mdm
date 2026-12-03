import React, { useState, useRef, useEffect } from 'react';
import { FaCalendarAlt, FaChevronLeft, FaChevronRight, FaTimes } from 'react-icons/fa';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const ApprovalDatePicker = ({ value, onChange, placeholder = "DD-MM-YYYY" }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isRendered, setIsRendered] = useState(false);
    const [isClosing, setIsClosing] = useState(false);

    const parseDateValue = () => {
        if (!value) return null;
        const parts = String(value).split('-');
        if (parts.length === 3) {
            const d = parseInt(parts[0], 10);
            const m = parseInt(parts[1], 10) - 1;
            const y = parseInt(parts[2], 10);
            if (!isNaN(d) && !isNaN(m) && !isNaN(y)) {
                return { day: d, month: m, year: y };
            }
        }
        return null;
    };

    const parsed = parseDateValue();
    const today = new Date();

    const [currentMonth, setCurrentMonth] = useState(parsed ? parsed.month : today.getMonth());
    const [currentYear, setCurrentYear] = useState(parsed ? parsed.year : today.getFullYear());

    const dropdownRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            const p = parseDateValue();
            if (p) {
                setCurrentMonth(p.month);
                setCurrentYear(p.year);
            }
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 160);
            return () => clearTimeout(timer);
        }
    }, [isOpen]);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    const formatToDDMMYYYY = (day, month, year) => {
        const dd = String(day).padStart(2, '0');
        const mm = String(month + 1).padStart(2, '0');
        return `${dd}-${mm}-${year}`;
    };

    const handleDateClick = (day) => {
        const dateStr = formatToDDMMYYYY(day, currentMonth, currentYear);
        onChange(dateStr);
        setIsOpen(false);
    };

    const handleTodayClick = () => {
        const now = new Date();
        const dateStr = formatToDDMMYYYY(now.getDate(), now.getMonth(), now.getFullYear());
        onChange(dateStr);
        setCurrentMonth(now.getMonth());
        setCurrentYear(now.getFullYear());
        setIsOpen(false);
    };

    // Calendar Calculations
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    const prevMonthDays = [];
    for (let i = firstDayIndex - 1; i >= 0; i--) {
        prevMonthDays.push(daysInPrevMonth - i);
    }

    const currentMonthDays = [];
    for (let i = 1; i <= daysInCurrentMonth; i++) {
        currentMonthDays.push(i);
    }

    const totalCells = prevMonthDays.length + currentMonthDays.length;
    const nextMonthDaysCount = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);
    const nextMonthDays = [];
    for (let i = 1; i <= nextMonthDaysCount; i++) {
        nextMonthDays.push(i);
    }

    const prevMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11);
            setCurrentYear(currentYear - 1);
        } else {
            setCurrentMonth(currentMonth - 1);
        }
    };

    const nextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0);
            setCurrentYear(currentYear + 1);
        } else {
            setCurrentMonth(currentMonth + 1);
        }
    };

    const isCurrentSelected = (d) => {
        return (
            parsed &&
            parsed.day === d &&
            parsed.month === currentMonth &&
            parsed.year === currentYear
        );
    };

    const isToday = (d) => {
        return (
            d === today.getDate() &&
            currentMonth === today.getMonth() &&
            currentYear === today.getFullYear()
        );
    };

    return (
        <div className="relative select-none" ref={dropdownRef}>
            {/* Input Trigger */}
            <div
                onClick={() => setIsOpen(!isOpen)}
                className={`w-full bg-gray-50 border rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition cursor-pointer flex items-center justify-between ${
                    isOpen ? 'border-blue-500 bg-white ring-2 ring-blue-100' : 'border-gray-200 hover:border-gray-300'
                }`}
            >
                <div className="flex items-center gap-2 flex-1">
                    <FaCalendarAlt className="text-blue-600 text-xs shrink-0" />
                    <span className={value ? "text-gray-800 font-semibold text-xs tracking-wider" : "text-gray-400 font-khmer text-xs"}>
                        {value || placeholder}
                    </span>
                </div>

                {value && (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            onChange('');
                        }}
                        className="p-1 rounded-full text-gray-400 hover:text-gray-700 hover:bg-gray-200 transition"
                        title="Clear Date"
                    >
                        <FaTimes className="text-[10px]" />
                    </button>
                )}
            </div>

            {/* Custom UI Calendar Dropdown */}
            {isRendered && (
                <div
                    className={`absolute z-50 left-0 top-full mt-1.5 w-72 bg-white rounded-xl shadow-2xl border border-gray-200 p-3.5 ${
                        isClosing ? 'animate-popup-out' : 'animate-popup'
                    }`}
                    style={{ transformOrigin: 'top left' }}
                >
                    {/* Month / Year Navigator */}
                    <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-100">
                        <button
                            type="button"
                            onClick={prevMonth}
                            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition cursor-pointer"
                        >
                            <FaChevronLeft className="text-xs" />
                        </button>

                        <span className="font-bold text-xs text-gray-800 tracking-wide">
                            {MONTH_NAMES[currentMonth]} {currentYear}
                        </span>

                        <button
                            type="button"
                            onClick={nextMonth}
                            className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition cursor-pointer"
                        >
                            <FaChevronRight className="text-xs" />
                        </button>
                    </div>

                    {/* Days of Week Header */}
                    <div className="grid grid-cols-7 gap-1 text-center mb-1">
                        {DAYS_OF_WEEK.map((d, i) => (
                            <span key={i} className="text-[10px] font-bold text-gray-400 uppercase">
                                {d}
                            </span>
                        ))}
                    </div>

                    {/* Days Grid */}
                    <div className="grid grid-cols-7 gap-1 text-center">
                        {/* Prev Month Days */}
                        {prevMonthDays.map((d, idx) => (
                            <span key={`prev-${idx}`} className="py-1 text-xs text-gray-300 pointer-events-none">
                                {d}
                            </span>
                        ))}

                        {/* Current Month Days */}
                        {currentMonthDays.map((day) => {
                            const selected = isCurrentSelected(day);
                            const todayDay = isToday(day);
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    onClick={() => handleDateClick(day)}
                                    className={`py-1.5 text-xs font-semibold rounded-[5px] transition cursor-pointer ${
                                        selected
                                            ? 'bg-blue-950 text-white shadow-xs font-bold'
                                            : todayDay
                                            ? 'border border-blue-400 text-blue-700 bg-blue-50/50 hover:bg-blue-100'
                                            : 'text-gray-700 hover:bg-gray-100'
                                    }`}
                                >
                                    {day}
                                </button>
                            );
                        })}

                        {/* Next Month Days */}
                        {nextMonthDays.map((d, idx) => (
                            <span key={`next-${idx}`} className="py-1 text-xs text-gray-300 pointer-events-none">
                                {d}
                            </span>
                        ))}
                    </div>

                    {/* Footer: Quick 'Today' Button */}
                    <div className="mt-3 pt-2 border-t border-gray-100 flex items-center justify-between text-[11px]">
                        <button
                            type="button"
                            onClick={handleTodayClick}
                            className="text-blue-700 hover:text-blue-900 font-bold font-khmer transition cursor-pointer hover:underline"
                        >
                            ជ្រើសរើសថ្ងៃនេះ (Today)
                        </button>
                        <span className="text-gray-400">
                            {formatToDDMMYYYY(today.getDate(), today.getMonth(), today.getFullYear())}
                        </span>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ApprovalDatePicker;
