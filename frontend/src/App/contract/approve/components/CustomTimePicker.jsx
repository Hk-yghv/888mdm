import React, { useState, useEffect } from 'react';
import { FaClock, FaHistory } from 'react-icons/fa';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';
import { getAutomaticPeriodForHour } from '../utils/approvalDateRules';

const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => {
    const val = String(i + 1).padStart(2, '0');
    return { value: val, label: `${val} ម៉ោង` };
});

const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => {
    const val = String(i).padStart(2, '0');
    return { value: val, label: `${val} នាទី` };
});

const parseTime = (timeStr) => {
    const match = String(timeStr || '').trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour < 1 || hour > 12 || minute > 59) return null;
    return {
        hour: String(hour).padStart(2, '0'),
        minute: String(minute).padStart(2, '0'),
        period: match[3].toUpperCase()
    };
};

const toMinutes = (hour, minute, period) => (
    (Number(hour) % 12 + (period === 'PM' ? 12 : 0)) * 60 + Number(minute)
);

const CustomTimePicker = ({ value, onChange, minTime = '' }) => {
    // Value format: "hh:mm AM" or "hh:mm PM"
    const parseTimeValue = (timeStr) => {
        if (!timeStr) {
            const now = new Date();
            let h = now.getHours();
            const m = String(now.getMinutes()).padStart(2, '0');
            const p = h >= 12 ? 'PM' : 'AM';
            h = h % 12;
            h = h ? h : 12;
            return {
                hour: String(h).padStart(2, '0'),
                minute: m,
                period: p
            };
        }
        return parseTime(timeStr) || { hour: '12', minute: '00', period: 'AM' };
    };

    const initial = parseTimeValue(value);
    const [hour, setHour] = useState(initial.hour);
    const [minute, setMinute] = useState(initial.minute);
    const [period, setPeriod] = useState(initial.period);
    const minimum = parseTime(minTime);
    const minimumMinutes = minimum ? toMinutes(minimum.hour, minimum.minute, minimum.period) : null;

    useEffect(() => {
        if (value) {
            const parsed = parseTimeValue(value);
            setHour(parsed.hour);
            setMinute(parsed.minute);
            setPeriod(parsed.period);
        }
    }, [value]);

    const updateTime = (newHour, newMinute, newPeriod) => {
        let nextHour = newHour;
        let nextMinute = newMinute;
        let nextPeriod = newPeriod;
        if (minimumMinutes !== null && toMinutes(nextHour, nextMinute, nextPeriod) < minimumMinutes) {
            nextHour = minimum.hour;
            nextMinute = minimum.minute;
            nextPeriod = minimum.period;
        }
        setHour(nextHour);
        setMinute(nextMinute);
        setPeriod(nextPeriod);
        const formatted = `${nextHour}:${nextMinute} ${nextPeriod}`;
        onChange(formatted);
    };

    const handleHourChange = (newHour) => {
        updateTime(newHour, minute, getAutomaticPeriodForHour(newHour, period));
    };

    const handleMinuteChange = (newMinute) => {
        setMinute(newMinute);
        updateTime(hour, newMinute, period);
    };

    const handlePeriodChange = (p) => {
        setPeriod(p);
        updateTime(hour, minute, p);
    };

    const handleSetCurrentTime = () => {
        const now = new Date();
        let h = now.getHours();
        const m = String(now.getMinutes()).padStart(2, '0');
        const p = h >= 12 ? 'PM' : 'AM';
        h = h % 12;
        h = h ? h : 12;
        const formattedHour = String(h).padStart(2, '0');

        updateTime(formattedHour, m, p);
    };

    const availablePeriods = ['AM', 'PM'].filter((candidatePeriod) => (
        minimumMinutes === null
        || toMinutes('11', '59', candidatePeriod) >= minimumMinutes
    ));
    const availableHours = HOUR_OPTIONS.filter((option) => (
        minimumMinutes === null
        || toMinutes(option.value, '59', period) >= minimumMinutes
    ));
    const availableMinutes = MINUTE_OPTIONS.filter((option) => (
        minimumMinutes === null
        || toMinutes(hour, option.value, period) >= minimumMinutes
    ));

    return (
        <div className="space-y-1.5 select-none">
            {/* 3 Selectors: Hour, Minute, AM/PM (No native <select> tags) */}
            <div className="grid grid-cols-12 gap-2 items-center">
                {/* Hour Custom Dropdown */}
                <div className="col-span-5 relative">
                    <CustomSelect
                        value={hour}
                        onChange={handleHourChange}
                        options={availableHours}
                        placeholder="Hour"
                    />
                </div>

                <div className="col-span-1 text-center font-bold text-gray-400 text-sm">
                    :
                </div>

                {/* Minute Custom Dropdown */}
                <div className="col-span-4 relative">
                    <CustomSelect
                        value={minute}
                        onChange={handleMinuteChange}
                        options={availableMinutes}
                        placeholder="Min"
                    />
                </div>

                {/* Period Pill: AM / PM */}
                <div className="col-span-2 flex rounded-[5px] border border-gray-200 overflow-hidden bg-gray-100 p-0.5 h-[38px]">
                    <button
                        type="button"
                        disabled={!availablePeriods.includes('AM')}
                        onClick={() => handlePeriodChange('AM')}
                        className={`flex-1 text-[11px] font-bold rounded transition cursor-pointer flex items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 ${
                            period === 'AM'
                                ? 'bg-blue-950 text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        AM
                    </button>
                    <button
                        type="button"
                        disabled={!availablePeriods.includes('PM')}
                        onClick={() => handlePeriodChange('PM')}
                        className={`flex-1 text-[11px] font-bold rounded transition cursor-pointer flex items-center justify-center disabled:cursor-not-allowed disabled:opacity-40 ${
                            period === 'PM'
                                ? 'bg-blue-950 text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        PM
                    </button>
                </div>
            </div>

            {/* Quick Helper: Current Time Button + Preview */}
            <div className="flex items-center justify-between pt-1">
                <button
                    type="button"
                    onClick={handleSetCurrentTime}
                    className="flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-800 transition cursor-pointer hover:underline"
                >
                    <FaHistory className="text-[10px]" />
                    <span>ម៉ោងបច្ចុប្បន្ន (Current Time)</span>
                </button>
                <div className="flex items-center gap-1.5 text-[11px] text-gray-600">
                    <FaClock className="text-gray-400 text-[10px]" />
                    <span className="font-bold text-blue-950 bg-blue-50/70 border border-blue-200 px-2 py-0.5 rounded tracking-wider">
                        {hour}:{minute} {period}
                    </span>
                </div>
            </div>
        </div>
    );
};

export default CustomTimePicker;
