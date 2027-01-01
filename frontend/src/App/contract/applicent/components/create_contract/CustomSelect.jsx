import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { FaChevronDown, FaCheck } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';

/**
 * CustomSelect — reusable styled dropdown (no native <select>)
 *
 * Props:
 *   value       — currently selected value (string)
 *   onChange    — (value: string) => void
 *   options     — array of { value: string, label: string }
 *   placeholder — text shown when nothing is selected
 *   className   — optional extra wrapper class
 *   disabled    — prevent opening the dropdown
 *   clearable   — show a clear button when a value is selected
 *   showArrow   — show the dropdown chevron
 *   multiple    — allow selecting multiple options
 *   maxSelections — optional limit for multiple selection
 */
const CustomSelect = ({
    id,
    dataRequiredField,
    value,
    onChange,
    options = [],
    placeholder = 'Select...',
    className = '',
    disabled = false,
    clearable = false,
    showArrow = true,
    ariaLabel,
    ariaRequired = false,
    multiple = false,
    maxSelections,
    portal = true,
}) => {
    const [isOpen, setIsOpen]         = useState(false);
    const [isRendered, setIsRendered] = useState(false);
    const [isClosing, setIsClosing]   = useState(false);
    const [menuPosition, setMenuPosition] = useState(null);
    const wrapperRef = useRef(null);
    const menuRef = useRef(null);

    /* ── open ── */
    const open = () => {
        setIsRendered(true);
        setIsClosing(false);
        setIsOpen(true);
    };

    /* ── close (with exit animation) ── */
    const close = () => {
        setIsClosing(true);
        setTimeout(() => {
            setIsOpen(false);
            setIsRendered(false);
            setIsClosing(false);
        }, 160);
    };

    const toggle = () => {
        if (disabled) return;
        if (isOpen) close();
        else open();
    };

    useEffect(() => {
        if (disabled && isOpen) {
            setIsOpen(false);
            setIsRendered(false);
            setIsClosing(false);
        }
    }, [disabled, isOpen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const updatePosition = () => {
            if (!wrapperRef.current) return;
            const rect = wrapperRef.current.getBoundingClientRect();
            setMenuPosition({
                top: rect.bottom + 4,
                left: rect.left,
                width: rect.width,
                maxHeight: Math.max(96, window.innerHeight - rect.bottom - 12),
            });
        };
        updatePosition();
        window.addEventListener('resize', updatePosition);
        document.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            document.removeEventListener('scroll', updatePosition, true);
        };
    }, [isOpen]);

    useEffect(() => {
        if (!isOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape') close();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen]);

    /* ── close on outside click ── */
    useEffect(() => {
        const handler = (e) => {
            const clickedTrigger = wrapperRef.current?.contains(e.target);
            const clickedMenu = menuRef.current?.contains(e.target);
            if (!clickedTrigger && !clickedMenu) {
                if (isOpen) close();
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, [isOpen]);

    /* ── select an option ── */
    const selectedValues = multiple
        ? (Array.isArray(value) ? value : value ? [value] : [])
        : value ? [value] : [];
    const selectedLabel = multiple
        ? options.filter((option) => selectedValues.includes(option.value)).map((option) => option.label).join(', ')
        : options.find((option) => option.value === value)?.label ?? '';

    const select = (optValue) => {
        if (multiple) {
            const isSelected = selectedValues.includes(optValue);
            if (!isSelected && maxSelections && selectedValues.length >= maxSelections) return;
            onChange(isSelected
                ? selectedValues.filter((selectedValue) => selectedValue !== optValue)
                : [...selectedValues, optValue]);
            return;
        }
        onChange(optValue);
        close();
    };
    const menu = (
        <div
            ref={menuRef}
            className={`z-[9999] overflow-hidden rounded-[10px] border border-slate-200 bg-white shadow-[0_10px_30px_rgba(15,23,42,0.12)] ${portal
                ? `fixed ${isClosing ? 'animate-popup-out' : 'animate-popup'}`
                : `absolute left-0 top-full mt-1 w-full ${isClosing ? 'animate-popup-out' : 'animate-popup'}`}`}
            style={portal
                ? {
                    top: menuPosition?.top,
                    left: menuPosition?.left,
                    width: menuPosition?.width,
                    maxHeight: menuPosition?.maxHeight,
                    transformOrigin: 'top center',
                }
                : { maxHeight: 224, transformOrigin: 'top center' }}
        >
            <ul className="overflow-y-auto p-1.5" style={{ maxHeight: portal ? menuPosition?.maxHeight : 224 }}>
                {!options.length && (
                    <li className="px-3 py-2.5 text-sm text-gray-400 font-khmer">No options available</li>
                )}
                {options.map((opt) => {
                    const isSelected = multiple ? selectedValues.includes(opt.value) : value === opt.value;
                    return (
                        <li key={opt.value}>
                            <button
                                type="button"
                                disabled={Boolean(multiple && !isSelected
                                    && maxSelections && selectedValues.length >= maxSelections)}
                                aria-pressed={isSelected}
                                onClick={() => select(opt.value)}
                                className={`
                                    w-full flex items-center justify-between gap-2
                                    rounded-[7px] px-3 py-2.5 text-sm text-left transition cursor-pointer
                                    font-khmer
                                    ${isSelected
                                        ? 'bg-blue-50 text-blue-700 font-semibold'
                                        : 'text-gray-700 hover:bg-gray-50'}
                                    disabled:cursor-not-allowed disabled:opacity-50
                                `}
                            >
                                <span>{opt.label}</span>
                                {isSelected && (
                                    <FaCheck className="text-blue-600 text-xs flex-shrink-0" />
                                )}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </div>
    );

    return (
        <div ref={wrapperRef} className={`relative ${className}`}>
            {/* Trigger button */}
            <button
                id={id}
                data-required-field={dataRequiredField}
                type="button"
                onClick={toggle}
                disabled={disabled}
                aria-label={ariaLabel}
                aria-required={ariaRequired || undefined}
                aria-expanded={isOpen}
                className={`
                    w-full flex items-center justify-between gap-2
                    bg-white border rounded-[8px] px-3.5 ${clearable && selectedValues.length ? (showArrow ? 'pr-12' : 'pr-9') : ''} py-2.5 text-sm transition
                    outline-none
                    ${isOpen
                        ? 'bg-white border-blue-500 ring-2 ring-blue-100 text-gray-800'
                        : 'border-gray-200 text-gray-800'}
                    ${!selectedValues.length ? 'text-gray-400' : 'text-gray-800'}
                    ${disabled
                        ? 'cursor-not-allowed opacity-50 bg-gray-100 text-gray-400'
                        : 'cursor-pointer hover:border-gray-300'}
                `}
            >
                <span className="font-khmer truncate">
                    {selectedLabel || placeholder}
                </span>
                {showArrow && (
                    <FaChevronDown
                        className={`text-gray-400 text-xs flex-shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
                    />
                )}
            </button>

            {clearable && selectedValues.length > 0 && (
                <button
                    type="button"
                    aria-label={`Clear ${selectedLabel || placeholder}`}
                    onClick={(event) => {
                        event.stopPropagation();
                        onChange(multiple ? [] : '');
                        if (isOpen) close();
                    }}
                    className={`absolute ${showArrow ? 'right-8' : 'right-2'} top-1/2 z-10 -translate-y-1/2 rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700`}
                >
                    <MdClose className="text-sm" />
                </button>
            )}

            {/* Dropdown list */}
            {isRendered && (portal
                ? menuPosition && createPortal(menu, document.body)
                : menu)}
        </div>
    );
};

export default CustomSelect;
