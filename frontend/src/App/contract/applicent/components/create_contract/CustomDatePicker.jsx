import React, { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { FaCalendarAlt, FaChevronLeft, FaChevronRight, FaTimes } from 'react-icons/fa';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const parseDateParts = (value) => {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
        return { year: value.getFullYear(), month: value.getMonth(), day: value.getDate() };
    }
    const text = String(value || '').trim();
    const dmy = text.match(/^(\d{2})-(\d{2})-(\d{4})$/);
    const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (dmy) return { year: Number(dmy[3]), month: Number(dmy[2]) - 1, day: Number(dmy[1]) };
    if (iso) return { year: Number(iso[1]), month: Number(iso[2]) - 1, day: Number(iso[3]) };
    return null;
};

const CustomDatePicker = ({
    value,
    onChange,
    placeholder = "DD-MM-YYYY",
    valueFormat = 'dmy',
    minDate = '',
    initialViewDate = '',
    disabled = false,
    className = '',
    ariaLabel = 'Choose date',
    dataRequiredField,
    isDateDisabled = () => false,
    getDateClassName = () => '',
}) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isRendered, setIsRendered] = useState(false);
    const [isClosing, setIsClosing] = useState(false);
    const [viewMode, setViewMode] = useState('days'); // 'days' | 'months' | 'years'
    const [openUpwards, setOpenUpwards] = useState(false);

    // Parse dates in the configured value format.
    const parseDateValue = () => {
        if (!value) return null;
        const parts = valueFormat === 'iso'
            ? String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/)?.slice(1).map(Number)
            : String(value).match(/^(\d{2})-(\d{2})-(\d{4})$/)?.slice(1).map(Number);
        if (!parts) return null;
        const [year, month, day] = valueFormat === 'iso'
            ? parts
            : [parts[2], parts[1], parts[0]];
        const date = new Date(year, month - 1, day);
        if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
        return { day, month: month - 1, year };
    };

    const parsed = parseDateValue();
    const minimumDate = parseDateParts(minDate);
    const initialViewDateParts = parseDateParts(initialViewDate);
    const displayValue = parsed
        ? `${String(parsed.day).padStart(2, '0')}-${String(parsed.month + 1).padStart(2, '0')}-${parsed.year}`
        : value;
    const today = new Date();
    const initialCalendarDate = parsed || initialViewDateParts || { month: today.getMonth(), year: today.getFullYear() };

    // Default to parsed year/month, initial view date, or current date
    const [currentMonth, setCurrentMonth] = useState(initialCalendarDate.month);
    const [currentYear, setCurrentYear] = useState(initialCalendarDate.year);
    const [yearBase, setYearBase] = useState(Math.floor(initialCalendarDate.year / 12) * 12);

    const dropdownRef = useRef(null);
    const calendarRef = useRef(null);
    const [popupStyle, setPopupStyle] = useState({});

    const updatePopupPosition = () => {
        const trigger = dropdownRef.current;
        if (!trigger) return;
        const rect = trigger.getBoundingClientRect();
        const popupWidth = 304;
        const popupHeight = 360;
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        const shouldOpenUpwards = spaceBelow < popupHeight && spaceAbove > spaceBelow;
        const viewportWidth = document.documentElement.clientWidth;
        const preferredTop = shouldOpenUpwards
            ? rect.top - popupHeight - 6
            : rect.bottom + 6;
        setOpenUpwards(shouldOpenUpwards);
        setPopupStyle({
            position: 'fixed',
            left: Math.max(8, Math.min(rect.left, viewportWidth - popupWidth - 8)),
            top: Math.max(8, Math.min(preferredTop, window.innerHeight - popupHeight - 8)),
            zIndex: 140,
        });
    };

    // Sync state when open
    useEffect(() => {
        if (disabled && isOpen) {
            setIsOpen(false);
            return undefined;
        }
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            const p = parseDateValue();
            const selectedParts = p || initialViewDateParts || { day: today.getDate(), month: today.getMonth(), year: today.getFullYear() };
            const selectedIsBeforeMinimum = minimumDate
                && (selectedParts.year < minimumDate.year
                    || (selectedParts.year === minimumDate.year && selectedParts.month < minimumDate.month)
                    || (selectedParts.year === minimumDate.year && selectedParts.month === minimumDate.month
                        && selectedParts.day < minimumDate.day));
            const initialMonth = selectedIsBeforeMinimum ? minimumDate.month : selectedParts.month;
            const initialYear = selectedIsBeforeMinimum ? minimumDate.year : selectedParts.year;
            setCurrentMonth(initialMonth);
            setCurrentYear(initialYear);
            setYearBase(Math.floor(initialYear / 12) * 12);
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
                setViewMode('days');
            }, 160);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered, disabled, value, valueFormat, minDate, initialViewDate]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const reposition = () => updatePopupPosition();
        reposition();
        window.addEventListener('resize', reposition);
        window.addEventListener('scroll', reposition, true);
        return () => {
            window.removeEventListener('resize', reposition);
            window.removeEventListener('scroll', reposition, true);
        };
    }, [isOpen]);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            const isTrigger = dropdownRef.current?.contains(event.target);
            const isCalendar = calendarRef.current?.contains(event.target);
            if (!isTrigger && !isCalendar) {
                setIsOpen(false);
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    // Format date string as dd-mm-yyyy
    const formatDateValue = (day, month, year) => {
        const dd = String(day).padStart(2, '0');
        const mm = String(month + 1).padStart(2, '0');
        return valueFormat === 'iso' ? `${year}-${mm}-${dd}` : `${dd}-${mm}-${year}`;
    };

    // Date Click
    const handleDateClick = (day) => {
        const dateStr = formatDateValue(day, currentMonth, currentYear);
        onChange(dateStr);
        setIsOpen(false);
    };

    // Quick Clear
    const handleClear = (e) => {
        e.stopPropagation();
        if (!disabled) onChange('');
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

    return (
        <div className={`relative select-none ${className}`} ref={dropdownRef}>
            {/* Input Trigger */}
            <div className={`flex w-full items-center justify-between rounded-[5px] border px-3.5 py-2 text-sm text-gray-800 transition ${
                disabled ? 'border-gray-200 bg-gray-100' : isOpen ? 'border-blue-500 bg-white ring-2 ring-blue-100' : 'border-gray-200 bg-gray-50 hover:border-gray-300'
            }`}>
                <button
                    type="button"
                    data-required-field={dataRequiredField}
                    aria-label={ariaLabel}
                    aria-expanded={isOpen}
                    aria-haspopup="dialog"
                    onClick={() => !disabled && setIsOpen(!isOpen)}
                    disabled={disabled}
                    className={`flex min-w-0 flex-1 items-center gap-2 text-left ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
                >
                    <FaCalendarAlt className="shrink-0 text-xs text-gray-400" />
                    <span className={`truncate ${value ? "font-medium text-gray-800" : "font-khmer text-gray-400"}`}>
                        {displayValue || placeholder}
                    </span>
                </button>
                {value && !disabled && (
                    <button
                        type="button"
                        onClick={handleClear}
                        className="ml-2 rounded-full p-1 text-gray-400 transition hover:bg-gray-200 hover:text-gray-700"
                        title="Clear Date"
                    >
                        <FaTimes className="text-[10px]" />
                    </button>
                )}
            </div>

            {/* Custom Calendar Dropdown Popup */}
            {isRendered && createPortal(
                <div
                    ref={calendarRef}
                    className={`w-76 rounded-xl border border-gray-200 bg-white p-4 shadow-xl ${
                        isClosing ? 'animate-popup-out' : 'animate-popup'
                    }`}
                    style={{ ...popupStyle, transformOrigin: openUpwards ? 'bottom left' : 'top left' }}
                >
                    {/* Header Navigation */}
                    {viewMode === 'days' && (
                        <div className="flex items-center justify-between mb-3 px-1">
                            <button
                                type="button"
                                onClick={() => {
                                    if (currentMonth === 0) {
                                        setCurrentMonth(11);
                                        setCurrentYear(prev => prev - 1);
                                    } else {
                                        setCurrentMonth(prev => prev - 1);
                                    }
                                }}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Previous Month"
                            >
                                <FaChevronLeft className="text-xs" />
                            </button>

                            <div className="flex items-center gap-1 text-sm font-semibold text-gray-800">
                                <button
                                    type="button"
                                    onClick={() => setViewMode('months')}
                                    className="hover:bg-blue-50 hover:text-blue-600 px-2 py-0.5 rounded cursor-pointer transition"
                                    title="Choose Month"
                                >
                                    {MONTH_NAMES[currentMonth]}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setYearBase(Math.floor(currentYear / 12) * 12);
                                        setViewMode('years');
                                    }}
                                    className="hover:bg-blue-50 hover:text-blue-600 px-2 py-0.5 rounded cursor-pointer transition"
                                    title="Choose Year"
                                >
                                    {currentYear}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => {
                                    if (currentMonth === 11) {
                                        setCurrentMonth(0);
                                        setCurrentYear(prev => prev + 1);
                                    } else {
                                        setCurrentMonth(prev => prev + 1);
                                    }
                                }}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Next Month"
                            >
                                <FaChevronRight className="text-xs" />
                            </button>
                        </div>
                    )}

                    {viewMode === 'months' && (
                        <div className="flex items-center justify-between mb-3 px-1">
                            <button
                                type="button"
                                onClick={() => setCurrentYear(prev => prev - 1)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Previous Year"
                            >
                                <FaChevronLeft className="text-xs" />
                            </button>

                            <div className="flex items-center gap-1 text-sm font-semibold text-gray-800">
                                <span className="text-gray-400 font-normal text-xs">Year</span>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setYearBase(Math.floor(currentYear / 12) * 12);
                                        setViewMode('years');
                                    }}
                                    className="hover:bg-blue-50 hover:text-blue-600 px-2 py-0.5 rounded cursor-pointer transition text-blue-600 font-bold"
                                    title="Choose Year"
                                >
                                    {currentYear}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => setCurrentYear(prev => prev + 1)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Next Year"
                            >
                                <FaChevronRight className="text-xs" />
                            </button>
                        </div>
                    )}

                    {viewMode === 'years' && (
                        <div className="flex items-center justify-between mb-3 px-1">
                            <button
                                type="button"
                                onClick={() => setYearBase(prev => prev - 12)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Previous 12 Years"
                            >
                                <FaChevronLeft className="text-xs" />
                            </button>

                            <div className="text-sm font-semibold text-gray-800">
                                {yearBase} - {yearBase + 11}
                            </div>

                            <button
                                type="button"
                                onClick={() => setYearBase(prev => prev + 12)}
                                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-600 cursor-pointer transition active:scale-90"
                                title="Next 12 Years"
                            >
                                <FaChevronRight className="text-xs" />
                            </button>
                        </div>
                    )}

                    {/* View: Months Grid */}
                    {viewMode === 'months' && (
                        <div className="grid grid-cols-4 gap-2 py-2 min-h-[190px] items-center">
                            {MONTH_NAMES.map((name, index) => {
                                const isSelectedMonth = currentMonth === index;
                                return (
                                    <button
                                        key={name}
                                        type="button"
                                        onClick={() => {
                                            setCurrentMonth(index);
                                            setViewMode('days');
                                        }}
                                        className={`h-10 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center ${
                                            isSelectedMonth
                                                ? 'bg-blue-600 text-white font-bold shadow-sm'
                                                : 'hover:bg-blue-50 hover:text-blue-600 text-gray-700 bg-gray-50'
                                        }`}
                                    >
                                        {name.slice(0, 3)}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* View: Years Grid */}
                    {viewMode === 'years' && (
                        <div className="grid grid-cols-4 gap-2 py-2 min-h-[190px] items-center">
                            {Array.from({ length: 12 }, (_, i) => yearBase + i).map((year) => {
                                const isSelectedYear = currentYear === year;
                                return (
                                    <button
                                        key={year}
                                        type="button"
                                        onClick={() => {
                                            setCurrentYear(year);
                                            setViewMode('months');
                                        }}
                                        className={`h-10 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center ${
                                            isSelectedYear
                                                ? 'bg-blue-600 text-white font-bold shadow-sm'
                                                : 'hover:bg-blue-50 hover:text-blue-600 text-gray-700 bg-gray-50'
                                        }`}
                                    >
                                        {year}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    {/* View: Days Grid */}
                    {viewMode === 'days' && (
                        <>
                            {/* Days of Week Headers */}
                            <div className="grid grid-cols-7 gap-1 text-center mb-1">
                                {DAYS_OF_WEEK.map((d, index) => (
                                    <div key={index} className="text-[11px] font-semibold text-gray-400 py-1">
                                        {d}
                                    </div>
                                ))}
                            </div>

                            {/* Calendar Days */}
                            <div className="grid grid-cols-7 gap-y-1 gap-x-0.5 text-center text-xs min-h-[170px]">
                                {prevMonthDays.map((day, index) => (
                                    <div
                                        key={`prev-${index}`}
                                        className="h-7.5 flex items-center justify-center text-gray-300 cursor-default"
                                    >
                                        {day}
                                    </div>
                                ))}

                                {currentMonthDays.map((day) => {
                                    const isSelected = parsed &&
                                        parsed.day === day &&
                                        parsed.month === currentMonth &&
                                        parsed.year === currentYear;
                                    const dateValue = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                                    const isCustomDisabled = isDateDisabled(dateValue);
                                    const isBeforeMinimum = minimumDate
                                        && (currentYear < minimumDate.year
                                            || (currentYear === minimumDate.year && currentMonth < minimumDate.month)
                                            || (currentYear === minimumDate.year && currentMonth === minimumDate.month
                                                && day < minimumDate.day));

                                    return (
                                        <button
                                            key={`cur-${day}`}
                                            type="button"
                                            onClick={() => handleDateClick(day)}
                                            disabled={Boolean(isBeforeMinimum || isCustomDisabled)}
                                            className={`h-7.5 flex items-center justify-center text-xs rounded-lg transition-colors select-none disabled:cursor-not-allowed disabled:text-gray-300 ${getDateClassName(dateValue)} ${
                                                isSelected
                                                    ? 'bg-blue-600 text-white font-bold shadow-sm'
                                                    : isBeforeMinimum ? 'text-gray-300' : isCustomDisabled ? 'text-gray-700' : 'cursor-pointer hover:bg-blue-50 text-gray-700'
                                            }`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}

                                {nextMonthDays.map((day, index) => (
                                    <div
                                        key={`next-${index}`}
                                        className="h-7.5 flex items-center justify-center text-gray-300 cursor-default"
                                    >
                                        {day}
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    {/* Footer: Today button & Clear */}
                    <div className="mt-3 pt-2.5 border-t border-gray-100 flex items-center justify-between">
                        <button
                            type="button"
                            disabled={Boolean(minimumDate && (
                                today.getFullYear() < minimumDate.year
                                || (today.getFullYear() === minimumDate.year && today.getMonth() < minimumDate.month)
                                || (today.getFullYear() === minimumDate.year && today.getMonth() === minimumDate.month
                                    && today.getDate() < minimumDate.day)
                            ))}
                            onClick={() => {
                                const now = new Date();
                                const dateStr = formatDateValue(now.getDate(), now.getMonth(), now.getFullYear());
                                onChange(dateStr);
                                setIsOpen(false);
                            }}
                            className="text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-0.5 rounded cursor-pointer transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => setIsOpen(false)}
                            className="text-xs text-gray-500 hover:text-gray-700 font-medium px-2 py-0.5 rounded cursor-pointer transition hover:bg-gray-100"
                        >
                            Close
                        </button>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default CustomDatePicker;
