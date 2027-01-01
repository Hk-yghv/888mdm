import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { MdClose } from 'react-icons/md';
import { FaCamera, FaUser } from 'react-icons/fa';
import { searchCustomers } from '../../../../services/contracts';
import { getCustomerNameFields } from '../../../../utils/customerName';
import ApplicantScanModal from './ApplicantScanModal';

const ModalChooseCustomer = ({ isOpen, onClose, onCreate }) => {
    const navigate = useNavigate();
    const [customerQuery, setCustomerQuery] = useState('');
    const [customers, setCustomers] = useState([]);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
    const [isResolvingCustomer, setIsResolvingCustomer] = useState(false);
    const [customerError, setCustomerError] = useState('');
    const [isScanOpen, setIsScanOpen] = useState(false);
    const [isRendered, setIsRendered] = useState(isOpen);
    const [isClosing, setIsClosing] = useState(false);
    const [dropdownPos, setDropdownPos] = useState(null);
    const inputContainerRef = useRef(null);
    const dropdownRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return undefined;
        let isCurrentRequest = true;
        const timer = window.setTimeout(async () => {
            setIsLoadingCustomers(true);
            setCustomerError('');
            try {
                const results = await searchCustomers(customerQuery.trim());
                if (isCurrentRequest) setCustomers(results);
            } catch (error) {
                if (isCurrentRequest) setCustomerError(error.message);
            } finally {
                if (isCurrentRequest) setIsLoadingCustomers(false);
            }
        }, customerQuery.trim() ? 250 : 0);

        return () => {
            isCurrentRequest = false;
            window.clearTimeout(timer);
        };
    }, [isOpen, customerQuery]);

    useEffect(() => {
        if (isOpen) {
            setIsRendered(true);
            setIsClosing(false);
            setCustomerQuery('');
            setSelectedCustomer(null);
            setIsDropdownOpen(false);
        } else if (isRendered) {
            setIsClosing(true);
            const timer = setTimeout(() => {
                setIsRendered(false);
                setIsClosing(false);
            }, 180);
            return () => clearTimeout(timer);
        }
    }, [isOpen, isRendered]);

    const updateDropdownPosition = useCallback(() => {
        if (!inputContainerRef.current) return;
        const rect = inputContainerRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom - 12;
        const spaceAbove = rect.top - 12;
        const openUpwards = spaceBelow < 200 && spaceAbove > spaceBelow;
        const maxHeight = Math.min(320, Math.max(120, openUpwards ? spaceAbove : spaceBelow));
        setDropdownPos({
            left: rect.left,
            width: rect.width,
            maxHeight,
            ...(openUpwards
                ? { bottom: window.innerHeight - rect.top + 4, top: 'auto' }
                : { top: rect.bottom + 4, bottom: 'auto' }),
        });
    }, []);

    useEffect(() => {
        if (!isDropdownOpen) {
            setDropdownPos(null);
            return undefined;
        }
        updateDropdownPosition();
        window.addEventListener('resize', updateDropdownPosition);
        return () => window.removeEventListener('resize', updateDropdownPosition);
    }, [isDropdownOpen, updateDropdownPosition]);

    // Handle click outside input container and portal dropdown to close dropdown list
    useEffect(() => {
        const handleClickOutside = (e) => {
            const clickedInsideInput = inputContainerRef.current && inputContainerRef.current.contains(e.target);
            const clickedInsideDropdown = dropdownRef.current && dropdownRef.current.contains(e.target);
            if (!clickedInsideInput && !clickedInsideDropdown) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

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

    const handleCreate = async () => {
        const query = customerQuery.trim();
        if (!query) {
            setCustomerError('Enter a customer name before continuing.');
            return;
        }
        let chosenCustomer = selectedCustomer;

        if (!chosenCustomer && query) {
            setIsResolvingCustomer(true);
            setCustomerError('');
            try {
                const results = await searchCustomers(query);
                chosenCustomer = results.find((item) => {
                    const phones = Array.isArray(item.phones) ? item.phones : [item.phones];
                    const values = [item.customerId, item.nameEn, item.nameKh, item.idNumber, ...phones];
                    return values.some((value) => (
                        typeof value === 'string' && value.trim().toLowerCase() === query.toLowerCase()
                    ));
                }) || null;
                if (!chosenCustomer) chosenCustomer = getCustomerNameFields(query);
            } catch (error) {
                setCustomerError(error.message);
                return;
            } finally {
                setIsResolvingCustomer(false);
            }
        }

        chosenCustomer = chosenCustomer || {};
        if (onCreate) {
            onCreate(chosenCustomer);
        }
        setCustomerQuery('');
        setSelectedCustomer(null);
        setIsDropdownOpen(false);
        onClose();
        navigate('/contract/applicant/applicant_create', {
            state: { customer: chosenCustomer, fromChooseCustomer: true }
        });
    };

    const getCustomerName = (customer) => customer.nameEn || customer.nameKh || customer.customerId || customer.idNumber || 'Unnamed customer';

    const handleScanComplete = (fields, addressWarning, scanSources) => {
        const customerKeys = [
            'nameEn', 'nameKh', 'gender', 'dob', 'idType', 'idNumber',
            'idCardValidFrom', 'idCardExpiredDate',
            'birthProvince', 'birthDistrict', 'birthCommune', 'birthVillage',
            'permanentProvince', 'permanentDistrict', 'permanentCommune', 'permanentVillage',
            'currentProvince', 'currentDistrict', 'currentCommune', 'currentVillage',
        ];
        const deviceKeys = ['deviceModel', 'modelNumber', 'version', 'serialNumber', 'capacity'];
        const scannedCustomer = Object.fromEntries(customerKeys
            .filter((key) => fields[key])
            .map((key) => [key, fields[key]]));
        const scannedDevice = Object.fromEntries(deviceKeys
            .filter((key) => fields[key])
            .map((key) => [key, fields[key]]));
        const customer = { ...(selectedCustomer || {}), ...scannedCustomer };
        if (onCreate) onCreate(customer);
        setIsScanOpen(false);
        setCustomerQuery('');
        setSelectedCustomer(null);
        setIsDropdownOpen(false);
        onClose();
        navigate('/contract/applicant/applicant_create', {
            state: {
                customer,
                scannedFields: scannedDevice,
                scanWarning: addressWarning,
                scanSources,
                fromChooseCustomer: true,
            },
        });
    };

    return (
        <div
            className={`fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-xs p-4 ${isClosing ? 'animate-backdrop-out' : 'animate-backdrop'
                }`}
            onClick={onClose}
        >
            {/* Modal Card */}
            <div
                className={`bg-white w-full max-w-md rounded-2xl shadow-2xl border border-gray-100 overflow-hidden select-none ${isClosing ? 'animate-modal-out' : 'animate-modal'
                    }`}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center text-sm">
                            <FaUser />
                        </div>
                        <h2 className="font-bold text-lg text-gray-800 leading-tight">Choose Customer</h2>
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

                {/* Body */}
                <div className="p-6 space-y-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-2">
                            Customer ID or Name
                        </label>
                        <div ref={inputContainerRef} className="relative flex items-center">
                            <input
                                type="text"
                                value={customerQuery}
                                onClick={() => setIsDropdownOpen(true)}
                                onChange={(e) => {
                                    setCustomerQuery(e.target.value);
                                    setSelectedCustomer(null);
                                    setIsDropdownOpen(true);
                                }}
                                placeholder="Enter customer id, name or phone..."
                                className="w-full bg-gray-50 border border-gray-200 rounded-[7px] px-4 py-2.5 pr-10 text-sm outline-none transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 font-khmer placeholder:text-gray-400"
                                aria-expanded={isDropdownOpen}
                                aria-controls="customer-suggestions"
                            />
                            {customerQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCustomerQuery('');
                                        setSelectedCustomer(null);
                                        setIsDropdownOpen(true);
                                    }}
                                    className="absolute right-3 p-1 rounded-full text-gray-400 hover:text-gray-600 hover:bg-gray-200 transition cursor-pointer"
                                    title="Clear"
                                >
                                    <MdClose className="text-sm" />
                                </button>
                            )}
                            {isDropdownOpen && dropdownPos && createPortal(
                                <div
                                    ref={dropdownRef}
                                    id="customer-suggestions"
                                    role="listbox"
                                    style={{
                                        position: 'fixed',
                                        top: dropdownPos.top,
                                        bottom: dropdownPos.bottom,
                                        left: dropdownPos.left,
                                        width: dropdownPos.width,
                                        maxHeight: dropdownPos.maxHeight,
                                        zIndex: 9999,
                                    }}
                                    className="overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-xl"
                                >
                                    {isLoadingCustomers && <p className="px-4 py-3 text-xs text-gray-500">Searching customers...</p>}
                                    {!isLoadingCustomers && customerError && <p role="alert" className="px-4 py-3 text-xs text-red-600">{customerError}</p>}
                                    {!isLoadingCustomers && !customerError && customers.length === 0 && (
                                        <p className="px-4 py-3 text-xs text-gray-500">
                                            {customerQuery ? 'No matching customers. You can create a new customer.' : 'No saved customers yet.'}
                                        </p>
                                    )}
                                    {!isLoadingCustomers && !customerError && customers.map((customer, index) => {
                                        const phone = Array.isArray(customer.phones) ? customer.phones.filter(Boolean).join(', ') : customer.phones || '';
                                        const details = [customer.nameKh, customer.idNumber, phone].filter(Boolean).join(' · ');
                                        return (
                                            <button
                                                key={customer.customerId || customer.idNumber || phone || `${getCustomerName(customer)}-${index}`}
                                                type="button"
                                                role="option"
                                                aria-selected={selectedCustomer === customer}
                                                onClick={() => {
                                                    setSelectedCustomer(customer);
                                                    setCustomerQuery(getCustomerName(customer));
                                                    setIsDropdownOpen(false);
                                                }}
                                                className="flex w-full flex-col items-start gap-0.5 px-4 py-2.5 text-left text-sm hover:bg-blue-50"
                                            >
                                                <span className="font-semibold text-gray-800">{getCustomerName(customer)}</span>
                                                {details && <span className="text-xs text-gray-500">{details}</span>}
                                            </button>
                                        );
                                    })}
                                </div>,
                                document.body
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer Buttons */}
                <div className="flex items-center justify-between px-6 py-4 bg-gray-50/70 border-t border-gray-100">

                    <button
                        type="button"
                        disabled={true}
                        onClick={() => setIsScanOpen(true)}
                        className="flex items-center gap-2 px-4 py-2 rounded-[5px] border border-gray-200 bg-white hover:bg-blue-50 hover:text-blue-700 hover:border-blue-300 text-gray-700 text-xs font-semibold shadow-xs transition duration-200 cursor-pointer active:scale-95"
                    >
                        <FaCamera className="text-base text-blue-600" />
                        <span>Scan</span>
                    </button>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCreate}
                            disabled={isResolvingCustomer || !customerQuery.trim()}
                            className="flex items-center gap-2 px-5 py-2 rounded-[5px] bg-blue-950 hover:bg-blue-800 text-white text-xs font-medium shadow-sm transition duration-200 cursor-pointer active:scale-95 disabled:cursor-wait disabled:opacity-70"
                        >
                            <span>{isResolvingCustomer ? 'Searching...' : 'Create'}</span>
                        </button>
                    </div>
                </div>
            </div>
            {isScanOpen && (
                <ApplicantScanModal
                    onClose={() => setIsScanOpen(false)}
                    onComplete={handleScanComplete}
                />
            )}
        </div>
    );
};

export default ModalChooseCustomer;
