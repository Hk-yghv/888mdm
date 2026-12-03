import React, { useState, useEffect } from 'react';
import { FaClock, FaHistory } from 'react-icons/fa';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';

const HOUR_OPTIONS = Array.from({ length: 12 }, (_, i) => {
    const val = String(i + 1).padStart(2, '0');
    return { value: val, label: `${val} ម៉ោង` };
});

const MINUTE_OPTIONS = Array.from({ length: 60 }, (_, i) => {
    const val = String(i).padStart(2, '0');
    return { value: val, label: `${val} នាទី` };
});

const CustomTimePicker = ({ value, onChange }) => {
    // Value format: "hh:mm AM" or "hh:mm PM"
    const parseTime = (timeStr) => {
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
        const [timePart, periodPart] = timeStr.trim().split(' ');
        const [h, m] = (timePart || '12:00').split(':');
        return {
            hour: (h || '12').padStart(2, '0'),
            minute: (m || '00').padStart(2, '0'),
            period: periodPart === 'PM' ? 'PM' : 'AM'
        };
    };

    const initial = parseTime(value);
    const [hour, setHour] = useState(initial.hour);
    const [minute, setMinute] = useState(initial.minute);
    const [period, setPeriod] = useState(initial.period);

    useEffect(() => {
        if (value) {
            const parsed = parseTime(value);
            setHour(parsed.hour);
            setMinute(parsed.minute);
            setPeriod(parsed.period);
        }
    }, [value]);

    const updateTime = (newHour, newMinute, newPeriod) => {
        const formatted = `${newHour}:${newMinute} ${newPeriod}`;
        onChange(formatted);
    };

    const handleHourChange = (newHour) => {
        setHour(newHour);
        updateTime(newHour, minute, period);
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

        setHour(formattedHour);
        setMinute(m);
        setPeriod(p);
        updateTime(formattedHour, m, p);
    };

    return (
        <div className="space-y-1.5 select-none">
            {/* 3 Selectors: Hour, Minute, AM/PM (No native <select> tags) */}
            <div className="grid grid-cols-12 gap-2 items-center">
                {/* Hour Custom Dropdown */}
                <div className="col-span-5 relative">
                    <CustomSelect
                        value={hour}
                        onChange={handleHourChange}
                        options={HOUR_OPTIONS}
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
                        options={MINUTE_OPTIONS}
                        placeholder="Min"
                    />
                </div>

                {/* Period Pill: AM / PM */}
                <div className="col-span-2 flex rounded-[5px] border border-gray-200 overflow-hidden bg-gray-100 p-0.5 h-[38px]">
                    <button
                        type="button"
                        onClick={() => handlePeriodChange('AM')}
                        className={`flex-1 text-[11px] font-bold rounded transition cursor-pointer flex items-center justify-center ${
                            period === 'AM'
                                ? 'bg-blue-950 text-white shadow-xs'
                                : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        AM
                    </button>
                    <button
                        type="button"
                        onClick={() => handlePeriodChange('PM')}
                        className={`flex-1 text-[11px] font-bold rounded transition cursor-pointer flex items-center justify-center ${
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
