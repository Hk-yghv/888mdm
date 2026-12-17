import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { FaArrowLeft, FaCheck, FaSave, FaTimes } from 'react-icons/fa';
import { MdOutlineInfo, MdLocationOn } from 'react-icons/md';

import CustomerInformation from '../components/create_contract/CustomerInformation';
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
    getHistoryServiceEntriesForSave,
    hasIncompleteHistoryServiceEntries,
    hasValidCardDateRange,
    normalizeHistoryServiceEntries,
} from './applicantFormUtils';

const CreateContract = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const canPerform = usePageActionPermissions('/contract/applicant/applicant_create');
    const isEditMode = Boolean(location.state?.editMode && location.state?.contractId);
    const isCustomerDeviceOnlyEdit = isEditMode && Boolean(location.state?.customerDeviceOnly);
    const contractId = location.state?.contractId;
    const returnPath = location.state?.returnPath || '/contract/applicant/applicant_list';
    const selectedCustomer = !isEditMode && typeof location.state?.customer === 'object' && location.state.customer !== null
        ? location.state.customer
        : {};
    const customerName = !isEditMode && typeof location.state?.customer === 'string' ? location.state.customer : '';
    const initialData = isEditMode ? location.state.contractData || {} : selectedCustomer;
    const initialCreateBy = isEditMode ? location.state.createBy || '' : '';
    const initialRelativePhones = normalizeRelativePhones(initialData.relativePhones);
    const activeBrandId = getCurrentBrandId();
    const activeSubBrandId = getCurrentSubBrandId();

    // Main Tab: 'customer' | 'contract' | 'device'
    const [mainTab, setMainTab] = useState('customer');
    const [tabDirection, setTabDirection] = useState('right');

    // Customer Sub Tab: 'information' | 'address'
    const [customerSubTab, setCustomerSubTab] = useState('information');

    // Current logged-in account name (auto-fill createBy)
    const [accountName, setAccountName] = useState('');
    useEffect(() => {
        getCurrentSession().then((s) => {
            if (s?.account?.name) setAccountName(s.account.name);
        }).catch(() => {});
    }, []);

    // Modal state for Save confirmation and Submit Contract
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [isSubmitModalOpen, setIsSubmitModalOpen] = useState(false);

    // Toast message state
    const [toastMessage, setToastMessage] = useState(null);
    const [isCustomerIdLoading, setIsCustomerIdLoading] = useState(!initialData.customerId);
    const [generatedCustomerId, setGeneratedCustomerId] = useState(!initialData.customerId);

    // Form Data State
    const [formData, setFormData] = useState({
        // Customer Information
        customerId: initialData.customerId || '',
        nameEn: initialData.nameEn || customerName,
        nameKh: initialData.nameKh || '',
        gender: initialData.gender || 'Male',
        dob: initialData.dob || '',
        phones: Array.isArray(initialData.phones) && initialData.phones.length
            ? initialData.phones
            : initialData.phones ? [initialData.phones] : [''],
        idType: isEditMode ? initialData.idType || '' : '',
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
        deviceModel: initialData.deviceModel || '',
        modelId: initialData.modelId || '',
        color: initialData.color || '',
        colorId: initialData.colorId || '',
        version: initialData.version || '',
        capacity: initialData.capacity || '',
        modelNumber: initialData.modelNumber || '',
        modelNumberId: initialData.modelNumberId || '',
        capacityId: initialData.capacityId || '',
        serialNumber: initialData.serialNumber || '',
        imei: initialData.imei || '',
        historyService: normalizeHistoryServiceEntries(initialData.historyService),
    });

    const updateFormData = (fields) => {
        setFormData(prev => ({ ...prev, ...fields }));
    };

    const changeMainTab = (nextTab) => {
        const order = ['customer', 'contract', 'device'];
        setTabDirection(order.indexOf(nextTab) >= order.indexOf(mainTab) ? 'right' : 'left');
        setMainTab(nextTab);
    };

    const changeCustomerSubTab = (nextTab) => {
        setTabDirection(nextTab === 'address' ? 'right' : 'left');
        setCustomerSubTab(nextTab);
    };

    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 2500);
    };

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
                    setToastMessage(`មិនអាចបង្កើត Customer ID៖ ${error.message}`);
                    setTimeout(() => setToastMessage(null), 3000);
                }
            })
            .finally(() => {
                if (isCurrentRequest) setIsCustomerIdLoading(false);
            });

        return () => {
            isCurrentRequest = false;
        };
    }, [initialData.customerId]);

    const refreshGeneratedCustomerId = async () => {
        const lastNumber = await getLastCustomerIdNumber();
        const customerId = `ID-${String(lastNumber + 1).padStart(7, '0')}`;
        setFormData((previous) => ({ ...previous, customerId }));
    };

    // Open Save Confirmation Modal
    const handleSave = () => {
        setIsSaveModalOpen(true);
    };

    // Action when user confirms Save inside modal
    const handleConfirmSave = async (createBy) => {
        if (hasIncompleteHistoryServiceEntries(formData.historyService)) {
            showToast('Please select a Status for each History Service Name.');
            return false;
        }
        if (!hasValidCardDateRange(formData.idCardValidFrom, formData.idCardExpiredDate)) {
            showToast('Card start date must be on or before the expired date.');
            return false;
        }
        const contractData = {
            ...formData,
            historyService: getHistoryServiceEntriesForSave(formData.historyService),
        };
        try {
            if (isEditMode) {
                await updateContract(contractId, { data: contractData, createBy });
            } else {
                await createContract({ action: 'save', data: contractData, createBy, generatedCustomerId });
            }
            setIsSaveModalOpen(false);
            showToast(`រក្សាទុកបានជោគជ័យដោយ ${createBy}! (Saved successfully!)`);
            setTimeout(() => navigate(returnPath), 700);
            return true;
        } catch (error) {
            if (error.status === 409 && generatedCustomerId) {
                try {
                    await refreshGeneratedCustomerId();
                    showToast('Customer ID មានអ្នកប្រើរួចហើយ។ បានបង្កើត ID ថ្មី សូមចុច Save ម្តងទៀត។');
                } catch (refreshError) {
                    showToast(`មិនអាចបង្កើត Customer ID ថ្មី៖ ${refreshError.message}`);
                }
                return false;
            }
            showToast(`រក្សាទុកមិនបាន៖ ${error.message}`);
            return false;
        }
    };

    // Open Submit Contract Modal
    const handleSubmit = () => {
        setIsSubmitModalOpen(true);
    };

    // Action when user confirms Submit inside modal
    const handleConfirmSubmit = async ({ createBy, executedBy, registrationsBy, date, time }) => {
        if (hasIncompleteHistoryServiceEntries(formData.historyService)) {
            showToast('Please select a Status for each History Service Name.');
            return false;
        }
        if (!hasValidCardDateRange(formData.idCardValidFrom, formData.idCardExpiredDate)) {
            showToast('Card start date must be on or before the expired date.');
            return false;
        }
        const contractData = {
            ...formData,
            historyService: getHistoryServiceEntriesForSave(formData.historyService),
        };
        try {
            let result;
            if (isEditMode) {
                result = await applyContractAction(contractId, {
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
            showToast(alertWarnings.length
                ? `Contract submitted, but the Telegram alert has an issue: ${alertWarnings.join('; ')}`
                : 'កុងត្រាត្រូវបានបញ្ជូនដោយជោគជ័យ! (Contract submitted successfully!)');
            setTimeout(() => navigate('/contract/approve/approval_list'), 900);
            return true;
        } catch (error) {
            if (error.status === 409 && generatedCustomerId) {
                try {
                    await refreshGeneratedCustomerId();
                    showToast('Customer ID មានអ្នកប្រើរួចហើយ។ បានបង្កើត ID ថ្មី សូមចុច Submit ម្តងទៀត។');
                } catch (refreshError) {
                    showToast(`មិនអាចបង្កើត Customer ID ថ្មី៖ ${refreshError.message}`);
                }
                return false;
            }
            showToast(`បញ្ជូនមិនបាន៖ ${error.message}`);
            return false;
        }
    };

    const handleCancel = () => {
        navigate(returnPath);
    };

    const currentCustomerName = formData.nameEn || formData.nameKh || customerName;
    const headerCustomerName = initialData.nameEn || initialData.nameKh || customerName;

    return (
        <div className="flex-1 min-w-0 h-[calc(100vh-52px)] overflow-hidden flex flex-col">
            <div className="flex flex-col flex-1 min-h-0 rounded-[5px] shadow-sm p-6 overflow-hidden">

                {/* ============ Top Header ============ */}
                <div className="flex items-center justify-between pb-4 border-b border-gray-200 select-none shrink-0">
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={handleCancel}
                            className="p-2 rounded-[5px] border border-gray-200 text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition cursor-pointer"
                            title="Back to Applicant List"
                        >
                            <FaArrowLeft className="text-sm" />
                        </button>
                        <div>
                            <h1 className="font-bold text-2xl text-gray-800 leading-tight">
                                {isEditMode ? 'Edit Contract' : 'Create Contract'}
                            </h1>
                        </div>
                    </div>

                    {headerCustomerName && (
                        <div className="px-3 py-1 rounded-[5px] bg-blue-50 border border-blue-200 text-blue-800 text-xs font-medium">
                            Customer: <span className="font-bold">{headerCustomerName}</span>
                        </div>
                    )}
                </div>

                {/* ============ Main Navigation Tabs ============ */}
                <div className="flex items-center gap-2 pt-4 border-b border-gray-200 select-none shrink-0">
                    {/* Tab 1: Customer */}
                    <button
                        type="button"
                        onClick={() => changeMainTab('customer')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-t-[5px] text-xs font-bold transition cursor-pointer border-b-2 ${mainTab === 'customer'
                            ? 'border-blue-700 text-blue-900 bg-blue-50/70'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                            }`}
                    >
                        <span className='text-[11pt]'>Customer</span>
                    </button>

                    {/* Tab 2: Contract Info */}
                    {!isCustomerDeviceOnlyEdit && <button
                        type="button"
                        onClick={() => changeMainTab('contract')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-t-[5px] text-xs font-bold transition cursor-pointer border-b-2 ${mainTab === 'contract'
                            ? 'border-blue-700 text-blue-900 bg-blue-50/70'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                            }`}
                    >
                        <span className='text-[11pt]'>Contract Info</span>
                    </button>}

                    {/* Tab 3: Device Info */}
                    <button
                        type="button"
                        onClick={() => changeMainTab('device')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-t-[5px] text-xs font-bold transition cursor-pointer border-b-2 ${mainTab === 'device'
                            ? 'border-blue-700 text-blue-900 bg-blue-50/70'
                            : 'border-transparent text-gray-500 hover:text-gray-800 hover:bg-gray-50'
                            }`}
                    >
                        <span className='text-[11pt]'>Device Info</span>
                    </button>
                </div>

                {/* ============ Sub Tabs (Only for Customer) ============ */}
                {mainTab === 'customer' && (
                    <div className="flex items-center gap-3 pt-3 pb-1 select-none shrink-0">
                        <button
                            type="button"
                            onClick={() => changeCustomerSubTab('information')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-semibold transition cursor-pointer ${customerSubTab === 'information'
                                ? 'bg-blue-950 text-white shadow-xs'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                        >
                            <MdOutlineInfo className="text-sm" />
                            <span>Information</span>
                        </button>

                        <button
                            type="button"
                            onClick={() => changeCustomerSubTab('address')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-[5px] text-xs font-semibold transition cursor-pointer ${customerSubTab === 'address'
                                ? 'bg-blue-950 text-white shadow-xs'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                        >
                            <MdLocationOn className="text-sm" />
                            <span>Address</span>
                        </button>
                    </div>
                )}

                {/* ============ Form Content Area ============ */}
                <div className="flex-1 min-h-0 overflow-y-auto py-4 pb-28 pr-1">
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
                            />
                        )}

                        {mainTab === 'customer' && customerSubTab === 'address' && (
                            <CustomerAddress formData={formData} updateFormData={updateFormData} />
                        )}

                        {mainTab === 'contract' && (
                            <ContractInfo formData={formData} updateFormData={updateFormData} />
                        )}

                        {mainTab === 'device' && (
                            <DeviceInfo formData={formData} updateFormData={updateFormData} />
                        )}
                    </div>
                </div>

                {/* ============ Footer Action Buttons ============ */}
                <div className="pt-4 border-t border-gray-200 flex items-center justify-between select-none shrink-0 bg-white">
                    <div></div>

                    <div className="flex items-center gap-3">

                        {/* Save Button (Available on all pages) */}
                        {canPerform(isEditMode ? 'edit' : 'create') && (
                            <button
                                type="button"
                                onClick={handleSave}
                                className="flex items-center gap-1.5 px-5 py-2 rounded-[5px] bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-medium border border-gray-300 transition cursor-pointer active:scale-95"
                            >
                                <FaSave className="text-xs text-gray-600" />
                                <span>Save</span>
                            </button>
                        )}

                        {/* Submit Button (ONLY visible in Device Info) */}
                        {mainTab === 'device' && canPerform('submit') && (
                            <button
                                type="button"
                                onClick={handleSubmit}
                                className="flex items-center gap-1.5 px-6 py-2 rounded-[5px] bg-blue-950 hover:bg-blue-800 text-white text-xs font-semibold shadow-sm transition duration-200 cursor-pointer active:scale-95"
                            >
                                <FaCheck className="text-xs" />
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
            {toastMessage && (
                <div className="fixed bottom-8 left-1/2 -translate-x-1/2 bg-gray-900/95 backdrop-blur-sm text-white text-xs font-medium px-4 py-2.5 rounded-full shadow-2xl flex items-center gap-2 z-50 animate-in fade-in slide-in-from-bottom-2 duration-150 pointer-events-none select-none">
                    <FaCheck className="text-emerald-400 text-xs" />
                    <span>{toastMessage}</span>
                </div>
            )}
        </div>
    );
};

export default CreateContract;
