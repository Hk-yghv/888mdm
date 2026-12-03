import React, { useEffect, useState } from 'react';
import { FaMapMarkerAlt, FaHome, FaCopy } from 'react-icons/fa';
import { MdClose } from 'react-icons/md';
import { getLocations } from '../../../../../services/locations';
import CustomSelect from './CustomSelect';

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

const getDefaultCountry = (locations) => {
    const countries = locations.filter((location) => location.level === 'country');
    const cambodia = countries.find((location) => {
        const name = location.name?.trim().toLowerCase();
        return name === 'cambodia' || name === 'កម្ពុជា';
    });
    return cambodia || (countries.length === 1 ? countries[0] : null);
};

const AddressLocationFields = ({ prefix, formData, updateFormData }) => {
    const [locations, setLocations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');

    useEffect(() => {
        let isMounted = true;

        getLocations()
            .then((result) => {
                if (!isMounted) return;
                if (!result.length) {
                    setLoadError('មិនមានទិន្នន័យទីតាំងនៅក្នុង MongoDB collection "locations" ទេ។');
                    return;
                }
                setLocations(result);
            })
            .catch((error) => {
                if (isMounted) {
                    setLoadError(`មិនអាចទាញទិន្នន័យអាសយដ្ឋានពី MongoDB បានទេ៖ ${error.message}`);
                }
            })
            .finally(() => {
                if (isMounted) setLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, []);

    const country = getDefaultCountry(locations);
    let parent = country;
    const selectedLocations = ADDRESS_LEVELS.map(({ level, suffix }) => {
        const name = formData[`${prefix}${suffix}`] || '';
        const match = locations.find((location) => (
            location.level === level
            && location.name === name
            && (!parent || location.parentId === parent.id)
        ));
        parent = match || null;
        return match || null;
    });

    const provinceLocations = locations.filter((location) => (
        location.level === 'province'
        && (!country || location.parentId === country.id)
    ));

    const getOptions = (index) => {
        if (index === 0) return provinceLocations;
        const selectedParent = selectedLocations[index - 1];
        if (!selectedParent) return [];
        return locations.filter((location) => (
            location.level === ADDRESS_LEVELS[index].level
            && location.parentId === selectedParent.id
        ));
    };

    const updateAddress = (index, selectedValue) => {
        const selectedLocation = locations.find((location) => location.id === selectedValue);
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
        const isDisabled = loading || (index > 0 && !selectedLocations[index - 1]);

        return (
            <div key={fieldName}>
                <label className={labelClass}>
                    {label}
                    {index < 3 && <span className="text-red-500"> *</span>}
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
                        placeholder={loading ? 'កំពុងផ្ទុកទីតាំង...' : placeholder}
                        disabled={isDisabled}
                        clearable
                        showArrow={false}
                    />
                )}
                {index === 0 && loadError && (
                    <p className="mt-1 text-xs text-red-600" role="alert">{loadError}</p>
                )}
            </div>
        );
    });
};

const CustomerAddress = ({ formData, updateFormData }) => {
    const handleCopyCurrentToBirth = () => {
        updateFormData({
            birthProvince: formData.currentProvince,
            birthDistrict: formData.currentDistrict,
            birthCommune: formData.currentCommune,
            birthVillage: formData.currentVillage,
            birthStreet: formData.currentStreet,
            birthHouse: formData.currentHouse
        });
    };

    return (
        <div className="space-y-8 animate-in fade-in duration-150">
            <div>
                <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                    <FaMapMarkerAlt className="text-blue-600 text-sm" />
                    <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                        Current Address
                    </h2>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <AddressLocationFields
                        prefix="current"
                        formData={formData}
                        updateFormData={updateFormData}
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

            <div className="border-t border-gray-200 my-6"></div>

            <div>
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <FaHome className="text-amber-600 text-sm" />
                        <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                            Birth Address
                        </h2>
                    </div>

                    <button
                        type="button"
                        onClick={handleCopyCurrentToBirth}
                        className="flex items-center gap-1.5 px-3 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold rounded-[5px] border border-amber-200 transition cursor-pointer active:scale-95 shadow-2xs"
                    >
                        <FaCopy className="text-xs" />
                        <span>Same as Current Address</span>
                    </button>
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
        </div>
    );
};

export default CustomerAddress;
