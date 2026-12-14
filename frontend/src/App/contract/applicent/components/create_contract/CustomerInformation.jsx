import React, { useEffect, useRef, useState } from 'react';
import { FaPlus, FaTrash, FaUser, FaPhoneAlt, FaIdCard, FaBuilding } from 'react-icons/fa';
import CustomDatePicker from './CustomDatePicker';
import CustomSelect from './CustomSelect';
import { listBrands, listSubBrands } from '../../../../../services/brands';
import { listProductSettings } from '../../../../../services/productSettings';
import { createEmptyRelativePhone } from '../../../../../utils/relativePhones';

const GENDER_OPTIONS = [
    { value: 'Male',   label: 'Male (ប្រុស)' },
    { value: 'Female', label: 'Female (ស្រី)' },
    { value: 'Other',  label: 'Other (ផ្សេងទៀត)' },
];

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";
const labelClass = "block text-xs font-semibold text-gray-700 mb-1.5";

const formatPhoneNumber = (value) => {
    const digits = String(value || '').replace(/\D/g, '');
    if (digits.length <= 3) return digits;
    if (digits.length === 10) {
        return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`;
    }
    if (digits.length === 11) {
        return `${digits.slice(0, 3)} ${digits.slice(3, 7)} ${digits.slice(7)}`;
    }
    return digits.match(/.{1,3}/g).join(' ');
};

const filterEnglishName = (value) => value.replace(/[^a-zA-Z ]/g, '').toUpperCase();

const isKhmerNameCharacter = (character) => {
    const codePoint = character.codePointAt(0);
    return (codePoint >= 0x1780 && codePoint <= 0x17D3) || codePoint === 0x17DD;
};

const filterKhmerName = (value) => Array.from(value)
    .filter((character) => /\s/.test(character) || isKhmerNameCharacter(character))
    .join('');

const CustomerInformation = ({ formData, updateFormData, customerIdLoading, readOnlyBrand = false }) => {
    const isKhmerNameComposing = useRef(false);
    const [brands, setBrands] = useState([]);
    const [subBrands, setSubBrands] = useState([]);
    const [brandLoadError, setBrandLoadError] = useState('');
    const [idTypes, setIdTypes] = useState([]);
    const [idTypeLoadError, setIdTypeLoadError] = useState('');

    useEffect(() => {
        let isCurrent = true;
        Promise.all([listBrands(), listSubBrands()])
            .then(([brandRows, subBrandRows]) => {
                if (!isCurrent) return;
                setBrands(brandRows);
                setSubBrands(subBrandRows);
                setBrandLoadError('');
            })
            .catch((error) => {
                if (isCurrent) setBrandLoadError(error.message || 'Could not load Brand and Subbrand options');
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    useEffect(() => {
        let isCurrent = true;
        listProductSettings('ID Type')
            .then((rows) => {
                if (isCurrent) setIdTypes(rows);
            })
            .catch((error) => {
                if (isCurrent) setIdTypeLoadError(error.message || 'Could not load ID Type options');
            });
        return () => {
            isCurrent = false;
        };
    }, []);

    const matchedBrand = brands.find((brand) => (
        brand._id === formData.brandId || brand.name === formData.brand
    ));
    const selectedBrandValue = formData.brandId || matchedBrand?._id || (formData.brand ? `legacy:${formData.brand}` : '');
    const availableSubBrands = subBrands.filter((subBrand) => (
        String(subBrand.brandId?._id || subBrand.brandId) === String(matchedBrand?._id || formData.brandId || '')
    ));
    const matchedSubBrand = availableSubBrands.find((subBrand) => (
        subBrand._id === formData.subBrandId || subBrand.name === formData.subBrand
    ));
    const selectedSubBrandValue = formData.subBrandId || matchedSubBrand?._id || (formData.subBrand ? `legacy:${formData.subBrand}` : '');
    const matchedIdType = idTypes.find((idType) => idType._id === formData.idTypeId || idType.name === formData.idType);
    const selectedIdTypeValue = matchedIdType?._id || (formData.idType ? `legacy:${formData.idType}` : '');
    const idTypeOptions = [
        ...(formData.idType && !matchedIdType
            ? [{ value: `legacy:${formData.idType}`, label: `${formData.idType} (Current)` }]
            : []),
        ...idTypes.map((idType) => ({ value: idType._id, label: idType.name })),
    ];

    useEffect(() => {
        const fields = {};
        if (matchedBrand?._id && formData.brandId !== matchedBrand._id) fields.brandId = matchedBrand._id;
        if (matchedBrand?.name && formData.brand !== matchedBrand.name) fields.brand = matchedBrand.name;
        if (matchedSubBrand?._id && formData.subBrandId !== matchedSubBrand._id) fields.subBrandId = matchedSubBrand._id;
        if (matchedSubBrand?.name && formData.subBrand !== matchedSubBrand.name) fields.subBrand = matchedSubBrand.name;
        if (Object.keys(fields).length) updateFormData(fields);
    }, [
        formData.brand,
        formData.brandId,
        formData.subBrand,
        formData.subBrandId,
        matchedBrand?._id,
        matchedBrand?.name,
        matchedSubBrand?._id,
        matchedSubBrand?.name,
        updateFormData,
    ]);

    const handlePhoneChange = (index, value) => {
        const updated = [...formData.phones];
        updated[index] = formatPhoneNumber(value);
        updateFormData({ phones: updated });
    };

    const handleAddPhone = () => {
        updateFormData({ phones: [...formData.phones, ''] });
    };

    const handleRemovePhone = (index) => {
        if (formData.phones.length > 1) {
            const updated = formData.phones.filter((_, i) => i !== index);
            updateFormData({ phones: updated });
        }
    };

    const handleRelativePhoneChange = (index, field, value) => {
        const current = formData.relativePhones || [createEmptyRelativePhone()];
        const updated = [...current];
        updated[index] = {
            ...updated[index],
            [field]: field === 'phone' ? formatPhoneNumber(value) : value,
        };
        updateFormData({ relativePhones: updated });
    };

    const handleAddRelativePhone = () => {
        const current = formData.relativePhones || [createEmptyRelativePhone()];
        updateFormData({ relativePhones: [...current, createEmptyRelativePhone()] });
    };

    const handleRemoveRelativePhone = (index) => {
        const current = formData.relativePhones || [createEmptyRelativePhone()];
        if (current.length > 1) {
            const updated = current.filter((_, i) => i !== index);
            updateFormData({ relativePhones: updated });
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-150">
            {/* Section 1: Brand Information */}
            <div>
                <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                    <FaBuilding className="text-blue-600 text-sm" />
                    <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                        Brand Information
                    </h2>
                </div>

                {brandLoadError && (
                    <p className="mb-3 rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700" role="alert">
                        {brandLoadError}
                    </p>
                )}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {/* Brand */}
                    <div>
                        <label className={labelClass}>
                            Brand <span className="text-red-500">*</span>
                        </label>
                        <CustomSelect
                            value={selectedBrandValue}
                            onChange={(value) => {
                                const selected = brands.find((brand) => brand._id === value);
                                if (selected) {
                                    updateFormData({
                                        brandId: selected._id,
                                        brand: selected.name,
                                        subBrandId: '',
                                        subBrand: '',
                                    });
                                } else {
                                    const legacyBrand = value.startsWith('legacy:')
                                        ? value.slice('legacy:'.length)
                                        : '';
                                    updateFormData({ brandId: '', brand: legacyBrand, subBrandId: '', subBrand: '' });
                                }
                            }}
                            options={[
                                ...(formData.brand && !matchedBrand
                                    ? [{ value: `legacy:${formData.brand}`, label: `${formData.brand} (Current)` }]
                                    : []),
                                ...brands.map((brand) => ({
                                    value: brand._id,
                                    label: brand.name,
                                })),
                            ]}
                            placeholder="Select Brand"
                            disabled={readOnlyBrand || Boolean(brandLoadError)}
                        />
                    </div>

                    {/* Sub Brand */}
                    <div>
                        <label className={labelClass}>
                            Sub Brand <span className="text-red-500">*</span>
                        </label>
                        <CustomSelect
                            value={selectedSubBrandValue}
                            onChange={(value) => {
                                const selected = availableSubBrands.find((subBrand) => subBrand._id === value);
                                if (selected) {
                                    updateFormData({ subBrandId: selected._id, subBrand: selected.name });
                                } else {
                                    const legacySubBrand = value.startsWith('legacy:')
                                        ? value.slice('legacy:'.length)
                                        : '';
                                    updateFormData({ subBrandId: '', subBrand: legacySubBrand });
                                }
                            }}
                            options={[
                                ...(formData.subBrand && !matchedSubBrand
                                    ? [{ value: `legacy:${formData.subBrand}`, label: `${formData.subBrand} (Current)` }]
                                    : []),
                                ...availableSubBrands.map((subBrand) => ({
                                    value: subBrand._id,
                                    label: subBrand.name,
                                })),
                            ]}
                            placeholder="Select Subbrand"
                            disabled={readOnlyBrand || Boolean(brandLoadError) || !selectedBrandValue}
                        />
                    </div>
                </div>
            </div>

            {selectedBrandValue && selectedSubBrandValue && (
                <>
                    <div className="border-t border-gray-200 my-6"></div>
                    {/* Section 2: Personal Information */}
                    <div>
                        <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                            <FaUser className="text-blue-600 text-sm" />
                            <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                                Personal Information
                            </h2>
                        </div>

                        {idTypeLoadError && (
                            <p className="mb-3 rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700" role="alert">
                                {idTypeLoadError}
                            </p>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {/* Customer ID */}
                            <div>
                                <label className={labelClass}>
                                    Customer ID
                                </label>
                                <input
                                    type="text"
                                    value={formData.customerId}
                                    readOnly
                                    placeholder={customerIdLoading ? 'Generating Customer ID...' : 'Generated automatically'}
                                    className={`${inputClass} read-only:bg-gray-100 read-only:text-gray-500`}
                                />
                            </div>

                            {/* Name En */}
                            <div>
                                <label className={labelClass}>
                                    Name En <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.nameEn}
                                    onChange={(event) => updateFormData({ nameEn: filterEnglishName(event.target.value) })}
                                    placeholder="Enter English Name (e.g. HAK YONGHOUV)"
                                    className={inputClass}
                                />
                            </div>

                            {/* Name Kh */}
                            <div>
                                <label className={labelClass}>
                                    Name Kh <span className="text-red-500">*</span>
                                </label>
                                <input
                                    type="text"
                                    value={formData.nameKh}
                                    onCompositionStart={() => {
                                        isKhmerNameComposing.current = true;
                                    }}
                                    onCompositionEnd={(event) => {
                                        isKhmerNameComposing.current = false;
                                        updateFormData({ nameKh: filterKhmerName(event.currentTarget.value) });
                                    }}
                                    onChange={(event) => {
                                        const value = event.target.value;
                                        updateFormData({
                                            nameKh: isKhmerNameComposing.current || event.nativeEvent.isComposing
                                                ? value
                                                : filterKhmerName(value),
                                        });
                                    }}
                                    placeholder="បញ្ចូលឈ្មោះជាភាសាខ្មែរ (ឧ. ហាក់ យ៉ុងហ្អោវ)"
                                    className={inputClass}
                                />
                            </div>

                            {/* Gender */}
                            <div>
                                <label className={labelClass}>
                                    Gender <span className="text-red-500">*</span>
                                </label>
                                <CustomSelect
                                    value={formData.gender}
                                    onChange={(val) => updateFormData({ gender: val })}
                                    options={GENDER_OPTIONS}
                                    placeholder="Select Gender"
                                />
                            </div>

                            {/* Date of Birth */}
                            <div>
                                <label className={labelClass}>
                                    Date of Birth
                                </label>
                                <CustomDatePicker
                                    value={formData.dob}
                                    onChange={(dateStr) => updateFormData({ dob: dateStr })}
                                    placeholder="DD-MM-YYYY"
                                    initialViewDate="01-01-2000"
                                />
                            </div>

                            {/* Id Type */}
                            <div>
                                <label className={labelClass}>
                                    ID Type <span className="text-red-500">*</span>
                                </label>
                                <CustomSelect
                                    value={selectedIdTypeValue}
                                    onChange={(value) => {
                                        const selected = idTypes.find((idType) => idType._id === value);
                                        const legacyIdType = value.startsWith('legacy:')
                                            ? value.slice('legacy:'.length)
                                            : '';
                                        updateFormData({
                                            idTypeId: selected?._id || '',
                                            idType: selected?.name || legacyIdType,
                                            ...(!value ? { idNumber: '' } : {}),
                                        });
                                    }}
                                    options={idTypeOptions}
                                    placeholder="Select ID Type"
                                    clearable
                                    disabled={Boolean(idTypeLoadError) || !idTypeOptions.length}
                                />
                            </div>

                            {/* Id Number */}
                            {formData.idType && (
                                <div>
                                    <label className={labelClass}>
                                        ID Number <span className="text-red-500">*</span>
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.idNumber}
                                        inputMode="text"
                                        onChange={(event) => updateFormData({ idNumber: event.target.value.replace(/[^a-zA-Z0-9 ()-]/g, '') })}
                                        placeholder="Enter ID number (e.g. 1324568 or 12 (345) 678)"
                                        className={inputClass}
                                    />
                                </div>
                            )}
                            <div>
                                <label className={labelClass}>Card Valid From</label>
                                <CustomDatePicker
                                    value={formData.idCardValidFrom}
                                    onChange={(dateStr) => updateFormData({ idCardValidFrom: dateStr })}
                                    placeholder="DD-MM-YYYY"
                                    ariaLabel="Card valid from date"
                                />
                            </div>
                            <div>
                                <label className={labelClass}>Card Expired Date</label>
                                <CustomDatePicker
                                    value={formData.idCardExpiredDate}
                                    onChange={(dateStr) => updateFormData({ idCardExpiredDate: dateStr })}
                                    placeholder="DD-MM-YYYY"
                                    ariaLabel="Card expired date"
                                />
                            </div>
                        </div>

                        {/* Dynamic Phone Numbers */}
                        <div className="mt-5 p-4 bg-gray-50/70 border border-gray-200 rounded-[5px]">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <FaPhoneAlt className="text-blue-600 text-xs" />
                                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                                        Phone Number
                                    </label>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddPhone}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-[5px] border border-blue-200 transition cursor-pointer active:scale-95 shadow-2xs"
                                >
                                    <FaPlus className="text-[10px]" />
                                    <span>Add Phone</span>
                                </button>
                            </div>

                            <div className="space-y-3">
                                {formData.phones.map((phone, index) => (
                                    <div key={index} className="flex items-center gap-2">
                                        <div className="flex-1 relative">
                                            <input
                                                type="text"
                                                value={phone}
                                                onChange={(e) => handlePhoneChange(index, e.target.value)}
                                                placeholder={`Phone Number ${index + 1}`}
                                                className={inputClass}
                                            />
                                            <span className="absolute right-3 top-2.5 text-[11px] font-semibold text-gray-400 pointer-events-none">
                                                #{index + 1}
                                            </span>
                                        </div>

                                        {formData.phones.length > 1 && (
                                            <button
                                                type="button"
                                                onClick={() => handleRemovePhone(index)}
                                                className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-[5px] border border-transparent hover:border-red-200 transition cursor-pointer"
                                                title="Remove this phone number"
                                            >
                                                <FaTrash className="text-xs" />
                                            </button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        {/* Dynamic Relative Phone Numbers */}
                        <div className="mt-4 p-4 bg-gray-50/70 border border-gray-200 rounded-[5px]">
                            <div className="flex items-center justify-between mb-3">
                                <div className="flex items-center gap-2">
                                    <FaPhoneAlt className="text-purple-600 text-xs" />
                                    <label className="text-xs font-bold text-gray-700 uppercase tracking-wider">
                                        Relative Phone
                                    </label>
                                </div>
                                <button
                                    type="button"
                                    onClick={handleAddRelativePhone}
                                    className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-semibold rounded-[5px] border border-purple-200 transition cursor-pointer active:scale-95 shadow-2xs"
                                >
                                    <FaPlus className="text-[10px]" />
                                    <span>Add Relative Phone</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {(formData.relativePhones || [createEmptyRelativePhone()]).map((relative, index) => (
                                    <div key={index} className="rounded-lg border border-gray-200 bg-white p-3">
                                        <div className="mb-3 flex items-center justify-between">
                                            <span className="text-xs font-semibold text-gray-600">Relative #{index + 1}</span>
                                            {(formData.relativePhones || [createEmptyRelativePhone()]).length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveRelativePhone(index)}
                                                    className="rounded-[5px] border border-transparent p-2 text-red-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                                    title="Remove this relative"
                                                >
                                                    <FaTrash className="text-xs" />
                                                </button>
                                            )}
                                        </div>
                                        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                            <label className={labelClass}>
                                                Full Name
                                                <input
                                                    type="text"
                                                    value={relative.name || ''}
                                                    onChange={(event) => handleRelativePhoneChange(index, 'name', event.target.value)}
                                                    placeholder="Relative's full name"
                                                    className={`${inputClass} mt-1.5`}
                                                />
                                            </label>
                                            <label className={labelClass}>
                                                Phone Number
                                                <input
                                                    type="tel"
                                                    inputMode="tel"
                                                    value={relative.phone || ''}
                                                    onChange={(event) => handleRelativePhoneChange(index, 'phone', event.target.value)}
                                                    placeholder="Relative's phone number"
                                                    className={`${inputClass} mt-1.5`}
                                                />
                                            </label>
                                            <label className={labelClass}>
                                                Relationship
                                                <input
                                                    type="text"
                                                    value={relative.relationship || ''}
                                                    onChange={(event) => handleRelativePhoneChange(index, 'relationship', event.target.value)}
                                                    placeholder="e.g. Parent, Spouse"
                                                    className={`${inputClass} mt-1.5`}
                                                />
                                            </label>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
};

export default CustomerInformation;
