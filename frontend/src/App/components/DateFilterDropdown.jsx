import React, { useState, useRef, useEffect } from 'react';
import { FaCalendarAlt, FaChevronLeft, FaChevronRight, FaFilter, FaTimes } from 'react-icons/fa';
import { IoChevronDownOutline } from 'react-icons/io5';

const MONTH_NAMES = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
];

const DAYS_OF_WEEK = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const formatDate = (date) => {
    if (!date) return '';
    const d = String(date.getDate()).padStart(2, '0');
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const y = date.getFullYear();
    return `${d}/${m}/${y}`;
};

const isSameDay = (d1, d2) => {
    if (!d1 || !d2) return false;
    return (
        d1.getFullYear() === d2.getFullYear() &&
        d1.getMonth() === d2.getMonth() &&
        d1.getDate() === d2.getDate()
    );
};

const DateFilterDropdown = ({ onFilter, align = 'right', initialRange }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [isRendered, setIsRendered] = useState(false);
    const [isClosing, setIsClosing] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 160);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered]);

    // Selected range (actual applied filter)
    const [appliedRange, setAppliedRange] = useState(() => ({
        start: initialRange?.start || null,
        end: initialRange?.end || null,
    }));

    // Active field being selected: 'from' or 'to'
    const [activeField, setActiveField] = useState('from');

    // Calendar view mode: 'days' | 'months' | 'years'
    const [viewMode, setViewMode] = useState('days');

    // Temporary range while picking inside calendar
    const [startDate, setStartDate] = useState(initialRange?.start || null);
    const [endDate, setEndDate] = useState(initialRange?.end || null);
    const [hoverDate, setHoverDate] = useState(null);

    // Calendar navigation
    const today = new Date();
    const [currentMonth, setCurrentMonth] = useState(today.getMonth());
    const [currentYear, setCurrentYear] = useState(today.getFullYear());
    const [yearBase, setYearBase] = useState(Math.floor(today.getFullYear() / 12) * 12);

    const dropdownRef = useRef(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsOpen(false);
                setViewMode('days');
            }
        };
        if (isOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [isOpen]);

    // When opening dropdown, sync state
    const handleToggleOpen = () => {
        if (!isOpen) {
            setViewMode('days');
            if (!startDate) {
                setActiveField('from');
            } else if (!endDate) {
                setActiveField('to');
            }
        }
        setIsOpen(!isOpen);
    };

    // Navigate Month
    const handlePrevMonth = () => {
        if (currentMonth === 0) {
            setCurrentMonth(11);
            setCurrentYear(prev => prev - 1);
        } else {
            setCurrentMonth(prev => prev - 1);
        }
    };

    const handleNextMonth = () => {
        if (currentMonth === 11) {
            setCurrentMonth(0);
            setCurrentYear(prev => prev + 1);
        } else {
            setCurrentMonth(prev => prev + 1);
        }
    };

    // Date Click according to Active Field ('from' or 'to')
    const handleDateClick = (day) => {
        const clickedDate = new Date(currentYear, currentMonth, day);

        if (activeField === 'from') {
            setStartDate(clickedDate);
            // If already have an endDate that is earlier than the new startDate, reset it
            if (endDate && clickedDate > endDate) {
                setEndDate(null);
            }
            // Automatically advance to 'to' so user can pick the second date
            setActiveField('to');
        } else {
            // activeField === 'to'
            if (startDate && clickedDate < startDate) {
                // If clicked date is before startDate, update startDate and stay on 'to'
                setStartDate(clickedDate);
                setEndDate(null);
                setActiveField('to');
            } else {
                setEndDate(clickedDate);
            }
        }
    };

    // Quick Presets
    const handlePreset = (type) => {
        const now = new Date();
        let s = new Date(now);
        let e = new Date(now);

        if (type === 'all') {
            setStartDate(null);
            setEndDate(null);
            setActiveField('from');
            setViewMode('days');
            setAppliedRange({ start: null, end: null });
            setIsOpen(false);
            onFilter?.({ start: null, end: null });
            return;
        }

        if (type === 'today') {
            s = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            e = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        } else if (type === 'this_week') {
            const dayOfWeek = now.getDay();
            const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
            s = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToMonday);
            e = new Date(s.getFullYear(), s.getMonth(), s.getDate() + 6);
        } else if (type === 'this_month') {
            s = new Date(now.getFullYear(), now.getMonth(), 1);
            e = new Date(now.getFullYear(), now.getMonth() + 1, 0);
        }

        setStartDate(s);
        setEndDate(e);
        setActiveField('to');
        setCurrentMonth(e.getMonth());
        setCurrentYear(e.getFullYear());
        setViewMode('days');
    };

    // Apply Filter
    const handleApply = () => {
        const range = {
            start: startDate,
            end: endDate || startDate
        };
        setAppliedRange(range);
        setIsOpen(false);
        setViewMode('days');
        if (onFilter) {
            onFilter(range);
        }
    };

    // Reset Filter
    const handleReset = (e) => {
        if (e) e.stopPropagation();
        setStartDate(null);
        setEndDate(null);
        setActiveField('from');
        setViewMode('days');
        setAppliedRange({ start: null, end: null });
        if (onFilter) {
            onFilter({ start: null, end: null });
        }
    };

    // Calendar Calculations
    const firstDayIndex = new Date(currentYear, currentMonth, 1).getDay();
    const daysInCurrentMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(currentYear, currentMonth, 0).getDate();

    // Days grid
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

    // Check Range helper
    const isInRange = (date) => {
        if (startDate && endDate) {
            return date > startDate && date < endDate;
        }
        if (activeField === 'to' && startDate && !endDate && hoverDate) {
            if (hoverDate > startDate) {
                return date > startDate && date <= hoverDate;
            }
        }
        return false;
    };

    return (
        <div className="relative inline-block select-none" ref={dropdownRef}>
            {/* Trigger Button */}
            <button
                type="button"
                onClick={handleToggleOpen}
                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm font-medium transition cursor-pointer ${appliedRange.start
                    ? 'bg-blue-50 text-blue-900 border-blue-300 hover:bg-blue-100'
                    : 'bg-gray-100 hover:bg-gray-200 text-gray-700 border-transparent hover:border-gray-300'
                    }`}
            >
                <FaCalendarAlt className={appliedRange.start ? 'text-blue-600 text-sm' : 'text-gray-400 text-sm'} />

                <span>
                    {appliedRange.start
                        ? `${formatDate(appliedRange.start)} - ${formatDate(appliedRange.end || appliedRange.start)}`
                        : 'Filter Date'}
                </span>

                {appliedRange.start ? (
                    <span
                        onClick={handleReset}
                        className="p-0.5 rounded-full hover:bg-blue-200 text-blue-700 ml-1 transition"
                        title="Clear date"
                    >
                        <FaTimes className="text-xs" />
                    </span>
                ) : (
                    <IoChevronDownOutline
                        className={`text-gray-500 text-sm transition-transform duration-200 ${isOpen ? 'rotate-180' : 'rotate-0'
                            }`}
                    />
                )}
            </button>

            {/* Dropdown Menu */}
            {isRendered && (
                <div className={`absolute ${align === 'left' ? 'left-0' : 'right-0'} mt-2 z-50 w-84 bg-white rounded-xl shadow-xl border border-gray-200 p-4 ${isClosing ? 'animate-popup-out' : 'animate-popup'
                    }`}>

                    {/* Interactive Selectors for From and To */}
                    <div className="grid grid-cols-2 gap-2 mb-3">
                        {/* FROM Selector Button */}
                        <button
                            type="button"
                            onClick={() => {
                                setActiveField('from');
                                setViewMode('days');
                                if (startDate) {
                                    setCurrentMonth(startDate.getMonth());
                                    setCurrentYear(startDate.getFullYear());
                                }
                            }}
                            className={`p-2 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${activeField === 'from'
                                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-100 shadow-sm'
                                : 'bg-gray-50 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
                                }`}
                        >
                            <div className="flex items-center justify-between w-full mb-1">
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${activeField === 'from' ? 'text-blue-600' : 'text-gray-400'
                                    }`}>
                                    From Date
                                </span>
                                {activeField === 'from' && (
                                    <span className="flex h-2 w-2 relative">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
                                    </span>
                                )}
                            </div>
                            <span className={`text-xs font-semibold ${startDate ? 'text-gray-800' : 'text-gray-400 italic'
                                }`}>
                                {startDate ? formatDate(startDate) : 'Select date'}
                            </span>
                        </button>

                        {/* TO Selector Button */}
                        <button
                            type="button"
                            onClick={() => {
                                setActiveField('to');
                                setViewMode('days');
                                if (endDate) {
                                    setCurrentMonth(endDate.getMonth());
                                    setCurrentYear(endDate.getFullYear());
                                }
                            }}
                            className={`p-2 rounded-lg border text-left transition cursor-pointer flex flex-col justify-between ${activeField === 'to'
                                ? 'bg-blue-50 border-blue-500 ring-2 ring-blue-100 shadow-sm'
                                : 'bg-gray-50 border-gray-200 hover:bg-gray-100 hover:border-gray-300'
                                }`}
                        >
                            <div className="flex items-center justify-between w-full mb-1">
                                <span className={`text-[10px] font-bold uppercase tracking-wider ${activeField === 'to' ? 'text-blue-600' : 'text-gray-400'
                                    }`}>
                                    To Date
                                </span>
                                {activeField === 'to' && (
                                    <span className="flex h-2 w-2 relative">
                                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-blue-400 opacity-75"></span>
                                        <span className="relative inline-flex rounded-full h-2 w-2 bg-blue-600"></span>
                                    </span>
                                )}
                            </div>
                            <span className={`text-xs font-semibold ${endDate ? 'text-gray-800' : 'text-gray-400 italic'
                                }`}>
                                {endDate ? formatDate(endDate) : 'Select date'}
                            </span>
                        </button>
                    </div>

                    {/* Quick Presets */}
                    <div className="grid grid-cols-4 gap-1 mb-3">
                        <button
                            type="button"
                            onClick={() => handlePreset('today')}
                            className="py-1 px-1.5 text-[11px] font-medium bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded transition text-gray-600 cursor-pointer"
                        >
                            Today
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePreset('this_week')}
                            className="py-1 px-1.5 text-[11px] font-medium bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded transition text-gray-600 cursor-pointer"
                        >
                            This Week
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePreset('this_month')}
                            className="py-1 px-1.5 text-[11px] font-medium bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded transition text-gray-600 cursor-pointer"
                        >
                            This Month
                        </button>
                        <button
                            type="button"
                            onClick={() => handlePreset('all')}
                            className="py-1 px-1.5 text-[11px] font-medium bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded transition text-gray-600 cursor-pointer"
                        >
                            All
                        </button>
                    </div>

                    {/* Navigation Header */}
                    {viewMode === 'days' && (
                        <div className="flex items-center justify-between mb-3 px-1">
                            <button
                                type="button"
                                onClick={handlePrevMonth}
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
                                onClick={handleNextMonth}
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
                                <span className="text-gray-500 font-normal text-xs">Select Month for</span>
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
                        <div className="grid grid-cols-3 gap-2 py-2 min-h-[216px] items-center">
                            {MONTH_NAMES.map((name, index) => {
                                const isSelectedMonth = currentMonth === index;
                                const isCurrentActualMonth =
                                    today.getMonth() === index && today.getFullYear() === currentYear;

                                return (
                                    <button
                                        key={name}
                                        type="button"
                                        onClick={() => {
                                            setCurrentMonth(index);
                                            setViewMode('days'); // បើជ្រើសខែគឺឱ្យវាទៅជ្រើសថ្ងៃតែម្តង
                                        }}
                                        className={`date-filter-calendar-option h-11 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center ${isSelectedMonth
                                            ? 'date-filter-calendar-option--selected bg-blue-600 text-white font-bold shadow-sm'
                                            : isCurrentActualMonth
                                                ? 'border border-blue-500 text-blue-600 font-semibold'
                                                : 'text-gray-700 bg-gray-50'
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
                        <div className="grid grid-cols-3 gap-2 py-2 min-h-[216px] items-center">
                            {Array.from({ length: 12 }, (_, i) => yearBase + i).map((year) => {
                                const isSelectedYear = currentYear === year;
                                const isCurrentActualYear = today.getFullYear() === year;

                                return (
                                    <button
                                        key={year}
                                        type="button"
                                        onClick={() => {
                                            setCurrentYear(year);
                                            setViewMode('months'); // តែបើជ្រើសឆ្នាំហើយគឺវាត្រូវឱ្យជ្រើសខែហើយបានទៅថ្ងៃតាមក្រោយ
                                        }}
                                        className={`date-filter-calendar-option h-11 rounded-lg text-xs font-medium transition cursor-pointer flex items-center justify-center ${isSelectedYear
                                            ? 'date-filter-calendar-option--selected bg-blue-600 text-white font-bold shadow-sm'
                                            : isCurrentActualYear
                                                ? 'border border-blue-500 text-blue-600 font-semibold'
                                                : 'text-gray-700 bg-gray-50'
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

                            {/* Calendar Days Grid */}
                            <div className="grid grid-cols-7 gap-y-1 gap-x-0.5 text-center text-xs min-h-[190px]">
                                {/* Previous Month Days */}
                                {prevMonthDays.map((day, index) => (
                                    <div
                                        key={`prev-${index}`}
                                        className="h-8 flex items-center justify-center text-gray-300 cursor-default"
                                    >
                                        {day}
                                    </div>
                                ))}

                                {/* Current Month Days */}
                                {currentMonthDays.map((day) => {
                                    const dateObj = new Date(currentYear, currentMonth, day);
                                    const isStart = isSameDay(dateObj, startDate);
                                    const isEnd = isSameDay(dateObj, endDate);
                                    const inRange = isInRange(dateObj);
                                    const isTodayDate = isSameDay(dateObj, today);

                                    let cellStyle = 'text-gray-700 rounded-lg';

                                    if (isStart && isEnd) {
                                        cellStyle = 'date-filter-calendar-option--selected bg-blue-500 text-white font-bold rounded-lg shadow-sm';
                                    } else if (isStart) {
                                        cellStyle = 'date-filter-calendar-option--selected bg-blue-500 text-white font-bold rounded-l-lg rounded-r-none shadow-sm';
                                    } else if (isEnd) {
                                        cellStyle = 'date-filter-calendar-option--selected bg-blue-500 text-white font-bold rounded-r-lg rounded-l-none shadow-sm';
                                    } else if (inRange) {
                                        cellStyle = 'date-filter-calendar-range bg-blue-50 text-blue-900 rounded-none';
                                    } else if (isTodayDate) {
                                        cellStyle = 'border border-blue-500 font-bold text-blue-600 rounded-lg';
                                    }

                                    return (
                                        <button
                                            key={`cur-${day}`}
                                            type="button"
                                            onClick={() => handleDateClick(day)}
                                            onMouseEnter={() => setHoverDate(dateObj)}
                                            onMouseLeave={() => setHoverDate(null)}
                                            className={`date-filter-calendar-option h-8 flex items-center justify-center text-xs transition-colors cursor-pointer select-none ${cellStyle}`}
                                        >
                                            {day}
                                        </button>
                                    );
                                })}

                                {/* Next Month Days */}
                                {nextMonthDays.map((day, index) => (
                                    <div
                                        key={`next-${index}`}
                                        className="h-8 flex items-center justify-center text-gray-300 cursor-default"
                                    >
                                        {day}
                                    </div>
                                ))}
                            </div>
                        </>
                    )}

                    {/* Footer Actions */}
                    <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => {
                                setStartDate(null);
                                setEndDate(null);
                                setActiveField('from');
                                setViewMode('days');
                            }}
                            className="text-xs text-gray-500 hover:text-gray-800 font-medium px-2 py-1 rounded cursor-pointer transition hover:bg-gray-100"
                        >
                            Reset
                        </button>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => {
                                    setIsOpen(false);
                                    setViewMode('days');
                                }}
                                className="text-xs text-gray-500 hover:text-gray-700 font-medium px-3 py-1.5 rounded-[5px] border border-gray-200 cursor-pointer hover:bg-gray-50 transition"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleApply}
                                disabled={!startDate}
                                className={`flex items-center gap-1.5 text-xs font-medium px-4 py-1.5 rounded-[5px] transition duration-200 shadow-sm cursor-pointer ${startDate
                                    ? 'bg-blue-950 text-white hover:bg-blue-800 active:scale-95'
                                    : 'bg-gray-200 text-gray-400 cursor-not-allowed'
                                    }`}
                            >
                                <FaFilter className="text-[10px]" />
                                Filter
                            </button>
                        </div>
                    </div>

                </div>
            )}
        </div>
    );
};

export default DateFilterDropdown;
