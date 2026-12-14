import React, { useEffect, useState } from 'react';
import { FaMapMarkerAlt, FaHome, FaCopy } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import CustomSelect from './CustomSelect';
import { loadCambodiaGeographyIndex } from '../../../../../utils/cambodiaGeography';

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";
const labelClass = "block text-xs font-semibold text-gray-700 mb-1.5";

const ClearableInput = ({ value, onChange, clearLabel, ...inputProps }) => (
    <div className="relative">
        <input
            {...inputProps}
            value={value || ''}
            onChange={(event) => onChange(event.target.value)}
            className={`${inputClass} ${value ? 'pr-9' : ''}`}
        />
        {value && (
            <button
                type="button"
                aria-label={`សម្អាត ${clearLabel}`}
                onClick={() => onChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 transition hover:bg-gray-100 hover:text-gray-700"
            >
                <MdClose className="text-sm" />
            </button>
        )}
    </div>
);

const ADDRESS_LEVELS = [
    { level: 'province', suffix: 'Province', label: 'រាជធានី/ខេត្ត', placeholder: 'ជ្រើសរើស រាជធានី ឬ ខេត្ត' },
    { level: 'district', suffix: 'District', label: 'ក្រុង/ស្រុក/ខណ្ឌ', placeholder: 'ជ្រើសរើស ក្រុង ស្រុក ឬ ខណ្ឌ' },
    { level: 'commune', suffix: 'Commune', label: 'ឃុំ/សង្កាត់', placeholder: 'ជ្រើសរើស ឃុំ ឬ សង្កាត់' },
    { level: 'village', suffix: 'Village', label: 'ភូមិ', placeholder: 'ជ្រើសរើស ភូមិ' },
];

const AddressLocationFields = ({ prefix, formData, updateFormData, requiredLevelCount = 3 }) => {
    const [locationIndex, setLocationIndex] = useState(null);
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        let isMounted = true;
        loadCambodiaGeographyIndex()
            .then((result) => {
                if (isMounted) setLocationIndex(result);
            })
            .catch((error) => {
                if (isMounted) setLoadError(error.message || 'Could not load local address data');
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const { locationById, locationsByParentId, provinceLocations } = locationIndex || {};
    let parent = null;
    const selectedLocations = ADDRESS_LEVELS.map(({ level, suffix }) => {
        const name = formData[`${prefix}${suffix}`] || '';
        const options = parent
            ? locationsByParentId?.get(parent.id) || []
            : provinceLocations || [];
        const match = options.find((location) => (
            location.level === level
            && (location.name === name || location.nameEn === name)
        ));
        parent = match || null;
        return match || null;
    });

    const getOptions = (index) => {
        if (index === 0) return provinceLocations || [];
        const selectedParent = selectedLocations[index - 1];
        if (!selectedParent) return [];
        return locationsByParentId?.get(selectedParent.id) || [];
    };

    const updateAddress = (index, selectedValue) => {
        const selectedLocation = locationById?.get(selectedValue);
        const changes = {};

        ADDRESS_LEVELS.slice(index).forEach(({ suffix }, relativeIndex) => {
            changes[`${prefix}${suffix}`] = relativeIndex === 0
                ? selectedLocation?.name || ''
                : '';
        });

        if (!selectedLocation && selectedValue.startsWith('__saved__:')) {
            changes[`${prefix}${ADDRESS_LEVELS[index].suffix}`] = selectedValue.slice('__saved__:'.length);
        }

        updateFormData(changes);
    };

    const updateManualAddress = (index, value) => {
        const changes = {};
        ADDRESS_LEVELS.slice(index).forEach(({ suffix }, relativeIndex) => {
            changes[`${prefix}${suffix}`] = relativeIndex === 0 ? value : '';
        });
        updateFormData(changes);
    };

    return ADDRESS_LEVELS.map(({ suffix, label, placeholder }, index) => {
        const fieldName = `${prefix}${suffix}`;
        const storedName = formData[fieldName] || '';
        const selectedLocation = selectedLocations[index];
        const options = getOptions(index);
        const selectValue = selectedLocation?.id || (storedName ? `__saved__:${storedName}` : '');
        const dropdownOptions = options.map((location) => ({
            value: location.id,
            label: location.name,
        }));
        if (storedName && !selectedLocation) {
            dropdownOptions.push({ value: `__saved__:${storedName}`, label: storedName });
        }
        const isDisabled = !locationIndex || (index > 0 && !selectedLocations[index - 1]);

        return (
            <div key={fieldName}>
                <label className={labelClass}>
                    {label}
                    {index < requiredLevelCount && <span className="text-red-500"> *</span>}
                </label>
                {loadError ? (
                    <ClearableInput
                        type="text"
                        value={storedName}
                        onChange={(value) => updateManualAddress(index, value)}
                        placeholder={placeholder}
                        clearLabel={label}
                    />
                ) : (
                    <CustomSelect
                        value={selectValue}
                        onChange={(value) => updateAddress(index, value)}
                        options={dropdownOptions}
                        placeholder={locationIndex ? placeholder : 'កំពុងផ្ទុកទីតាំង...'}
                        disabled={isDisabled}
                        clearable
                        showArrow={false}
                    />
                )}
                {index === 0 && loadError && (
                    <p className="mt-1 text-xs text-red-600" role="alert">
                        មិនអាចផ្ទុកទិន្នន័យអាសយដ្ឋានពីឯកសារមូលដ្ឋានបាន៖ {loadError}
                    </p>
                )}
            </div>
        );
    });
};

export const CurrentAddressFields = ({ formData, updateFormData, requireVillage = false, showHeader = true }) => (
    <div>
        {showHeader && (
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                <FaMapMarkerAlt className="text-blue-600 text-sm" />
                <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                    Current Address
                </h2>
            </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <AddressLocationFields
                prefix="current"
                formData={formData}
                updateFormData={updateFormData}
                requiredLevelCount={requireVillage ? 4 : 3}
            />
            <div>
                <label className={labelClass}>ផ្លូវ</label>
                <ClearableInput
                    type="text"
                    value={formData.currentStreet}
                    onChange={(value) => updateFormData({ currentStreet: value })}
                    placeholder="បញ្ចូល លេខផ្លូវ ឬ ឈ្មោះផ្លូវ"
                    clearLabel="ផ្លូវ"
                />
            </div>
            <div>
                <label className={labelClass}>ផ្ទះ</label>
                <ClearableInput
                    type="text"
                    value={formData.currentHouse}
                    onChange={(value) => updateFormData({ currentHouse: value })}
                    placeholder="បញ្ចូល លេខផ្ទះ"
                    clearLabel="ផ្ទះ"
                />
            </div>
        </div>
    </div>
);

const CustomerAddress = ({ formData, updateFormData }) => {
    const handleCopyBirthToPermanent = () => {
        updateFormData({
            permanentProvince: formData.birthProvince,
            permanentDistrict: formData.birthDistrict,
            permanentCommune: formData.birthCommune,
            permanentVillage: formData.birthVillage,
            permanentStreet: formData.birthStreet,
            permanentHouse: formData.birthHouse
        });
    };

    const handleCopyPermanentToCurrent = () => {
        updateFormData({
            currentProvince: formData.permanentProvince,
            currentDistrict: formData.permanentDistrict,
            currentCommune: formData.permanentCommune,
            currentVillage: formData.permanentVillage,
            currentStreet: formData.permanentStreet,
            currentHouse: formData.permanentHouse
        });
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-150">
            <div>
                <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                    <FaHome className="text-amber-600 text-sm" />
                    <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                        Birth Address
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <AddressLocationFields
                        prefix="birth"
                        formData={formData}
                        updateFormData={updateFormData}
                    />
                    <div>
                        <label className={labelClass}>ផ្លូវ</label>
                        <ClearableInput
                            type="text"
                            value={formData.birthStreet}
                            onChange={(value) => updateFormData({ birthStreet: value })}
                            placeholder="បញ្ចូល លេខផ្លូវ"
                            clearLabel="ផ្លូវ"
                        />
                    </div>
                    <div>
                        <label className={labelClass}>ផ្ទះ</label>
                        <ClearableInput
                            type="text"
                            value={formData.birthHouse}
                            onChange={(value) => updateFormData({ birthHouse: value })}
                            placeholder="បញ្ចូល លេខផ្ទះ"
                            clearLabel="ផ្ទះ"
                        />
                    </div>
                </div>
            </div>

            <div className="border-t border-gray-200 my-6"></div>

            <div>
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <FaHome className="text-amber-600 text-sm" />
                        <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                            Permanent Address
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={handleCopyBirthToPermanent}
                        className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-[5px] border border-amber-200 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                        <FaCopy className="text-xs" />
                        <span>Same as Birth Address</span>
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <AddressLocationFields
                        prefix="permanent"
                        formData={formData}
                        updateFormData={updateFormData}
                    />
                    <div>
                        <label className={labelClass}>ផ្លូវ</label>
                        <ClearableInput
                            type="text"
                            value={formData.permanentStreet}
                            onChange={(value) => updateFormData({ permanentStreet: value })}
                            placeholder="បញ្ចូល លេខផ្លូវ ឬ ឈ្មោះផ្លូវ"
                            clearLabel="ផ្លូវ"
                        />
                    </div>
                    <div>
                        <label className={labelClass}>ផ្ទះ</label>
                        <ClearableInput
                            type="text"
                            value={formData.permanentHouse}
                            onChange={(value) => updateFormData({ permanentHouse: value })}
                            placeholder="បញ្ចូល លេខផ្ទះ"
                            clearLabel="ផ្ទះ"
                        />
                    </div>
                </div>
            </div>

            <div className="border-t border-gray-200 my-6"></div>

            <div>
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <FaMapMarkerAlt className="text-blue-600 text-sm" />
                        <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                            Current Address
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={handleCopyPermanentToCurrent}
                        className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-[5px] border border-amber-200 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                        <FaCopy className="text-xs" />
                        <span>Same as Permanent Address</span>
                    </button>
                </div>

                <CurrentAddressFields
                    formData={formData}
                    updateFormData={updateFormData}
                    showHeader={false}
                />
            </div>
        </div>
    );
};

export default CustomerAddress;
