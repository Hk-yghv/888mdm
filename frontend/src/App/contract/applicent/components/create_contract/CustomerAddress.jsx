import React, { useEffect, useState } from 'react';
import { FaCheck, FaEdit, FaMapMarkerAlt, FaHome, FaCopy, FaTimes } from 'react-icons/fa';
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
const ADDRESS_SUMMARY_FIELDS = [
    ...ADDRESS_LEVELS.map(({ suffix, label }) => ({ suffix, label })),
    { suffix: 'Street', label: 'ផ្លូវ' },
    { suffix: 'House', label: 'ផ្ទះ' },
];
const addressTableCellClass = 'border-b border-gray-100 px-3 py-2.5 text-sm text-gray-700';
const addressActionButtonClass = 'rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 transition hover:bg-blue-100';

const AddressLocationFields = ({
    prefix,
    formData,
    updateFormData,
    requiredLevelCount = 3,
    asTableCells = false,
    focusField,
}) => {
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

        const control = loadError ? (
            <ClearableInput
                type="text"
                data-required-field={fieldName === focusField ? focusField : undefined}
                value={storedName}
                onChange={(value) => updateManualAddress(index, value)}
                placeholder={placeholder}
                clearLabel={label}
            />
        ) : (
            <CustomSelect
                dataRequiredField={fieldName === focusField ? focusField : undefined}
                value={selectValue}
                onChange={(value) => updateAddress(index, value)}
                options={dropdownOptions}
                placeholder={locationIndex ? placeholder : 'កំពុងផ្ទុកទីតាំង...'}
                disabled={isDisabled}
                clearable
                showArrow={false}
            />
        );
        const loadErrorMessage = index === 0 && loadError && (
            <p className="mt-1 text-xs text-red-600" role="alert">
                មិនអាចផ្ទុកទិន្នន័យអាសយដ្ឋានពីឯកសារមូលដ្ឋានបាន៖ {loadError}
            </p>
        );

        if (asTableCells) {
            return (
                <td key={fieldName} className={`${addressTableCellClass} min-w-[190px]`}>
                    {control}
                    {loadErrorMessage}
                </td>
            );
        }

        return (
            <div key={fieldName}>
                <label className={labelClass}>
                    {label}
                    {index < requiredLevelCount && <span className="text-red-500"> *</span>}
                </label>
                {control}
                {loadErrorMessage}
            </div>
        );
    });
};

const AddressTable = ({ formData, updateFormData, focusField }) => {
    const addressRows = [
        { prefix: 'birth', title: 'Birth Address', icon: FaHome, iconClassName: 'text-amber-600' },
        { prefix: 'permanent', title: 'Permanent Address', icon: FaHome, iconClassName: 'text-amber-600', copyFrom: 'birth' },
        { prefix: 'current', title: 'Current Address', icon: FaMapMarkerAlt, iconClassName: 'text-blue-600', copyFrom: 'permanent' },
    ];
    const addressFields = ADDRESS_SUMMARY_FIELDS.map(({ suffix }) => suffix);
    const [editingPrefix, setEditingPrefix] = useState(null);
    const [draft, setDraft] = useState(null);
    const updateDraft = (changes) => setDraft((current) => ({ ...current, ...changes }));

    const startEditing = (prefix) => {
        setDraft(Object.fromEntries(addressFields.map((suffix) => [
            `${prefix}${suffix}`,
            formData[`${prefix}${suffix}`] || '',
        ])));
        setEditingPrefix(prefix);
    };

    const cancelEditing = () => {
        setDraft(null);
        setEditingPrefix(null);
    };

    const copyAddress = (prefix, copyFrom) => {
        updateFormData(Object.fromEntries(addressFields.map((suffix) => [
            `${prefix}${suffix}`,
            formData[`${copyFrom}${suffix}`] || '',
        ])));
    };

    useEffect(() => {
        if (focusField?.startsWith('permanent') && editingPrefix !== 'permanent') {
            startEditing('permanent');
        }
    }, [focusField]);

    useEffect(() => {
        if (editingPrefix !== 'permanent' || !focusField?.startsWith('permanent')) return;
        const target = document.querySelector(`[data-required-field="${focusField}"]`);
        target?.focus({ preventScroll: true });
    }, [editingPrefix, focusField]);

    return (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
            <table className="w-full min-w-[1280px] text-left">
                <thead className="bg-gray-50 text-xs font-semibold text-gray-500">
                    <tr>
                        <th className="w-40 px-3 py-2.5">Address Type</th>
                        {ADDRESS_SUMMARY_FIELDS.map(({ suffix, label }, index) => (
                            <th key={suffix} className="px-3 py-2.5">
                                {label}
                                {index < 3 && <span className="text-red-500"> *</span>}
                            </th>
                        ))}
                        <th className="w-28 px-3 py-2.5 text-center">Action</th>
                    </tr>
                </thead>
                <tbody>
                    {addressRows.map(({ prefix, title, icon: Icon, iconClassName, copyFrom }) => {
                        const isEditing = editingPrefix === prefix;

                        return (
                            <tr key={prefix}>
                                <td className={`${addressTableCellClass} font-semibold whitespace-nowrap`}>
                                    <span className="flex items-center gap-2">
                                        <Icon className={`${iconClassName} shrink-0`} aria-hidden="true" />
                                        {title}
                                    </span>
                                </td>
                                {isEditing ? (
                                    <>
                                        <AddressLocationFields
                                            prefix={prefix}
                                            formData={draft}
                                            updateFormData={updateDraft}
                                            asTableCells
                                            focusField={focusField}
                                        />
                                        <td className={`${addressTableCellClass} min-w-[150px]`}>
                                            <ClearableInput
                                                type="text"
                                                value={draft[`${prefix}Street`]}
                                                onChange={(value) => updateDraft({ [`${prefix}Street`]: value })}
                                                placeholder="បញ្ចូល លេខផ្លូវ ឬ ឈ្មោះផ្លូវ"
                                                clearLabel="ផ្លូវ"
                                            />
                                        </td>
                                        <td className={`${addressTableCellClass} min-w-[130px]`}>
                                            <ClearableInput
                                                type="text"
                                                value={draft[`${prefix}House`]}
                                                onChange={(value) => updateDraft({ [`${prefix}House`]: value })}
                                                placeholder="បញ្ចូល លេខផ្ទះ"
                                                clearLabel="ផ្ទះ"
                                            />
                                        </td>
                                    </>
                                ) : (
                                    ADDRESS_SUMMARY_FIELDS.map(({ suffix }) => (
                                        <td key={suffix} className={`${addressTableCellClass} whitespace-nowrap`}>
                                            {formData[`${prefix}${suffix}`] || <span className="text-gray-400">—</span>}
                                        </td>
                                    ))
                                )}
                                <td className={`${addressTableCellClass} text-center`}>
                                    <div className="flex items-center justify-center gap-1.5">
                                        {isEditing ? (
                                            <>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        updateFormData(draft);
                                                        cancelEditing();
                                                    }}
                                                    className={addressActionButtonClass}
                                                    aria-label={`Save ${title}`}
                                                    title="Save"
                                                >
                                                    <FaCheck aria-hidden="true" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={cancelEditing}
                                                    className="rounded border border-gray-200 bg-white p-2 text-gray-600 transition hover:bg-gray-100"
                                                    aria-label={`Cancel editing ${title}`}
                                                    title="Cancel"
                                                >
                                                    <FaTimes aria-hidden="true" />
                                                </button>
                                            </>
                                        ) : (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={editingPrefix !== null}
                                                    data-required-field={prefix === 'permanent'
                                                        && focusField?.startsWith('permanent')
                                                        ? focusField
                                                        : undefined}
                                                    onClick={() => startEditing(prefix)}
                                                    className={`${addressActionButtonClass} disabled:cursor-not-allowed disabled:opacity-40`}
                                                    aria-label={`Edit ${title}`}
                                                    title="Edit"
                                                >
                                                    <FaEdit aria-hidden="true" />
                                                </button>
                                                {copyFrom && (
                                                    <button
                                                        type="button"
                                                        disabled={editingPrefix !== null}
                                                        onClick={() => copyAddress(prefix, copyFrom)}
                                                        className="rounded border border-amber-200 bg-amber-50 p-2 text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                        aria-label={`Copy ${copyFrom} address to ${title}`}
                                                        title={copyFrom === 'birth' ? 'Same as Birth Address' : 'Same as Permanent Address'}
                                                    >
                                                        <FaCopy aria-hidden="true" />
                                                    </button>
                                                )}
                                            </>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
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

const CustomerAddress = ({ formData, updateFormData, focusField }) => {
    return (
        <div className="animate-in fade-in duration-150">
            <AddressTable formData={formData} updateFormData={updateFormData} focusField={focusField} />
        </div>
    );
};

export default CustomerAddress;
