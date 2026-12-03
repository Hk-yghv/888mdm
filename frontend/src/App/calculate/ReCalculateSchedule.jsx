import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
    FaCalculator, FaPrint, FaUndo, FaFileContract,
    FaGem, FaHashtag, FaUser, FaSave, FaHistory, FaTrash, FaEye,
    FaSearch, FaCheckCircle, FaSpinner, FaFileInvoiceDollar,
    FaChevronLeft, FaChevronRight
} from 'react-icons/fa';
import { MdCalculate } from 'react-icons/md';
import { roundMoney, roundPrincipalToCents, toCurrencyCents } from '../../utils/installmentRounding';
import { listSubBrands } from '../../services/brands';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import {
    deleteCalculateSchedule,
    getNextCalculateScheduleContractNumber,
    listCalculateSchedules,
    saveCalculateSchedule,
} from '../../services/calculateSchedules';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';

const getReferenceId = (value) => (value && typeof value === 'object' ? value._id : value) || '';

const ReCalculateSchedule = () => {
    const canPerform = usePageActionPermissions('/calculate/re-schedule');
    const formatDateToYMD = (d) => {
        if (!d || !(d instanceof Date) || isNaN(d)) return '';
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    // ─── Form Inputs ───────────────────────────────────────────────
    const [startDate, setStartDate] = useState(() => formatDateToYMD(new Date()));
    const [customerName, setCustomerName] = useState('');
    const [assetName, setAssetName] = useState('PHONE/IPAD');
    const [durationMonths, setDurationMonths] = useState('');
    const [contractNumber, setContractNumber] = useState('');
    const [principalInput, setPrincipalInput] = useState('');
    const [rateInput, setRateInput] = useState('11.5');
    const [notes, setNotes] = useState('');
    const [savedFormSnapshot, setSavedFormSnapshot] = useState(null);

    // ─── Result & UI States ─────────────────────────────────────────
    const [result, setResult] = useState(null);
    const [savedHistory, setSavedHistory] = useState([]);
    const [historyLoading, setHistoryLoading] = useState(false);
    const [historyLoadError, setHistoryLoadError] = useState(false);
    const [historySearch, setHistorySearch] = useState('');
    const [saving, setSaving] = useState(false);
    const [saveSuccessMsg, setSaveSuccessMsg] = useState('');
    const [activeRecordId, setActiveRecordId] = useState(null);
    const [newlyAddedId, setNewlyAddedId] = useState(null);
    const [displayLimit, setDisplayLimit] = useState(10);
    const [subBrands, setSubBrands] = useState([]);
    const [referenceLoading, setReferenceLoading] = useState(true);
    const [referenceLoadError, setReferenceLoadError] = useState('');
    const [contractNumberLoading, setContractNumberLoading] = useState(false);
    const [contractNumberError, setContractNumberError] = useState('');
    const [contractNumberRefreshKey, setContractNumberRefreshKey] = useState(0);
    const [showHistoryModal, setShowHistoryModal] = useState(false);
    const [printOrientation, setPrintOrientation] = useState('landscape'); // 'portrait' | 'landscape'
    const [showSubBrandSelector, setShowSubBrandSelector] = useState(false);
    const [selectedSubBrand, setSelectedSubBrand] = useState('');
    const selectedSubBrandRecord = subBrands.find((item) => item._id === selectedSubBrand);
    const selectedBrand = selectedSubBrandRecord?.brandId;
    const contractPrefix = String(selectedSubBrandRecord?.contractPrefix || '').trim().replace(/-+$/, '');
    const requiresSubBrandSelection = true;
    const isSubBrandSelectionReady = Boolean(selectedSubBrandRecord);
    const isFormReadOnly = !isSubBrandSelectionReady;
    const historyRequestId = useRef(0);
    const currentFormSnapshot = JSON.stringify({
        startDate,
        customerName: customerName.trim(),
        assetName: assetName.trim(),
        durationMonths,
        contractNumber: contractNumber.trim(),
        principalInput,
        rateInput,
        notes: notes.trim(),
        selectedSubBrand
    });
    const isCurrentFormSaved = Boolean(savedFormSnapshot && savedFormSnapshot === currentFormSnapshot);

    useEffect(() => {
        let current = true;
        setReferenceLoading(true);
        listSubBrands()
            .then((rows) => {
                if (current) {
                    setSubBrands(rows);
                    setReferenceLoadError('');
                }
            })
            .catch((error) => {
                if (current) setReferenceLoadError(error.message || 'មិនអាចទាញយក Subbrand បានទេ។');
            })
            .finally(() => {
                if (current) setReferenceLoading(false);
            });
        return () => {
            current = false;
        };
    }, []);

    // ─── Load Saved History from DB (with silent realtime refresh support) ──────
    const fetchHistory = useCallback(async (isSilent = false) => {
        const requestId = ++historyRequestId.current;
        if (!selectedSubBrand) {
            setSavedHistory([]);
            setHistoryLoadError(false);
            setContractNumber('');
            setHistoryLoading(false);
            return;
        }

        try {
            if (!isSilent) setHistoryLoading(true);
            const records = await listCalculateSchedules();
            if (requestId !== historyRequestId.current) return;
            const selectedSubBrandName = selectedSubBrandRecord?.name || '';
            setSavedHistory(records.filter((item) => {
                const recordSubBrandId = getReferenceId(item.subBrandId);
                return recordSubBrandId
                    ? String(recordSubBrandId) === selectedSubBrand
                    : item.subBrand === selectedSubBrandName;
            }));
            setHistoryLoadError(false);
        } catch (err) {
            if (requestId !== historyRequestId.current) return;
            console.error('Error loading saved calculation history:', err);
            setHistoryLoadError(true);
        } finally {
            if (requestId === historyRequestId.current && !isSilent) setHistoryLoading(false);
        }
    }, [selectedSubBrand, selectedSubBrandRecord?.name]);

    const [searchParams] = useSearchParams();

    useEffect(() => {
        if (!selectedSubBrand || activeRecordId) {
            setContractNumberLoading(false);
            setContractNumberError('');
            return undefined;
        }
        let current = true;
        setContractNumberLoading(true);
        setContractNumberError('');
        getNextCalculateScheduleContractNumber(selectedSubBrand)
            .then((number) => {
                if (current) setContractNumber(number);
            })
            .catch((error) => {
                if (current) {
                    setContractNumber('');
                    setContractNumberError(error.message || 'មិនអាចបង្កើតលេខកិច្ចសន្យាបានទេ។');
                }
            })
            .finally(() => {
                if (current) setContractNumberLoading(false);
            });
        return () => {
            current = false;
        };
    }, [activeRecordId, contractNumberRefreshKey, selectedSubBrand]);

    useEffect(() => {
        if (subBrands.length === 1 && !selectedSubBrand) {
            setSelectedSubBrand(subBrands[0]._id);
        }
    }, [selectedSubBrand, subBrands]);

    useEffect(() => {
        const requestedSubBrand = searchParams.get('subBrand');
        const matchedSubBrand = subBrands.find((item) => (
            item._id === requestedSubBrand
            || item.name === requestedSubBrand
            || item.code === requestedSubBrand
        ));
        if (matchedSubBrand) {
            setSelectedSubBrand(matchedSubBrand._id);
        }
    }, [searchParams, subBrands]);

    // ─── Realtime SSE Stream & Polling Sync for Saved Props ─────────
    useEffect(() => {
        if (!selectedSubBrand) return undefined;

        // Initial fetch with spinner
        fetchHistory(false);

        // Keep history fresh without repeatedly loading it while the page is hidden.
        const pollInterval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                fetchHistory(true);
            }
        }, 15000);

        // Sync immediately when tab is focused / becomes visible
        const handleSync = () => {
            if (document.visibilityState === 'visible') {
                fetchHistory(true);
            }
        };

        window.addEventListener('focus', handleSync);
        document.addEventListener('visibilitychange', handleSync);

        // Cross-tab sync listener
        const handleStorage = (e) => {
            if (e.key === 'calc_schedules_updated') {
                fetchHistory(true);
            }
        };
        window.addEventListener('storage', handleStorage);

        return () => {
            clearInterval(pollInterval);
            window.removeEventListener('focus', handleSync);
            document.removeEventListener('visibilitychange', handleSync);
            window.removeEventListener('storage', handleStorage);
        };
    }, [fetchHistory, selectedSubBrand]);

    // ─── Auto load record from Query Parameters ─────────────────────
    useEffect(() => {
        const customerQuery = searchParams.get('customerName');
        const idQuery = searchParams.get('id');
        const contractNumQuery = searchParams.get('contractNumber');

        if (isSubBrandSelectionReady && savedHistory.length > 0 && (customerQuery || idQuery || contractNumQuery)) {
            const found = savedHistory.find(item =>
                (idQuery && String(item._id) === String(idQuery)) ||
                (customerQuery && item.customerName && item.customerName.trim().toLowerCase().replace(/\s+/g, ' ') === customerQuery.trim().toLowerCase().replace(/\s+/g, ' ')) ||
                (contractNumQuery && item.contractNumber && item.contractNumber.trim() === contractNumQuery.trim())
            );
            if (found) {
                handleLoadRecord(found);
            }
        }
    }, [isSubBrandSelectionReady, savedHistory, searchParams]);

    // ─── Helpers ───────────────────────────────────────────────────
    const parseRate = (val) => {
        const clean = String(val).replace(/%/g, '').trim();
        const n = parseFloat(clean);
        return isNaN(n) ? 0 : n;
    };

    const addMonthsSafe = (baseDate, originalDay, months) => {
        const d = new Date(baseDate);
        d.setDate(1);
        d.setMonth(d.getMonth() + months);
        const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
        d.setDate(Math.min(originalDay, lastDay));
        return d;
    };

    const formatDate = (dateStr) => {
        if (!dateStr) return '';
        const [y, m, d] = dateStr.split('-');
        return `${d}-${m}-${y}`;
    };

    const followsInstallmentFormula = (record) => {
        const months = Number(record?.months);
        const schedule = record?.schedule;
        if (!Number.isInteger(months) || months < 2 || !Array.isArray(schedule) || schedule.length !== months) {
            return false;
        }

        const totalDueAmounts = schedule.map(row => {
            if (row?.totalDueMonth === undefined || row?.totalDueMonth === null || row.totalDueMonth === '') return null;
            const amount = Number(row.totalDueMonth);
            return Number.isFinite(amount) ? toCurrencyCents(amount) : null;
        });
        if (totalDueAmounts.some(amount => amount === null)) return false;

        const regularAmount = totalDueAmounts[0];
        const regularMonthsMatch = totalDueAmounts.slice(1, -1).every(amount => amount === regularAmount);
        const finalMonthDiffers = totalDueAmounts[months - 1] !== regularAmount;
        return regularMonthsMatch && finalMonthDiffers;
    };

    // ─── Calculate ─────────────────────────────────────────────────
    const handleCalculate = (e) => {
        if (e) e.preventDefault();
        if (!isSubBrandSelectionReady) return null;
        const principal = parseFloat(principalInput) || 0;
        const ratePercent = parseRate(rateInput);
        const months = parseInt(durationMonths, 10) || 1;

        if (principal <= 0) return null;

        const monthlyInterest = roundMoney(principal * (ratePercent / 100));
        const principalCents = roundPrincipalToCents(principal);
        const roundedMonthlyPrincipalCents = roundPrincipalToCents(principal / months);

        const baseDate = startDate ? new Date(`${startDate}T00:00:00`) : new Date();
        const originalDay = baseDate.getDate();

        const schedule = [];
        let remainingPrincipalCents = principalCents;

        for (let i = 1; i <= months; i++) {
            const dueDate = addMonthsSafe(baseDate, originalDay, i);

            // ប្រាក់ដើមដែលត្រូវបង់ក្នុងខែនេះ
            const principalPaymentCents = i === months
                ? remainingPrincipalCents
                : Math.min(remainingPrincipalCents, roundedMonthlyPrincipalCents);
            const principalPayment = principalPaymentCents / 100;
            const totalDueMonth = roundMoney(principalPayment + monthlyInterest);

            // ដកប្រាក់ដើមដែលបានបង់
            remainingPrincipalCents -= principalPaymentCents;

            schedule.push({
                no: i,
                dueDate: formatDateToYMD(dueDate),
                principal,
                monthlyPrincipal: principalPayment,
                interestAndFee: monthlyInterest,
                totalDueMonth,

                // សមតុល្យនៅសល់
                remainingBalance: Math.max(0, remainingPrincipalCents / 100),
            });
        }

        const calcData = {
            principal,
            ratePercent,
            months,
            monthlyPrincipal: schedule[0]?.monthlyPrincipal || 0,
            monthlyTotalDue: schedule[0]?.totalDueMonth || 0,
            monthlyInterest,
            totalInterest: roundMoney(monthlyInterest * months),
            totalRepayment: roundMoney(schedule.reduce((sum, row) => sum + row.totalDueMonth, 0)),
            schedule,
            startDate,
            customerName: customerName.trim(),
            assetName: assetName.trim(),
            contractNumber: contractNumber.trim(),
            notes: notes.trim(),
        };

        setResult(calcData);
        return calcData;
    };

    // Auto calculate when inputs are valid
    useEffect(() => {
        if (principalInput && rateInput && durationMonths) {
            handleCalculate();
        } else {
            setResult(null);
        }
    }, [startDate, principalInput, rateInput, durationMonths, customerName, assetName, contractNumber]);

    // ─── Save to Database ──────────────────────────────────────────
    const handleSave = async () => {
        if (!isSubBrandSelectionReady) return;

        let calcData = result;
        if (!calcData) {
            calcData = handleCalculate();
            if (!calcData) return;
        }

        try {
            setSaving(true);
            const submittedFormSnapshot = currentFormSnapshot;
            const payload = {
                contractNumber: calcData.contractNumber || contractNumber,
                customerName: calcData.customerName || customerName,
                assetName: calcData.assetName || assetName,
                startDate: calcData.startDate || startDate,
                principal: calcData.principal,
                ratePercent: calcData.ratePercent,
                months: calcData.months,
                brandId: getReferenceId(selectedSubBrandRecord?.brandId),
                subBrandId: selectedSubBrandRecord?._id,
                createdBy: 'Staff',
                notes: notes.trim()
            };
            const isEditing = Boolean(activeRecordId);
            const savedDoc = await saveCalculateSchedule(payload, activeRecordId);
            if (savedDoc) {
                const actualContractNumber = savedDoc.contractNumber || calcData.contractNumber || contractNumber;
                setContractNumber(actualContractNumber);
                setResult((current) => current ? { ...current, contractNumber: actualContractNumber } : current);
                setSavedFormSnapshot(JSON.stringify({
                    ...JSON.parse(submittedFormSnapshot),
                    contractNumber: actualContractNumber,
                }));
                setSaveSuccessMsg(isEditing ? 'កែប្រែបានជោគជ័យ!' : 'រក្សាទុកបានជោគជ័យ!');
                setTimeout(() => setSaveSuccessMsg(''), 3500);
                if (savedDoc._id) {
                    setActiveRecordId(savedDoc._id);
                    setNewlyAddedId(savedDoc._id);
                    setTimeout(() => setNewlyAddedId(null), 5000);
                }
                setSavedHistory(prev => [
                    savedDoc,
                    ...prev.filter(item => String(item._id) !== String(savedDoc._id))
                ]);
                localStorage.setItem('calc_schedules_updated', Date.now().toString());
                fetchHistory(true);
            }
        } catch (err) {
            console.error('Error saving schedule:', err);
            alert(err.message || 'មានបញ្ហាក្នុងការរក្សាទុកទិន្នន័យ។');
        } finally {
            setSaving(false);
        }
    };

    // ─── Load Record from History ───────────────────────────────────
    const handleLoadRecord = (record) => {
        const recordSubBrandId = getReferenceId(record.subBrandId)
            || subBrands.find((item) => item.name === record.subBrand || item.code === record.subBrand)?._id
            || '';
        const loadedValues = {
            customerName: record.customerName || '',
            contractNumber: record.contractNumber || '',
            assetName: record.assetName || 'PHONE/IPAD',
            startDate: record.startDate || formatDateToYMD(new Date()),
            principalInput: String(record.principal || 120),
            rateInput: String(record.ratePercent || 11.5),
            durationMonths: String(record.months || 4),
            notes: record.notes || ''
        };
        setSelectedSubBrand(recordSubBrandId);
        setActiveRecordId(record._id);
        setCustomerName(loadedValues.customerName);
        setContractNumber(loadedValues.contractNumber);
        setAssetName(loadedValues.assetName);
        setStartDate(loadedValues.startDate);
        setPrincipalInput(loadedValues.principalInput);
        setRateInput(loadedValues.rateInput);
        setDurationMonths(loadedValues.durationMonths);
        setNotes(loadedValues.notes);
        setSavedFormSnapshot(JSON.stringify({
            startDate: loadedValues.startDate,
            customerName: loadedValues.customerName.trim(),
            assetName: loadedValues.assetName.trim(),
            durationMonths: loadedValues.durationMonths,
            contractNumber: loadedValues.contractNumber.trim(),
            principalInput: loadedValues.principalInput,
            rateInput: loadedValues.rateInput,
            notes: loadedValues.notes.trim(),
            selectedSubBrand: recordSubBrandId
        }));

        setResult({
            principal: record.principal,
            ratePercent: record.ratePercent,
            months: record.months,
            monthlyInterest: record.monthlyInterest,
            totalInterest: record.totalInterest,
            schedule: record.schedule || [],
            startDate: record.startDate,
            customerName: record.customerName || '',
            assetName: record.assetName || 'PHONE/IPAD',
            contractNumber: record.contractNumber || '',
            notes: record.notes || ''
        });

        setTimeout(() => {
            const previewEl = document.getElementById('cs2-print-area');
            const scrollContainer = previewEl?.closest('.cs2-scroll-container');
            if (previewEl && scrollContainer) {
                const previewTop = previewEl.getBoundingClientRect().top;
                const containerTop = scrollContainer.getBoundingClientRect().top;
                scrollContainer.scrollTo({
                    top: scrollContainer.scrollTop + previewTop - containerTop,
                    behavior: 'smooth'
                });
            }
        }, 100);
    };

    // ─── Delete Record from History ────────────────────────────────
    const handleDeleteRecord = async (id, e) => {
        if (e) e.stopPropagation();
        if (!window.confirm('តើអ្នកពិតជាចង់លុបទិន្នន័យនេះមែនទេ?')) return;

        try {
                await deleteCalculateSchedule(id);
                if (activeRecordId === id) {
                    setActiveRecordId(null);
                    setSavedFormSnapshot(null);
            }
                setContractNumberRefreshKey((key) => key + 1);
                setSavedHistory(prev => prev.filter(item => item._id !== id));
                localStorage.setItem('calc_schedules_updated', Date.now().toString());
        } catch (err) {
            console.error('Error deleting record:', err);
                alert(err.message || 'មិនអាចលុបទិន្នន័យបានទេ');
        }
    };

    // ─── Reset ─────────────────────────────────────────────────────
    const handleReset = () => {
        setCustomerName('');
        setPrincipalInput('');
        setRateInput('11.5');
        setDurationMonths('');
        setStartDate(formatDateToYMD(new Date()));
        setAssetName('PHONE/IPAD');
        setContractNumber('');
        setNotes('');
        setResult(null);
        setActiveRecordId(null);
        setSavedFormSnapshot(null);
        setContractNumberRefreshKey((key) => key + 1);
    };

    const handleSubBrandChange = (subBrand) => {
        if (subBrand === selectedSubBrand) return;
        setSelectedSubBrand(subBrand);
        handleReset();
        setContractNumber('');
        setSaveSuccessMsg('');
        setShowHistoryModal(false);
    };

    const handlePrint = () => {
        if (!isCurrentFormSaved) {
            alert('សូមរក្សាទុកទិន្នន័យមុនពេលបោះពុម្ព។');
            return;
        }
        window.print();
    };

    const filteredHistory = (requiresSubBrandSelection && !selectedSubBrand ? [] : savedHistory).filter(item => {
        const recordSubBrandId = getReferenceId(item.subBrandId);
        if (selectedSubBrand && recordSubBrandId && String(recordSubBrandId) !== selectedSubBrand) {
            return false;
        }
        if (!historySearch.trim()) return true;
        const q = historySearch.toLowerCase();
        return (
            (item.customerName && item.customerName.toLowerCase().includes(q)) ||
            (item.contractNumber && item.contractNumber.toLowerCase().includes(q)) ||
            (item.assetName && item.assetName.toLowerCase().includes(q))
        );
    });

    // Reset pagination when search query changes
    useEffect(() => {
        setDisplayLimit(10);
    }, [historySearch]);

    const displayedHistory = filteredHistory.slice(0, displayLimit);
    const hasMoreHistory = filteredHistory.length > displayLimit;

    const handleHistoryScroll = (e) => {
        const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
        if (scrollHeight - scrollTop - clientHeight < 60 && hasMoreHistory) {
            setDisplayLimit(prev => Math.min(prev + 10, filteredHistory.length));
        }
    };

    const formatDateWithWeekday = (dateStr) => {
        if (!dateStr) return '';

        const [y, m, d] = dateStr.split('-');
        const date = new Date(`${y}-${m}-${d}T00:00:00`);
        if (Number.isNaN(date.getTime())) return '';
        const weekdays = ['អាទិត្យ', 'ចន្ទ', 'អង្គារ', 'ពុធ', 'ព្រហស្បតិ៍', 'សុក្រ', 'សៅរ៍'];
        const weekday = weekdays[date.getDay()];

        return `${d}-${m}-${y} ${weekday}`;
    };
    const formatMoney = (value) => {
        if (value === null || value === undefined || value === '') return '';

        return Number(value).toLocaleString('km-KH', {
            minimumFractionDigits: 0,
            maximumFractionDigits: 2,
        });
    };

    return (
        <div lang="km" data-allow-scroll="true" className="calculate-schedule-root flex h-[calc(100dvh-52px)] min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-2 max-w-7xl mx-auto bg-[#fff]">
            <style>{`
                @page {
                    size: A4 ${printOrientation};
                    margin: ${printOrientation === 'landscape' ? '8mm' : '10mm'};
                }
                @media print {
                    body * {
                        visibility: hidden !important;
                    }
                    #cs2-print-area,
                    #cs2-print-area * {
                        visibility: visible !important;
                    }
                    html, body {
                        width: 100% !important;
                        height: auto !important;
                        min-height: 100% !important;
                        max-height: none !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        background: #ffffff !important;
                        color: #000000 !important;
                        overflow: visible !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    .no-print,
                    .no-print *,
                    header,
                    aside,
                    nav,
                    #root > div > section,
                    .mobile-sidebar,
                    .mobile-bottom-nav,
                    #floating-display-uplist {
                        display: none !important;
                        height: 0 !important;
                        min-height: 0 !important;
                        max-height: 0 !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        visibility: hidden !important;
                        overflow: hidden !important;
                    }
                    #root,
                    #root > div,
                    main,
                    .mobile-content-area,
                    .calculate-schedule-root,
                    .max-w-7xl,
                    .space-y-6 {
                        margin: 0 !important;
                        padding: 0 !important;
                        height: auto !important;
                        max-height: none !important;
                        min-height: 0 !important;
                        width: 100% !important;
                        max-width: 100% !important;
                        display: block !important;
                        position: static !important;
                        overflow: visible !important;
                        background: transparent !important;
                        box-shadow: none !important;
                        border: none !important;
                    }
                    .cs2-scroll-container {
                        display: flex !important;
                        flex-direction: column !important;
                        justify-content: center !important;
                        height: auto !important;
                        max-height: none !important;
                        min-height: ${printOrientation === 'landscape' ? '194mm' : '277mm'} !important;
                        width: 100% !important;
                        max-width: 100% !important;
                        margin: 0 !important;
                        padding: 0 !important;
                        overflow: visible !important;
                    }
                    #cs2-print-area {
                        display: block !important;
                        position: static !important;
                        flex: 0 0 auto !important;
                        width: 100% !important;
                        max-width: ${printOrientation === 'landscape' ? '281mm' : '190mm'} !important;
                        margin: 0 auto !important;
                        padding: 0 !important;
                        box-shadow: none !important;
                        border: none !important;
                        background: #ffffff !important;
                        overflow: visible !important;
                        page-break-inside: auto !important;
                        break-inside: auto !important;
                    }
                    #cs2-print-area div.overflow-x-auto,
                    #cs2-print-area div[class*="overflow-x-auto"] {
                        min-height: auto !important;
                        padding-bottom: 0 !important;
                        overflow: visible !important;
                        display: block !important;
                    }
                    #cs2-print-area table {
                        width: 100% !important;
                        border-collapse: collapse !important;
                        margin: 0 auto !important;
                        page-break-inside: auto !important;
                        break-inside: auto !important;
                    }
                    #cs2-print-area tr {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    #cs2-print-area table th,
                    #cs2-print-area table td {
                        border: 1px solid #000000 !important;
                        color: #000000 !important;
                        vertical-align: middle !important;
                        -webkit-print-color-adjust: exact !important;
                        print-color-adjust: exact !important;
                    }
                    #cs2-print-area table th > span,
                    #cs2-print-area table td > .cs2-cell-text {
                        position: relative !important;
                        top: -2px !important;
                    }
                    #cs2-print-area .cs2-meta-grid {
                        display: grid !important;
                        grid-template-columns: 1fr 1fr !important;
                        width: 100% !important;
                        column-gap: 32px !important;
                    }
                    #cs2-print-area .cs2-meta-row {
                        display: flex !important;
                        justify-content: space-between !important;
                        align-items: center !important;
                        width: 100% !important;
                    }
                    #cs2-print-area .cs2-page-margin {
                        padding-left: 150px !important;
                        padding-right: 150px !important;
                    }
                    #cs2-print-area .cs2-signature-grid {
                        display: grid !important;
                        grid-template-columns: 1fr 1fr !important;
                        width: 100% !important;
                        column-gap: 32px !important;
                        text-align: center !important;
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                    #cs2-print-area .cs2-signature-col {
                        display: flex !important;
                        flex-direction: column !important;
                        align-items: center !important;
                        justify-content: center !important;
                        text-align: center !important;
                        width: 100% !important;
                    }
                    #cs2-print-area .cs2-signature-line {
                        width: 180px !important;
                        margin: 48px auto 0 auto !important;
                        
                    }
                    #cs2-print-area .cs2-address-footer {
                        page-break-inside: avoid !important;
                        break-inside: avoid !important;
                    }
                }
                #cs2-print-area .cs2-page-margin {
                    padding-left: 150px;
                    padding-right: 150px;
                }
                #cs2-print-area .cs2-signature-line {
                    margin: 64px auto 0 auto;
                }
                @media (max-width: 768px) {
                    #cs2-print-area .cs2-page-margin {
                        padding-left: 16px;
                        padding-right: 16px;
                    }
                }
            `}</style>

            <div className="cs2-scroll-container min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain space-y-6">
            {/* ── Header ────────────────────────────────────────── */}
                <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#fff] p-5 rounded-[5px] border border-slate-200 shadow-xs">
                    <div>
                        <div>
                            <h1 className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight flex items-center gap-2">
                                កាលវិភាគបង់ប្រាក់
                            </h1>
                        </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-2 no-print">
                        {requiresSubBrandSelection && (
                            <>
                                <button
                                    type="button"
                                    aria-expanded={showSubBrandSelector}
                                    aria-controls="cs2-subbrand-selector"
                                    onClick={() => setShowSubBrandSelector(open => !open)}
                                    className={`px-3 py-2.5 rounded-[5px] text-xs sm:text-sm flex items-center gap-2 border transition-all cursor-pointer ${
                                        showSubBrandSelector
                                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                            : 'bg-slate-50 hover:bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                >
                                    {showSubBrandSelector ? <FaChevronRight /> : <FaChevronLeft />}
                                    <span>
                                        {selectedSubBrandRecord
                                            ? `${selectedBrand?.name || ''} / ${selectedSubBrandRecord.name}`
                                            : referenceLoading ? 'កំពុងផ្ទុក Sub-brand...' : 'ជ្រើសរើស Brand / Sub-brand'}
                                    </span>
                                </button>
                                {showSubBrandSelector && (
                                    <CustomSelect
                                        id="cs2-subbrand-selector"
                                        aria-label="ជ្រើសរើស Sub-brand"
                                        value={selectedSubBrand}
                                        onChange={handleSubBrandChange}
                                        options={[
                                            { value: '', label: '-- ជ្រើសរើស Brand / Sub-brand មុនបញ្ចូលទិន្នន័យ --' },
                                            ...subBrands.map((subBrand) => ({
                                                value: subBrand._id,
                                                label: `${subBrand.brandId?.name || 'Brand'} / ${subBrand.name} (${subBrand.code})`,
                                            })),
                                        ]}
                                        className="w-full sm:w-auto sm:min-w-[280px]"
                                        disabled={referenceLoading}
                                    />
                                )}
                            </>
                        )}
                        {filteredHistory.length > 0 && canPerform('history') && (
                            <button
                                type="button"
                                onClick={() => setShowHistoryModal(true)}
                                className="px-4 py-2.5 rounded-[5px] bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs sm:text-sm flex items-center gap-2 border border-violet-200 transition-all cursor-pointer">
                                <FaHistory /> បញ្ជីប្រវត្តិ ({savedHistory.length})
                            </button>
                        )}
                        {result && (
                            <>
                                {/* Orientation Selection Toggle */}
                                <div className="flex items-center bg-slate-100 p-2 rounded-[5px] border border-slate-200 text-xs font-bold">
                                    <button
                                        type="button"
                                        onClick={() => setPrintOrientation('portrait')}
                                        className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${printOrientation === 'portrait'
                                            ? 'bg-white text-violet-700 shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        title="បោះពុម្ពទម្រង់បញ្ឈរ">
                                        <span>📄</span>
                                        <span>បញ្ឈរ</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setPrintOrientation('landscape')}
                                        className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 ${printOrientation === 'landscape'
                                            ? 'bg-white text-violet-700 shadow-xs'
                                            : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        title="បោះពុម្ពទម្រង់ប្ដេក">
                                        <span>📑</span>
                                        <span>ប្ដេក</span>
                                    </button>
                                </div>

                                {canPerform(activeRecordId ? 'edit' : 'create') && <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="px-4 py-2.5 rounded-[5px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-xs sm:text-sm flex items-center gap-2 shadow-md shadow-emerald-600/20 transition-all cursor-pointer">
                                    {saving ? <FaSpinner className="animate-spin" /> : <FaSave />}
                                    រក្សាទុក
                                </button>}
                                {canPerform('print') && <button
                                    type="button"
                                    onClick={handlePrint}
                                    disabled={!isCurrentFormSaved || saving}
                                    title={isCurrentFormSaved ? 'បោះពុម្ពទិន្នន័យដែលបានរក្សាទុក' : 'សូមរក្សាទុកទិន្នន័យមុនពេលបោះពុម្ព'}
                                    className="px-4 py-2.5 rounded-[5px] bg-green-800 hover:bg-slate-800 text-white text-xs sm:text-sm flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-green-800">
                                    <FaPrint /> បោះពុម្ព
                                </button>}
                            </>
                        )}
                    </div>
                </div>

                {/* Save Success Alert */}
                {saveSuccessMsg && (
                    <div className="no-print p-2 rounded-[5px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-center gap-3 animate-fadeIn">
                        <FaCheckCircle className="text-emerald-600 text-lg" />
                        <span>{saveSuccessMsg} ព័ត៌មានត្រូវបានរក្សាទុក ដោយជោគជ័យ។</span>
                    </div>
                )}
                {(referenceLoadError || contractNumberError) && (
                    <div className="no-print rounded-[5px] border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">
                        {referenceLoadError || contractNumberError}
                    </div>
                )}

                {/* Main Grid: Form Inputs + Saved Records Sidebar */}
                <div className="no-print grid grid-cols-1 lg:grid-cols-3 gap-6" >

                    {/* ── Left Column (2 cols): Input Form ──────────── */}
                    <div className="lg:col-span-2 space-y-6">
                        <div className="bg-[#fff] border border-slate-200 rounded-[5px] p-5 sm:p-2 shadow-xs">
                            <div className="flex items-center gap-2 mb-4 pb-3 border-b border-slate-100">
                                <FaCalculator className="text-violet-600 text-base" />
                                <h2 className="text-base text-slate-800">
                                    បញ្ចូលព័ត៌មានកិច្ចសន្យា
                                </h2>
                            </div>

                            <form onSubmit={handleCalculate}>
                                <fieldset disabled={isFormReadOnly} className="m-0 min-w-0 space-y-4 border-0 p-0">
                                    {/* Row 1: Start Date, Customer Name, Asset Name */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    {/* Start Date */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            ថ្ងៃខែឆ្នាំដាក់បញ្ចាំ <span className="text-rose-500">*</span>
                                        </label>
                                        <CustomDatePicker
                                            value={startDate}
                                            onChange={setStartDate}
                                            valueFormat="iso"
                                            placeholder="DD-MM-YYYY"
                                            ariaLabel="ថ្ងៃខែឆ្នាំដាក់បញ្ចាំ"
                                            disabled={isFormReadOnly}
                                        />
                                    </div>

                                    {/* Customer Name */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            ឈ្មោះអតិថិជន <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><FaUser /></span>
                                            <input
                                                type="text"
                                                value={customerName}
                                                onChange={(e) => setCustomerName(e.target.value)}
                                                placeholder="ឧ. ចន ពេជ្រច័ន្ទដារ៉ា"
                                                required
                                                className="w-full pl-9 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-[#fff] text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-xs"
                                            />
                                        </div>
                                    </div>

                                    {/* Asset Name */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            ប្រភេទទ្រព្យបញ្ចាំ <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><FaGem /></span>
                                            <input
                                                type="text"
                                                value={assetName}
                                                onChange={(e) => setAssetName(e.target.value)}
                                                aria-label="ប្រភេទទ្រព្យបញ្ចាំ"
                                                required
                                                className="w-full pl-9 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-[#fff] text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-xs"
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Row 2: Duration | Contract No | Principal | Rate */}
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                    {/* Duration */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            រយៈពេល <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400 text-sm">#</span>
                                            <input
                                                type="number"
                                                min="1"
                                                value={durationMonths}
                                                onChange={(e) => setDurationMonths(e.target.value)}
                                                placeholder="4"
                                                required
                                                className="w-full pl-8 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-[#fff] text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-xs"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {[1, 2, 3, 4, 6, 12].map(m => (
                                                <button
                                                    key={m}
                                                    type="button"
                                                    onClick={() => setDurationMonths(String(m))}
                                                    className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${durationMonths === String(m)
                                                        ? 'bg-violet-600 text-white border-violet-600'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}>
                                                    {m}ខែ
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Contract Number */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            លេខកិច្ចសន្យា
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><FaHashtag /></span>
                                            <input
                                                type="text"
                                                value={contractNumber}
                                                readOnly
                                                placeholder={contractPrefix ? `${contractPrefix}-00000018` : 'ឧ. LC-B06-00000018'}
                                                className="w-full pl-9 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-slate-50 text-slate-800 text-sm shadow-xs"
                                            />
                                            {contractNumberLoading && <span className="mt-1 block text-[10px] text-slate-400">កំពុងបង្កើតលេខកិច្ចសន្យា...</span>}
                                        </div>
                                    </div>

                                    {/* Principal */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            ប្រាក់ដើម <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">$</span>
                                            <input
                                                type="number"
                                                step="any"
                                                min="0"
                                                value={principalInput}
                                                onChange={(e) => setPrincipalInput(e.target.value)}
                                                placeholder="120"
                                                required
                                                className="w-full pl-8 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-[#fff] text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-xs"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {[100, 120, 200, 500].map(a => (
                                                <button
                                                    key={a}
                                                    type="button"
                                                    onClick={() => setPrincipalInput(String(a))}
                                                    className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${principalInput === String(a)
                                                        ? 'bg-violet-600 text-white border-violet-600'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}>
                                                    ${a}
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Rate */}
                                    <div className="space-y-1.5">
                                        <label className="block text-xs text-slate-700">
                                            អត្រា % <span className="text-rose-500">*</span>
                                        </label>
                                        <div className="relative">
                                            <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">%</span>
                                            <input
                                                type="text"
                                                value={rateInput}
                                                onChange={(e) => setRateInput(e.target.value)}
                                                placeholder="11.5"
                                                required
                                                className="w-full pl-8 pr-3.5 py-2.5 rounded-[5px] border border-slate-300 bg-[#fff] text-slate-800 text-sm focus:outline-none focus:ring-2 focus:ring-violet-500 shadow-xs"
                                            />
                                        </div>
                                        <div className="flex flex-wrap gap-1">
                                            {['11.5', '10', '12', '15'].map(r => (
                                                <button
                                                    key={r}
                                                    type="button"
                                                    onClick={() => setRateInput(r)}
                                                    className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors cursor-pointer ${rateInput === r
                                                        ? 'bg-violet-600 text-white border-violet-600'
                                                        : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                                                        }`}>
                                                    {r}%
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                </fieldset>

                                {/* Action Buttons */}
                                <div className="flex flex-wrap items-center gap-3 pt-3">
                                    {canPerform('calculate') && <button
                                        type="submit"
                                        disabled={isFormReadOnly}
                                        className="px-6 py-2.5 rounded-[5px] bg-gradient-to-r from-violet-600 to-purple-600 hover:from-violet-700 hover:to-purple-700 text-white font-black text-sm flex items-center gap-2 shadow-md shadow-violet-600/25 transition-all transform active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                                        <MdCalculate className="text-lg" /> គណនា
                                    </button>}

                                    {canPerform(activeRecordId ? 'edit' : 'create') && <button
                                        type="button"
                                        onClick={handleSave}
                                        disabled={saving || isFormReadOnly || contractNumberLoading || Boolean(contractNumberError)}
                                        className="px-5 py-2.5 rounded-[5px] bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white text-sm flex items-center gap-2 shadow-md shadow-emerald-600/20 transition-all transform active:scale-95 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                                        {saving ? <FaSpinner className="animate-spin" /> : <FaSave />}
                                        {activeRecordId ? 'រក្សាទុកការកែប្រែ' : 'រក្សាទុក'}
                                    </button>}

                                    <button
                                        type="button"
                                        onClick={handleReset}
                                        className="px-4 py-2.5 rounded-[5px] bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm flex items-center gap-1.5 transition-colors cursor-pointer">
                                        <FaUndo className="text-xs text-slate-500" /> កំណត់ឡើងវិញ
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>

                    {/* ── Right Column (1 col): Saved History Props List ── */}
                    <div className="lg:col-span-1 bg-[#fff] border border-slate-200 rounded-[5px] p-5 shadow-xs flex flex-col h-[480px]">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                            <div className="flex items-center gap-2">
                                <FaHistory className="text-violet-600" />
                                <h3 className="font-bold text-sm text-slate-800">
                                    បញ្ជីបានរក្សាទុក
                                </h3>
                                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-600 border border-emerald-200 shadow-xs">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                                    Realtime
                                </span>
                            </div>
                            <span className="px-2 py-0.5 rounded-full text-xs bg-violet-100 text-violet-700 font-bold">
                                {displayedHistory.length > 0 ? `${displayedHistory.length}/${filteredHistory.length}` : filteredHistory.length}
                            </span>
                            <button
                                type="button"
                                onClick={() => fetchHistory(false)}
                                aria-label="ទាញយកឡើងវិញ"
                                title="ទាញយកឡើងវិញ"
                                disabled={historyLoading}
                                className="ml-2 p-1.5 rounded text-slate-500 hover:bg-violet-50 hover:text-violet-700 disabled:opacity-50"
                            >
                                <FaUndo className={historyLoading ? 'animate-spin' : ''} />
                            </button>
                        </div>

                        {/* Search in History */}
                        <div className="py-1">
                            <div className="relative">
                                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-slate-400 text-xs"><FaSearch /></span>
                                <input
                                    type="text"
                                    value={historySearch}
                                    onChange={(e) => setHistorySearch(e.target.value)}
                                    placeholder="ស្វែងរកតាមឈ្មោះ ឬលេខកិច្ចសន្យា..."
                                    className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs bg-slate-50 focus:bg-[#fff] focus:outline-none focus:ring-1 focus:ring-violet-500"
                                />
                            </div>
                        </div>

                        {/* History Records Scrollable List */}
                        <div
                            onScroll={handleHistoryScroll}
                            className="flex-1 overflow-y-auto space-y-2 pr-1 scroll-smooth">
                            {!isSubBrandSelectionReady ? (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-400 text-xs text-center p-2">
                                    <span>សូមជ្រើសរើស Sub-brand ដើម្បីបង្ហាញទិន្នន័យ</span>
                                </div>
                            ) : historyLoading ? (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-400 text-xs gap-2">
                                    <FaSpinner className="animate-spin text-lg text-violet-500" />
                                    <span>កំពុងទាញយកទិន្នន័យ...</span>
                                </div>
                            ) : historyLoadError && savedHistory.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-40 text-rose-500 text-xs text-center p-2">
                                    <span>មិនអាចទាញយកប្រវត្តិកាលវិភាគបានទេ។ សូមព្យាយាមម្ដងទៀត។</span>
                                    <button
                                        type="button"
                                        onClick={() => fetchHistory(false)}
                                        className="mt-2 px-3 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold"
                                    >
                                        ទាញយកឡើងវិញ
                                    </button>
                                </div>
                            ) : filteredHistory.length === 0 ? (
                                <div className="flex flex-col items-center justify-center h-40 text-slate-400 text-xs text-center p-2">
                                    <FaFileInvoiceDollar className="text-3xl text-slate-300 mb-2" />
                                    <span>មិនទាន់មានទិន្នន័យបានរក្សាទុកទេ</span>
                                    <span className="text-[11px] text-slate-400 mt-1">ចុចប៊ូតុង «រក្សាទុក» ដើម្បីរក្សាទុកកាលវិភាគ។</span>
                                </div>
                            ) : (
                                <>
                                    {displayedHistory.map((item) => {
                                        const isNewlyAdded = newlyAddedId === item._id;
                                        const isActive = activeRecordId === item._id;
                                        const followsFormula = followsInstallmentFormula(item);
                                        return (
                                            <div
                                                key={item._id}
                                                onClick={() => handleLoadRecord(item)}
                                                className={`p-2 rounded-[5px] border text-xs cursor-pointer transition-all ${followsFormula
                                                    ? 'bg-red-50 border-red-500 shadow-xs ring-1 ring-red-400'
                                                    : isNewlyAdded
                                                        ? 'bg-emerald-50 border-emerald-400 shadow-md ring-2 ring-emerald-400 animate-pulse'
                                                        : isActive
                                                            ? 'bg-violet-50 border-violet-400 shadow-xs ring-1 ring-violet-400'
                                                            : 'bg-[#fff] border-slate-200 hover:border-violet-300 hover:bg-slate-50'
                                                    }`}>
                                                <div className="flex items-start justify-between gap-1">
                                                    <div className="flex items-center gap-1.5 font-bold text-slate-800 truncate">
                                                        <span>{item.customerName || 'អតិថិជនទូទៅ'}</span>
                                                        {isNewlyAdded && (
                                                            <span className="px-1.5 py-0.2 rounded-full text-[9px] bg-emerald-600 text-white font-bold tracking-tight animate-bounce">
                                                                ថ្មី
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center gap-1">
                                                        {canPerform('delete') && <button
                                                            type="button"
                                                            onClick={(e) => handleDeleteRecord(item._id, e)}
                                                            title="លុប"
                                                            className="p-2 rounded hover:bg-rose-100 text-slate-400 hover:text-rose-600 transition-colors">
                                                            <FaTrash className="text-[10px]" />
                                                        </button>}
                                                    </div>
                                                </div>

                                                <div className="text-slate-500 text-[11px] mt-1 flex items-center justify-between">
                                                    <span>{item.assetName} {item.contractNumber ? `(#${item.contractNumber})` : ''}</span>
                                                    <span className="font-bold text-slate-700 font-mono">${item.principal}</span>
                                                </div>

                                                <div className="text-slate-400 text-[10px] mt-1 flex items-center justify-between pt-1 border-t border-slate-100">
                                                    <span>{formatDate(item.startDate)} • {item.months} ខែ</span>
                                                    <span className="text-violet-600 font-semibold font-mono">ការប្រាក់ ${item.monthlyInterest}/ខែ</span>
                                                </div>
                                            </div>
                                        );
                                    })}

                                    {/* Load More Indicator / Button on bottom */}
                                    {hasMoreHistory && (
                                        <div className="py-2.5 text-center">
                                            <button
                                                type="button"
                                                onClick={() => setDisplayLimit(prev => Math.min(prev + 10, filteredHistory.length))}
                                                className="w-full py-1.5 px-3 rounded-lg text-[11px] bg-violet-50 hover:bg-violet-100 text-violet-700 font-semibold border border-violet-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs">
                                                <span>បង្ហាញបន្ថែម +១០ ({displayedHistory.length}/{filteredHistory.length})</span>
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>
                </div>

                {/* ── Print Document Preview ─────────────────────── */}
                {result && (
                    <div
                        id="cs2-print-area"
                        className="bg-[#fff] overflow-hidden w-full mx-auto"
                        style={{ fontFamily: "'Noto Serif Khmer', 'Khmer OS Battambang', serif" }}>

                        {/* KH Royal Header */}
                        <div className="text-center pt-8 px-8">
                            <p className="text-sm text-slate-700 tracking-widest" style={{ fontFamily: 'moul' }}>
                                ព្រះរាជាណាចក្រកម្ពុជា
                            </p>
                            <p className="text-sm text-slate-700 tracking-widest" style={{ fontFamily: 'moul' }}>
                                ជាតិ សាសនា ព្រះមហាក្សត្រ
                            </p>
                            <p className="text-sm text-slate-700 tracking-widest text-[18px]">
                                {'\u{1F65C}'}{'\u{1F65C}'}{'\u{1F66A}'}{'\u{1F65E}'}{'\u{1F65E}'}
                            </p>
                            <div className="flex justify-center my-2">
                                <div className="h-0.5 w-32 rounded" />
                            </div>
                            <h4 className="text-[#2750F5] text-[14px] mt-2" style={{ fontFamily: 'moul' }}>
                                កាលវិភាគសងប្រាក់
                            </h4>
                        </div>

                        {/* Meta Info */}
                        <div className="cs2-meta-grid cs2-page-margin py-4 grid grid-cols-2 gap-x-12 gap-y-2 text-xs w-full">
                            {/* Left Meta */}
                            <div className="space-y-2 w-full">
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="whitespace-nowrap text-slate-800 text-[13px]">ថ្ងៃខែឆ្នាំដាក់បញ្ចាំ៖</span>
                                    <span className="text-blue-500 font-bold  text-[13px]">
                                        {formatDate(result.startDate)}
                                    </span>
                                </div>
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800  text-[13px]">ចំនួនទឹកប្រាក់បញ្ចាំ៖</span>
                                    <span className="text-blue-500 font-bold  text-[13px]">
                                        {result.principal.toLocaleString('km-KH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })} USD
                                    </span>
                                </div>
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800  text-[13px]">រយៈពេល (ចំនួនខែ)៖</span>
                                    <span className="text-blue-500 font-bold text-right  text-[13px]">{result.months}</span>
                                </div>
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800 text-[13px]">ការប្រាក់ និងសេវាជួល៖</span>
                                    <span className="font-black text-right  text-[13px] text-blue-500">
                                        {result.monthlyInterest.toLocaleString('km-KH', { minimumFractionDigits: 1, maximumFractionDigits: 2 })} $
                                    </span>
                                </div>
                            </div>

                            {/* Right Meta */}
                            <div className="space-y-2 text-left w-full">
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800  text-[13px]">ឈ្មោះអតិថិជន៖</span>
                                    <span className="text-blue-500 font-bold  text-[13px] text-right">{result.customerName || '—'}</span>
                                </div>
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800 text-[13px]">ប្រភេទទ្រព្យបញ្ចាំ៖</span>
                                    <span className="text-blue-500 font-bold text-[13px] text-right">{result.assetName || '—'}</span>
                                </div>
                                <div className="cs2-meta-row flex items-center justify-between w-full">
                                    <span className="text-slate-800 text-[13px]">លេខកិច្ចសន្យា៖</span>
                                    <span className="text-blue-500 font-bold text-[13px] text-right">
                                        {result.contractNumber || '—'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        {/* Schedule Table */}
                        <div className="overflow-x-auto cs2-page-margin">
                            <table className="w-full border-collapse border border-black text-xs sm:text-sm">
                                <tbody>
                                    <tr className='border border-black'>
                                        <th className="px-4 py-1 border border-black text-[11px]"><span className='text-black text-bold text-[13px]'>ខែទី</span></th>
                                        <th className="px-4 py-1 border border-black text-[11px]"><span className='text-black text-bold text-[13px]'>ថ្ងៃបង់ប្រាក់</span></th>
                                        <th className="px-4 py-1 border border-black text-[11px]"><span className='text-black text-bold text-[13px]'>ទឹកប្រាក់ត្រូវបង់សរុប</span></th>
                                        <th className="px-4 py-1 border border-black text-[11px]"><span className='text-black text-bold text-[13px]'>ការប្រាក់ត្រូវបង់</span></th>
                                        <th className="px-4 py-1 border border-black text-[11px]"><span className='text-black text-bold text-[13px]'>សមតុល្យនៅសល់</span></th>
                                    </tr>
                                </tbody>
                                <tbody>
                                    {result.schedule.map((row) => (
                                        <tr key={row.no}
                                            className="text-center">
                                            <td className="px-3 border border-black text-slate-900"><span className="cs2-cell-text">{row.no}</span></td>
                                            <td className="px-4 border border-black text-slate-900 text-left py-1">
                                                <span className="cs2-cell-text">{formatDateWithWeekday(row.dueDate)}</span>
                                            </td>
                                            <td className="px-4 border border-black text-slate-900">
                                                <span className="cs2-cell-text">{row.totalDueMonth ? row.totalDueMonth.toLocaleString('km-KH', { minimumFractionDigits: 1, maximumFractionDigits: 2 }) : ''}</span>
                                            </td>
                                            <td className="px-4 border border-black text-slate-900">
                                                <span className="cs2-cell-text">{result.monthlyInterest.toLocaleString('km-KH', { minimumFractionDigits: 1, maximumFractionDigits: 2 })}</span>
                                            </td>
                                            <td className="px-3 border border-black text-slate-900">
                                                <span className="cs2-cell-text">{formatMoney(row.remainingBalance)}</span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                            <p className='text-left mt-4 text-[12px] font-bold '>
                                <span className='text-red-900'>ចំណាំ៖</span> ករណីអតិថិជនបានបង់ការប្រាក់រួចហើយ មិនអាចដកប្រាក់វិញបានទេ (ដោយគ្មានលក្ខខណ្ឌ)។
                            </p>
                        </div>

                        {/* Signature Block */}
                        <div className="cs2-signature-grid w-full mt-6 cs2-page-margin pb-1 grid grid-cols-2 gap-12 text-xs text-slate-800">
                            <div className="cs2-signature-col flex flex-col items-center justify-center text-center w-full">
                                <p className="text-[13px] font-bold text-slate-800 text-center w-full" style={{ fontFamily: 'moul' }}></p>
                                <div className="cs2-signature-line mt-16 w-[180px] mx-auto" />
                            </div>
                            <div className="cs2-signature-col flex flex-col items-center justify-center text-center w-full">
                                <p className="text-[11px] font-bold text-slate-800 text-center w-full text-blue-500"><span className='text-blue-500 font-bold text-[12px]'>ឈ្មោះអតិថិជន</span></p>
                                <div className="cs2-signature-lin font-bold mt-16 w-[180px] mx-auto text-blue-500"><span className='text-blue-500 font-bold text-[12px]'>{result.customerName || '—'}</span></div>
                            </div>
                        </div>

                        {/* Address Footer */}
                        <div className="cs2-address-footer text-center pb-4 text-[12px] pt-8 mt-6 cs2-page-margin" style={{ fontFamily: 'khmer' }}>
                            {/* អាសយដ្ឋាន៖ {scheduleAddress} */}
                        </div>
                    </div>
                )}

                {/* ── Full History Modal (if user wants bigger view) ──── */}
                {showHistoryModal && (
                    <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-2">
                        <div className="bg-[#fff] rounded-[5px] max-w-3xl w-full max-h-[85vh] flex flex-col shadow-2xl border border-slate-200 overflow-hidden animate-scaleUp">
                            <div className="p-2 sm:p-2 border-b border-slate-100 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <FaHistory className="text-violet-600 text-lg" />
                                    <h3 className="font-black text-base text-slate-800">
                                        ប្រវត្តិដែលបានរក្សាទុក ({savedHistory.length})
                                    </h3>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowHistoryModal(false)}
                                    className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600 transition-colors cursor-pointer">
                                    ✕
                                </button>
                            </div>

                            <div className="p-2 border-b border-slate-100">
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400"><FaSearch /></span>
                                    <input
                                        type="text"
                                        value={historySearch}
                                        onChange={(e) => setHistorySearch(e.target.value)}
                                        placeholder="ស្វែងរកតាមឈ្មោះអតិថិជន លេខកិច្ចសន្យា ឬប្រភេទទ្រព្យ..."
                                        className="w-full pl-9 pr-3.5 py-2 rounded-[5px] border border-slate-200 text-sm bg-slate-50 focus:bg-[#fff] focus:outline-none focus:ring-2 focus:ring-violet-500"
                                    />
                                </div>
                            </div>

                            <div className="flex-1 overflow-y-auto p-2 space-y-2">
                                {filteredHistory.length === 0 ? (
                                    <div className="text-center py-12 text-slate-400 text-sm">
                                        មិនមានទិន្នន័យត្រូវបង្ហាញទេ
                                    </div>
                                ) : (
                                    filteredHistory.map((item) => (
                                        <div
                                            key={item._id}
                                            className={`p-2 rounded-[5px] border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${followsInstallmentFormula(item) ? 'border-red-500 bg-red-50/30' : 'border-slate-200 hover:border-violet-300 hover:bg-violet-50/20'}`}>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <span className="font-black text-slate-800 text-sm">
                                                        {item.customerName || 'អតិថិជនទូទៅ'}
                                                    </span>
                                                    {item.contractNumber && (
                                                        <span className="px-2 py-0.5 rounded text-[11px] bg-slate-100 text-slate-600">
                                                            #{item.contractNumber}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                                    <span>ទ្រព្យ៖ <strong className="text-slate-700">{item.assetName}</strong></span>
                                                    <span>ថ្ងៃចាប់ផ្តើម៖ <strong className="text-slate-700 font-mono">{formatDate(item.startDate)}</strong></span>
                                                    <span>រយៈពេល៖ <strong className="text-slate-700">{item.months} ខែ</strong></span>
                                                    <span>ប្រាក់ដើម៖ <strong className="text-emerald-700 font-mono">${item.principal}</strong></span>
                                                    <span>ការប្រាក់/ខែ៖ <strong className="text-violet-700 font-mono">${item.monthlyInterest}</strong></span>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        handleLoadRecord(item);
                                                        setShowHistoryModal(false);
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs flex items-center gap-1.5 transition-all cursor-pointer">
                                                    <FaEye /> មើល / បើក
                                                </button>
                                                {canPerform('delete') && <button
                                                    type="button"
                                                    onClick={(e) => handleDeleteRecord(item._id, e)}
                                                    className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-600 text-xs flex items-center gap-1.5 border border-rose-200 transition-all cursor-pointer">
                                                    <FaTrash /> លុប
                                                </button>}
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </div>
                )}

            </div>
            </div>
    );
};

export default ReCalculateSchedule;