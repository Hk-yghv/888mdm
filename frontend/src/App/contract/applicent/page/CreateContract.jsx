import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
    FaArrowLeft,
    FaArrowRight,
    FaCheck,
    FaExclamationCircle,
    FaFileContract,
    FaIdBadge,
    FaMobileAlt,
    FaPhoneAlt,
    FaSave,
    FaUser,
} from 'react-icons/fa';
import { MdOutlineInfo, MdLocationOn } from 'react-icons/md';

import CustomerInformation from '../components/create_contract/CustomerInformation';
import CustomerContact from '../components/create_contract/CustomerContact';
import CustomerAddress from '../components/create_contract/CustomerAddress';
import ContractInfo from '../components/create_contract/ContractInfo';
import DeviceInfo from '../components/create_contract/DeviceInfo';
import ModalSaveConfirm from '../components/create_contract/ModalSaveConfirm';
import ModalSubmitContract from '../components/create_contract/ModalSubmitContract';
import {
    applyContractAction,
    createContract,
    getLastCustomerIdNumber,
    updateContract,
} from '../../../../services/contracts';
import { getCurrentSession } from '../../../../services/accounts';
import { getCurrentBrandId, getCurrentSubBrandId } from '../../../../utils/currentBrand';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import { createEmptyRelativePhone, normalizeRelativePhones } from '../../../../utils/relativePhones';
import {
    computeCreateContractProgress,
    getFirstIncompleteCreateContractRequirement,
    getHistoryServiceEntriesForSave,
    hasIncompleteHistoryServiceEntries,
    hasValidCardDateRange,
    normalizeHistoryServiceEntries,
} from './applicantFormUtils';
import './CreateContract.css';

const CreateContract = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const canPerform = usePageActionPermissions('/contract/applicant/applicant_create');
    const isEditMode = Boolean(location.state?.editMode && location.state?.contractId);
    const isCreateEntryAllowed = isEditMode || location.state?.fromChooseCustomer === true;
    const isCustomerDeviceOnlyEdit = isEditMode && Boolean(location.state?.customerDeviceOnly);
    const contractId = location.state?.contractId;
    const [savedContractId, setSavedContractId] = useState(contractId || '');
    const returnPath = location.state?.returnPath || '/contract/applicant/applicant_list';
    const selectedCustomer = !isEditMode && typeof location.state?.customer === 'object' && location.state.customer !== null
        ? location.state.customer
        : {};
    const customerName = !isEditMode && typeof location.state?.customer === 'string' ? location.state.customer : '';
    const initialData = isEditMode ? location.state.contractData || {} : selectedCustomer;
    const scannedFields = !isEditMode && location.state?.scannedFields
        && typeof location.state.scannedFields === 'object'
        ? location.state.scannedFields
        : {};
    const addressSearchSources = !isEditMode && Array.isArray(location.state?.scanSources)
        ? location.state.scanSources.filter((source) => (
            typeof source?.url === 'string'
            && /^https?:\/\//i.test(source.url)
            && typeof source.title === 'string'
        ))
        : [];
    const initialCreateBy = isEditMode ? location.state.createBy || '' : '';
    const initialRelativePhones = normalizeRelativePhones(initialData.relativePhones);
    const activeBrandId = getCurrentBrandId();
    const activeSubBrandId = getCurrentSubBrandId();

    // Main Tab: 'customer' | 'contract' | 'device'
    const [mainTab, setMainTab] = useState('customer');
    const [tabDirection, setTabDirection] = useState('right');

    // Customer Sub Tab: 'information' | 'contact' | 'address'
    const [customerSubTab, setCustomerSubTab] = useState('information');

    // Current logged-in account name (auto-fill createBy)
    const [accountName, setAccountName] = useState('');

    // Modal state for Save confirmation and Submit Contract
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);
    const [isAutoSaving, setIsAutoSaving] = useState(false);
    const [submitAttempted, setSubmitAttempted] = useState(Boolean(location.state?.submitMissingRequirement));
    const [submitFocusKey, setSubmitFocusKey] = useState(location.state?.submitMissingRequirement?.key || '');
    const [submitFocusRequest, setSubmitFocusRequest] = useState(location.state?.submitMissingRequirement?.key ? 1 : 0);
    const submitNavigationHandledRef = useRef(false);

    // Toast message state
    const [toastState, setToastState] = useState(null);
    const toastTimerRef = useRef(null);
    const contentScrollRef = useRef(null);
    const [isCustomerIdLoading, setIsCustomerIdLoading] = useState(!initialData.customerId);
    const [generatedCustomerId] = useState(!initialData.customerId);

    // Form Data State
    const [formData, setFormData] = useState({
        // Customer Information
        customerId: initialData.customerId || '',
        nameEn: initialData.nameEn || customerName,
        nameKh: initialData.nameKh || '',
        gender: initialData.gender || '',
        dob: initialData.dob || '',
        phones: Array.isArray(initialData.phones) && initialData.phones.length
            ? initialData.phones
            : initialData.phones ? [initialData.phones] : [''],
        idType: initialData.idType || '',
        idTypeId: initialData.idTypeId || '',
        idNumber: initialData.idNumber || '',
        idCardValidFrom: initialData.idCardValidFrom || '',
        idCardExpiredDate: initialData.idCardExpiredDate || '',
        relativePhones: initialRelativePhones.length
            ? initialRelativePhones
            : [createEmptyRelativePhone()],
        brand: initialData.brand || '',
        brandId: isEditMode ? initialData.brandId || '' : activeBrandId || initialData.brandId || '',
        subBrand: initialData.subBrand || '',
        subBrandId: isEditMode ? initialData.subBrandId || '' : activeSubBrandId || initialData.subBrandId || '',

        // Customer Address - Current
        currentProvince: initialData.currentProvince || '',
        currentDistrict: initialData.currentDistrict || '',
        currentCommune: initialData.currentCommune || '',
        currentVillage: initialData.currentVillage || '',
        currentStreet: initialData.currentStreet || '',
        currentHouse: initialData.currentHouse || '',

        // Customer Address - Permanent
        permanentProvince: initialData.permanentProvince || '',
        permanentDistrict: initialData.permanentDistrict || '',
        permanentCommune: initialData.permanentCommune || '',
        permanentVillage: initialData.permanentVillage || '',
        permanentStreet: initialData.permanentStreet || '',
        permanentHouse: initialData.permanentHouse || '',

        // Customer Address - Birth
        birthProvince: initialData.birthProvince || '',
        birthDistrict: initialData.birthDistrict || '',
        birthCommune: initialData.birthCommune || '',
        birthVillage: initialData.birthVillage || '',
        birthStreet: initialData.birthStreet || '',
        birthHouse: initialData.birthHouse || '',

        // Contract Info
        product: initialData.product || '',
        productId: initialData.productId || '',
        frequency: initialData.frequency || '',
        frequencyId: initialData.frequencyId || '',
        frequencyCode: initialData.frequencyCode || '',
        term: initialData.term || '',
        termPeriods: initialData.termPeriods || '',
        pawnPrice: initialData.pawnPrice || '',
        interestRate: initialData.interestRate || '',
        principal: initialData.principal || '',
        paymentMethod: initialData.paymentMethod1 || initialData.paymentMethod || '',
        paymentMethod1: initialData.paymentMethod1 || initialData.paymentMethod || '',
        paymentMethodId: initialData.paymentMethodId || '',

        // Device Info
        productType: initialData.productType || '',
        productTypeId: initialData.productTypeId || '',
        deviceModel: scannedFields.deviceModel || initialData.deviceModel || '',
        modelId: initialData.modelId || '',
        color: initialData.color || '',
        colorId: initialData.colorId || '',
        version: scannedFields.version || initialData.version || '',
        capacity: scannedFields.capacity || initialData.capacity || '',
        modelNumber: scannedFields.modelNumber || initialData.modelNumber || '',
        modelNumberId: initialData.modelNumberId || '',
        capacityId: initialData.capacityId || '',
        serialNumber: scannedFields.serialNumber || initialData.serialNumber || '',
        imei: initialData.imei || '',
        marketPrice: initialData.marketPrice || '',
        hotSale: initialData.hotSale || '',
        historyService: normalizeHistoryServiceEntries(initialData.historyService),
    });

    const updateFormData = (fields) => {
        setFormData((prev) => ({ ...prev, ...fields }));
    };

    useEffect(() => {
        if (!isCreateEntryAllowed) {
            navigate('/contract/applicant/applicant_list', { replace: true });
        }
    }, [isCreateEntryAllowed, navigate]);

    const scrollStageTop = () => {
        contentScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const changeMainTab = (nextTab) => {
        const order = isCustomerDeviceOnlyEdit ? ['customer', 'device'] : ['customer', 'device', 'contract'];
        setTabDirection(order.indexOf(nextTab) >= order.indexOf(mainTab) ? 'right' : 'left');
        setMainTab(nextTab);
        scrollStageTop();
    };

    const changeCustomerSubTab = (nextTab) => {
        const order = ['information', 'contact', 'address'];
        setTabDirection(order.indexOf(nextTab) >= order.indexOf(customerSubTab) ? 'right' : 'left');
        setCustomerSubTab(nextTab);
        scrollStageTop();
    };

    const showToast = useCallback((text, tone = 'success', duration = 2600) => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        setToastState({ text, tone });
        toastTimerRef.current = setTimeout(() => {
            setToastState(null);
            toastTimerRef.current = null;
        }, duration);
    }, []);

    useEffect(() => {
        let isCurrentRequest = true;
        getCurrentSession()
            .then((session) => {
                if (!isCurrentRequest) return;
                const name = session?.account?.name || session?.account?.username;
                if (typeof name === 'string' && name.trim()) {
                    setAccountName(name.trim());
                    return;
                }
                showToast('Could not load the current account name.', 'error');
            })
            .catch((error) => {
                if (isCurrentRequest) {
                    showToast(`Could not load the current account name: ${error.message}`, 'error');
                }
            });
        return () => {
            isCurrentRequest = false;
        };
    }, [showToast]);

    useEffect(() => () => {
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    }, []);

    useEffect(() => {
        if (location.state?.scanWarning) {
            showToast(location.state.scanWarning, 'error', 5000);
        }
    }, [location.state?.scanWarning, showToast]);

    useEffect(() => {
        if (initialData.customerId) return undefined;

        let isCurrentRequest = true;
        getLastCustomerIdNumber()
            .then((lastNumber) => {
                if (isCurrentRequest) {
                    const customerId = `ID-${String(lastNumber + 1).padStart(7, '0')}`;
                    setFormData((previous) => ({ ...previous, customerId }));
                }
            })
            .catch((error) => {
                if (isCurrentRequest) {
                    showToast(`មិនអាចបង្កើត Customer ID៖ ${error.message}`, 'error', 3200);
                }
            })
            .finally(() => {
                if (isCurrentRequest) setIsCustomerIdLoading(false);
            });

        return () => {
            isCurrentRequest = false;
        };
    }, [initialData.customerId, showToast]);

    const refreshGeneratedCustomerId = async () => {
        const lastNumber = await getLastCustomerIdNumber();
        const customerId = `ID-${String(lastNumber + 1).padStart(7, '0')}`;
        setFormData((previous) => ({ ...previous, customerId }));
    };

    const canSaveAction = canPerform(isEditMode ? 'edit' : 'create');

    // Open Save Confirmation Modal
    const handleSave = useCallback(() => {
        setIsSaveModalOpen(true);
    }, []);

    useEffect(() => {
        const handleKeyDown = (event) => {
            if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
                if (!canSaveAction || isSaveModalOpen || isSubmitModalOpen) return;
                event.preventDefault();
                handleSave();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [canSaveAction, isSaveModalOpen, isSubmitModalOpen, handleSave]);

    // Action when user confirms Save inside modal
    const handleConfirmSave = async (createBy) => {
        if (hasIncompleteHistoryServiceEntries(formData.historyService)) {
            showToast('Please select a Status for each History Service Name.', 'error');
            return false;
        }
        if (!hasValidCardDateRange(formData.idCardValidFrom, formData.idCardExpiredDate)) {
            showToast('Card start date must be on or before the expired date.', 'error');
            return false;
        }
        const contractData = {
            ...formData,
            historyService: getHistoryServiceEntriesForSave(formData.historyService),
        };
        try {
            if (savedContractId) {
                await updateContract(savedContractId, { data: contractData, createBy });
            } else {
                const result = await createContract({ action: 'save', data: contractData, createBy, generatedCustomerId });
                if (!result?.contract?._id) throw new Error('The server did not return the saved Contract ID');
                setSavedContractId(String(result.contract._id));
            }
            setIsSaveModalOpen(false);
            showToast(`រក្សាទុកបានជោគជ័យដោយ ${createBy}! (Saved successfully!)`, 'success');
            setTimeout(() => navigate(returnPath), 700);
            return true;
        } catch (error) {
            if (error.status === 409 && generatedCustomerId && !savedContractId) {
                try {
                    await refreshGeneratedCustomerId();
                    showToast('Customer ID មានអ្នកប្រើរួចហើយ។ បានបង្កើត ID ថ្មី សូមចុច Save ម្តងទៀត។', 'error', 3400);
                } catch (refreshError) {
                    showToast(`មិនអាចបង្កើត Customer ID ថ្មី៖ ${refreshError.message}`, 'error');
                }
                return false;
            }
            showToast(`រក្សាទុកមិនបាន៖ ${error.message}`, 'error');
            return false;
        }
    };

    // Open Submit Contract Modal
    const handleSubmit = () => {
        const missingRequirement = getFirstIncompleteCreateContractRequirement(
            formData,
            isCustomerDeviceOnlyEdit,
        );
        if (missingRequirement) {
            setSubmitAttempted(true);
            setSubmitFocusKey(missingRequirement.key);
            setSubmitFocusRequest((request) => request + 1);
            const targetIndex = stepFlow.findIndex((step) => (
                step.mainTab === missingRequirement.mainTab
                && (missingRequirement.customerSubTab === undefined
                    || step.customerSubTab === missingRequirement.customerSubTab)
            ));
            if (targetIndex >= 0) goToFlowStep(targetIndex);
            showToast(`Please complete the required field: ${missingRequirement.label}.`, 'error');
            return;
        }
        setIsSubmitModalOpen(true);
    };

    // Action when user confirms Submit inside modal
    const handleConfirmSubmit = async ({ createBy, executedBy, registrationsBy, date, time }) => {
        if (hasIncompleteHistoryServiceEntries(formData.historyService)) {
            showToast('Please select a Status for each History Service Name.', 'error');
            return false;
        }
        if (!hasValidCardDateRange(formData.idCardValidFrom, formData.idCardExpiredDate)) {
            showToast('Card start date must be on or before the expired date.', 'error');
            return false;
        }
        const contractData = {
            ...formData,
            historyService: getHistoryServiceEntriesForSave(formData.historyService),
        };
        try {
            let result;
            if (savedContractId) {
                result = await applyContractAction(savedContractId, {
                    action: 'submit',
                    data: contractData,
                    createBy,
                    executedBy,
                    registrationsBy,
                    date,
                    time,
                });
            } else {
                result = await createContract({
                    action: 'submit',
                    data: contractData,
                    createBy,
                    executedBy,
                    registrationsBy,
                    date,
                    time,
                    generatedCustomerId,
                });
            }
            setIsSubmitModalOpen(false);
            const alertWarnings = Array.isArray(result?.alertWarnings) ? result.alertWarnings : [];
            showToast(
                alertWarnings.length
                    ? `Contract submitted, but the Telegram alert has an issue: ${alertWarnings.join('; ')}`
                    : 'កុងត្រាត្រូវបានបញ្ជូនដោយជោគជ័យ! (Contract submitted successfully!)',
                alertWarnings.length ? 'error' : 'success',
                3400,
            );
            setTimeout(() => navigate('/contract/approve/approval_list'), 900);
            return true;
        } catch (error) {
            if (error.status === 409 && generatedCustomerId && !savedContractId) {
                try {
                    await refreshGeneratedCustomerId();
                    showToast('Customer ID មានអ្នកប្រើរួចហើយ។ បានបង្កើត ID ថ្មី សូមចុច Submit ម្តងទៀត។', 'error', 3400);
                } catch (refreshError) {
                    showToast(`មិនអាចបង្កើត Customer ID ថ្មី៖ ${refreshError.message}`, 'error');
                }
                return false;
            }
            showToast(`បញ្ជូនមិនបាន៖ ${error.message}`, 'error');
            return false;
        }
    };

    const handleCancel = () => {
        navigate(returnPath);
    };

    const progress = useMemo(
        () => computeCreateContractProgress(formData, isCustomerDeviceOnlyEdit),
        [formData, isCustomerDeviceOnlyEdit],
    );

    const stepFlow = useMemo(() => ([
        { mainTab: 'customer', customerSubTab: 'information', label: 'Information' },
        { mainTab: 'customer', customerSubTab: 'contact', label: 'Contact' },
        { mainTab: 'customer', customerSubTab: 'address', label: 'Address' },
        { mainTab: 'device', customerSubTab: null, label: 'Device Info' },
        ...(!isCustomerDeviceOnlyEdit
            ? [{ mainTab: 'contract', customerSubTab: null, label: 'Contract Info' }]
            : []),
    ]), [isCustomerDeviceOnlyEdit]);
    const missingSubmitRequirement = submitAttempted
        ? getFirstIncompleteCreateContractRequirement(formData, isCustomerDeviceOnlyEdit)
        : null;

    useEffect(() => {
        if (!submitFocusKey || !submitFocusRequest) return undefined;
        const frame = window.requestAnimationFrame(() => {
            const target = document.querySelector(`[data-required-field="${submitFocusKey}"]`);
            if (!target) return;
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        });
        return () => window.cancelAnimationFrame(frame);
    }, [submitFocusKey, submitFocusRequest, mainTab, customerSubTab]);

    const currentFlowIndex = stepFlow.findIndex((step) => (
        step.mainTab === mainTab && (step.mainTab !== 'customer' || step.customerSubTab === customerSubTab)
    ));

    const goToFlowStep = (nextIndex) => {
        const target = stepFlow[nextIndex];
        if (!target) return;
        setTabDirection(nextIndex >= currentFlowIndex ? 'right' : 'left');
        setMainTab(target.mainTab);
        if (target.customerSubTab) setCustomerSubTab(target.customerSubTab);
        scrollStageTop();
    };

    useEffect(() => {
        const requirement = location.state?.submitMissingRequirement;
        if (submitNavigationHandledRef.current || !isEditMode || !requirement?.key) return;
        submitNavigationHandledRef.current = true;
        setMainTab(requirement.mainTab);
        if (requirement.customerSubTab) setCustomerSubTab(requirement.customerSubTab);
    }, [isEditMode, location.state]);

    const handleNextFlowStep = async () => {
        const nextIndex = currentFlowIndex + 1;
        if (!stepFlow[nextIndex] || isAutoSaving) return;
        if (!canSaveAction) {
            showToast('You do not have permission to save this Application.', 'error');
            return;
        }
        if (isCustomerIdLoading || !formData.customerId) {
            showToast('Please wait for the Customer ID to finish generating.', 'error');
            return;
        }
        if (hasIncompleteHistoryServiceEntries(formData.historyService)) {
            showToast('Please select a Status for each History Service Name.', 'error');
            return;
        }
        if (!hasValidCardDateRange(formData.idCardValidFrom, formData.idCardExpiredDate)) {
            showToast('Card start date must be on or before the expired date.', 'error');
            return;
        }

        const contractData = {
            ...formData,
            historyService: getHistoryServiceEntriesForSave(formData.historyService),
        };
        setIsAutoSaving(true);
        try {
            if (savedContractId) {
                await updateContract(savedContractId, { data: contractData });
            } else {
                const result = await createContract({
                    action: 'save',
                    data: contractData,
                    autoSave: true,
                    generatedCustomerId,
                });
                if (!result?.contract?._id) throw new Error('The server did not return the saved Application ID');
                setSavedContractId(String(result.contract._id));
            }
            showToast('Application saved automatically.', 'success');
            goToFlowStep(nextIndex);
        } catch (error) {
            if (error.status === 409 && generatedCustomerId && !savedContractId) {
                try {
                    await refreshGeneratedCustomerId();
                    showToast('Customer ID is already in use. A new ID was generated; click Next again.', 'error', 3400);
                } catch (refreshError) {
                    showToast(`Could not generate a new Customer ID: ${refreshError.message}`, 'error');
                }
            } else {
                showToast(`Automatic save failed: ${error.message}`, 'error');
            }
        } finally {
            setIsAutoSaving(false);
        }
    };

    const mainTabs = useMemo(() => ([
        {
            id: 'customer',
            stepNumber: 1,
            title: 'Customer',
            subtitle: 'Profile, Contact & Address',
            icon: FaUser,
            complete: progress.customerInfoComplete && progress.customerContactComplete && progress.customerAddressComplete,
        },
        {
            id: 'device',
            stepNumber: 2,
            title: 'Device Info',
            subtitle: formData.deviceModel || 'Model, IMEI & History',
            icon: FaMobileAlt,
            complete: progress.deviceComplete,
        },
        ...(!isCustomerDeviceOnlyEdit ? [{
            id: 'contract',
            stepNumber: 3,
            title: 'Contract Info',
            subtitle: formData.pawnPrice ? `${formData.product || 'Loan'} · $${formData.pawnPrice}` : 'Terms & Pricing',
            icon: FaFileContract,
            complete: progress.contractComplete,
        }] : []),
    ]), [isCustomerDeviceOnlyEdit, progress, formData.pawnPrice, formData.product, formData.deviceModel]);

    const currentCustomerName = formData.nameEn || formData.nameKh || customerName;
    const headerCustomerName = formData.nameEn || formData.nameKh || initialData.nameEn || initialData.nameKh || customerName;

    if (!isCreateEntryAllowed) return null;

    return (
        <div className="contract-create-shell flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden p-4 md:p-5">
            <div className="contract-create-card flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-[0_12px_36px_-14px_rgba(15,23,42,0.12)] backdrop-blur-md">
                <div className="h-1 w-full shrink-0 bg-gradient-to-r from-blue-950 via-blue-600 to-sky-400" />

                {/* ============ Top Header ============ */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 px-5 py-3.5 select-none">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleCancel}
                            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-900 active:scale-95"
                            title="Back to Applicant List"
                            aria-label="Back to Applicant List"
                        >
                            <FaArrowLeft className="text-sm" />
                        </button>
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <h1 className="text-xl font-extrabold leading-tight tracking-tight text-slate-900 md:text-2xl">
                                    {isEditMode ? 'Edit Contract' : 'Create Contract'}
                                </h1>
                                <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-bold text-blue-800">
                                    <FaIdBadge className="text-[10px]" aria-hidden="true" />
                                    {isCustomerIdLoading ? 'Generating ID…' : (formData.customerId || 'New Customer')}
                                </span>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Complete each step below · Press <kbd className="rounded border border-slate-300 bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">Ctrl+S</kbd> to save anytime
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        {headerCustomerName && (
                            <div className="rounded-xl border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-medium text-blue-900">
                                Customer: <span className="font-bold">{headerCustomerName}</span>
                            </div>
                        )}
                        <div className="w-40">
                            <div className="mb-1 flex items-center justify-between text-[11px] font-bold">
                                <span className="text-slate-500">Form Progress</span>
                                <span className={progress.percent === 100 ? 'text-emerald-600' : 'text-blue-700'}>
                                    {progress.percent}%
                                </span>
                            </div>
                            <div className="contract-progress-track">
                                <div className="contract-progress-fill" style={{ width: `${progress.percent}%` }} />
                            </div>
                        </div>
                    </div>
                </div>

                {addressSearchSources.length > 0 && (
                    <aside className="border-b border-amber-200 bg-amber-50 px-5 py-3 text-xs text-amber-950" role="note">
                        <p className="font-semibold">Address web-search references — verify suggested changes before saving.</p>
                        <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
                            {addressSearchSources.map((source) => (
                                <li key={source.url}>
                                    <a
                                        href={source.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="underline decoration-amber-500 underline-offset-2"
                                    >
                                        {source.title}
                                    </a>
                                </li>
                            ))}
                        </ul>
                    </aside>
                )}

                {/* ============ Main Stepper Tabs ============ */}
                <div className="shrink-0 border-b border-slate-200/80 bg-slate-50/60 px-5 py-3 select-none">
                    <div className="grid gap-2.5 sm:grid-cols-3">
                        {mainTabs.map((tab) => {
                            const Icon = tab.icon;
                            const isActive = mainTab === tab.id;
                            return (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => changeMainTab(tab.id)}
                                    className={`contract-step-tab ${isActive ? 'is-active' : ''} ${tab.complete ? 'is-complete' : ''}`}
                                >
                                    <span className="contract-step-badge" aria-hidden="true">
                                        {tab.complete && !isActive ? <FaCheck className="text-[11px]" /> : tab.stepNumber}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-1.5 text-xs font-bold">
                                            <Icon className="shrink-0 text-[11px] opacity-80" aria-hidden="true" />
                                            <span className="truncate">{tab.title}</span>
                                        </div>
                                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{tab.subtitle}</p>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    {/* Sub Tabs (Only for Customer) */}
                    {mainTab === 'customer' && (
                        <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5">
                            <button
                                type="button"
                                onClick={() => changeCustomerSubTab('information')}
                                className={`contract-subtab-pill ${customerSubTab === 'information' ? 'is-active' : ''}`}
                            >
                                <MdOutlineInfo className="text-sm" aria-hidden="true" />
                                <span>Information</span>
                                {progress.customerInfoComplete && (
                                    <FaCheck className="text-[10px] text-emerald-400" aria-hidden="true" />
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => changeCustomerSubTab('contact')}
                                className={`contract-subtab-pill ${customerSubTab === 'contact' ? 'is-active' : ''}`}
                            >
                                <FaPhoneAlt className="text-sm" aria-hidden="true" />
                                <span>Contact</span>
                                {progress.customerContactComplete && (
                                    <FaCheck className="text-[10px] text-emerald-400" aria-hidden="true" />
                                )}
                            </button>

                            <button
                                type="button"
                                onClick={() => changeCustomerSubTab('address')}
                                className={`contract-subtab-pill ${customerSubTab === 'address' ? 'is-active' : ''}`}
                            >
                                <MdLocationOn className="text-sm" aria-hidden="true" />
                                <span>Address</span>
                                {progress.customerAddressComplete && (
                                    <FaCheck className="text-[10px] text-emerald-400" aria-hidden="true" />
                                )}
                            </button>
                        </div>
                    )}
                </div>

                {/* ============ Form Content Area ============ */}
                <div ref={contentScrollRef} className="contract-form-scroll contract-form-stage min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-24">
                    {missingSubmitRequirement && (
                        <p className="mb-4 rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                            Required field: {missingSubmitRequirement.label}
                        </p>
                    )}
                    <div
                        key={`${mainTab}-${customerSubTab}`}
                        className={`subpage-transition subpage-enter-from-${tabDirection}`}
                    >
                        {mainTab === 'customer' && customerSubTab === 'information' && (
                            <CustomerInformation
                                formData={formData}
                                updateFormData={updateFormData}
                                customerIdLoading={isCustomerIdLoading}
                                readOnlyBrand={isCustomerDeviceOnlyEdit}
                                focusField={missingSubmitRequirement?.key}
                            />
                        )}

                        {mainTab === 'customer' && customerSubTab === 'contact' && (
                            <CustomerContact
                                formData={formData}
                                updateFormData={updateFormData}
                                focusField={missingSubmitRequirement?.key}
                            />
                        )}

                        {mainTab === 'customer' && customerSubTab === 'address' && (
                            <CustomerAddress
                                formData={formData}
                                updateFormData={updateFormData}
                                focusField={missingSubmitRequirement?.focusField}
                            />
                        )}

                        {mainTab === 'contract' && (
                            <ContractInfo
                                formData={formData}
                                updateFormData={updateFormData}
                                focusField={missingSubmitRequirement?.key}
                            />
                        )}

                        {mainTab === 'device' && (
                            <DeviceInfo
                                formData={formData}
                                updateFormData={updateFormData}
                                focusField={missingSubmitRequirement?.key}
                            />
                        )}
                    </div>
                </div>

                {/* ============ Footer Action Buttons ============ */}
                <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-white/95 px-5 py-3.5 select-none">
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => goToFlowStep(currentFlowIndex - 1)}
                            disabled={currentFlowIndex <= 0}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <FaArrowLeft className="text-[11px]" aria-hidden="true" />
                            <span>Previous</span>
                        </button>
                        {currentFlowIndex < stepFlow.length - 1 && (
                            <button
                                type="button"
                                onClick={handleNextFlowStep}
                                disabled={isAutoSaving}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-2 text-xs font-bold text-blue-800 transition hover:bg-blue-100 active:scale-95"
                            >
                                <span>{isAutoSaving ? 'Saving…' : `Next: ${stepFlow[currentFlowIndex + 1].label}`}</span>
                                <FaArrowRight className="text-[11px]" aria-hidden="true" />
                            </button>
                        )}
                    </div>

                    <div className="flex items-center gap-2.5">
                        {canSaveAction && (
                            <button
                                type="button"
                                onClick={handleSave}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2 text-xs font-semibold text-slate-800 shadow-2xs transition hover:bg-slate-50 active:scale-95"
                            >
                                <FaSave className="text-xs text-slate-600" aria-hidden="true" />
                                <span>Save</span>
                            </button>
                        )}

                        {(mainTab === 'contract' || (isCustomerDeviceOnlyEdit && mainTab === 'device')) && canPerform('submit') && (
                            <button
                                type="button"
                                onClick={handleSubmit}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-950 via-blue-900 to-indigo-900 px-6 py-2 text-xs font-bold text-white shadow-md shadow-blue-950/20 transition hover:-translate-y-0.5 hover:shadow-lg active:translate-y-0 active:scale-95"
                            >
                                <FaCheck className="text-xs" aria-hidden="true" />
                                <span>Submit</span>
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* ============ Modal: Save Confirmation ============ */}
            <ModalSaveConfirm
                isOpen={isSaveModalOpen}
                onClose={() => setIsSaveModalOpen(false)}
                onConfirm={handleConfirmSave}
                customerName={currentCustomerName}
                initialCreateBy={isEditMode ? initialCreateBy : accountName}
            />

            {/* ============ Modal: Submit Contract (Create By & Executed by) ============ */}
            <ModalSubmitContract
                isOpen={isSubmitModalOpen}
                onClose={() => setIsSubmitModalOpen(false)}
                onSubmit={handleConfirmSubmit}
                customerName={currentCustomerName}
                initialCreateBy={isEditMode ? initialCreateBy : accountName}
            />

            {/* Toast Notification */}
            {toastState && (
                <div
                    role={toastState.tone === 'error' ? 'alert' : 'status'}
                    className={`contract-toast fixed bottom-8 left-1/2 z-50 flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold shadow-2xl backdrop-blur-md pointer-events-none select-none ${
                        toastState.tone === 'error'
                            ? 'border-rose-400/40 bg-rose-950/95 text-rose-100'
                            : 'border-emerald-400/30 bg-slate-900/95 text-white'
                    }`}
                >
                    {toastState.tone === 'error'
                        ? <FaExclamationCircle className="text-xs text-rose-400" aria-hidden="true" />
                        : <FaCheck className="text-xs text-emerald-400" aria-hidden="true" />}
                    <span>{toastState.text}</span>
                </div>
            )}
        </div>
    );
};

export default CreateContract;
