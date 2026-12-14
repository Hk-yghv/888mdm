import React, { useEffect, useState } from 'react';
import { FaMobileAlt, FaTools, FaBarcode } from 'react-icons/fa';
import CustomSelect from './CustomSelect';
import ColorImageSelect from './ColorImageSelect';
import { listProductSettings } from '../../../../../services/productSettings';

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";
const labelClass = "block text-xs font-semibold text-gray-700 mb-1.5";

const filterVersion = (value) => value.replace(/[^0-9.]/g, '');
const filterSerialNumber = (value) => value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
const getReferenceId = (value) => (value && typeof value === 'object' ? value._id : value) || '';

const DeviceInfo = ({ formData, updateFormData }) => {
    const [settings, setSettings] = useState([]);
    const [colorDisplayMode, setColorDisplayMode] = useState('text');
    const [loadingSettings, setLoadingSettings] = useState(true);
    const [settingsError, setSettingsError] = useState('');

    useEffect(() => {
        let current = true;
        listProductSettings()
            .then((rows) => {
                if (current) setSettings(rows);
            })
            .catch((error) => {
                if (current) setSettingsError(error.message || 'Could not load Product/Device options');
            })
            .finally(() => {
                if (current) setLoadingSettings(false);
            });
        return () => { current = false; };
    }, []);

    const models = settings.filter((setting) => setting.settingType === 'Model');
    const selectedModel = models.find((model) => (
        model._id === formData.modelId || model.name === formData.deviceModel
    ));
    const modelValue = selectedModel?._id || (formData.deviceModel ? `legacy:${formData.deviceModel}` : '');
    const modelOptions = [
        ...(formData.deviceModel && !selectedModel
            ? [{ value: `legacy:${formData.deviceModel}`, label: formData.deviceModel }]
            : []),
        ...models.map((model) => ({ value: model._id, label: model.name })),
    ];

    const colors = settings.filter((setting) => setting.settingType === 'Color');
    const availableColors = selectedModel
        ? colors.filter((color) => getReferenceId(color.modelId) === selectedModel._id)
        : [];
    const selectedColor = availableColors.find((color) => (
        color._id === formData.colorId || color.name === formData.color
    ));
    const colorValue = selectedColor?._id || (formData.color ? `legacy:${formData.color}` : '');
    const colorOptions = [
        ...(formData.color && !selectedColor
            ? [{ value: `legacy:${formData.color}`, label: formData.color }]
            : []),
        ...availableColors.map((color) => ({ value: color._id, label: color.name })),
    ];
    const handleColorChange = (value) => {
        const selected = availableColors.find((color) => color._id === value);
        const legacyColor = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
        updateFormData({
            colorId: selected?._id || '',
            color: selected?.name || legacyColor,
            modelNumberId: '',
            modelNumber: '',
            capacityId: '',
            capacity: '',
        });
    };

    const modelNumbers = settings.filter((setting) => setting.settingType === 'Model Number');
    const availableModelNumbers = modelNumbers;
    const selectedModelNumber = availableModelNumbers.find((modelNumber) => (
        modelNumber._id === formData.modelNumberId || modelNumber.name === formData.modelNumber
    ));
    const modelNumberValue = selectedModelNumber?._id || (formData.modelNumber ? `legacy:${formData.modelNumber}` : '');
    const modelNumberOptions = [
        ...(formData.modelNumber && !selectedModelNumber
            ? [{ value: `legacy:${formData.modelNumber}`, label: formData.modelNumber }]
            : []),
        ...availableModelNumbers.map((modelNumber) => ({ value: modelNumber._id, label: modelNumber.name })),
    ];

    const capacities = settings.filter((setting) => setting.settingType === 'Capacity');
    const availableCapacities = selectedModel
        ? capacities.filter((capacity) => (
            getReferenceId(capacity.modelId) === selectedModel._id
        ))
        : [];
    const selectedCapacity = availableCapacities.find((capacity) => (
        capacity._id === formData.capacityId || capacity.name === formData.capacity
    ));
    const capacityValue = selectedCapacity?._id || (formData.capacity ? `legacy:${formData.capacity}` : '');
    const capacityOptions = [
        ...(formData.capacity && !selectedCapacity
            ? [{ value: `legacy:${formData.capacity}`, label: formData.capacity }]
            : []),
        ...availableCapacities.map((capacity) => ({ value: capacity._id, label: capacity.name })),
    ];
    const historyServices = settings.filter((setting) => setting.settingType === 'History Service');
    const historyServiceEntries = Array.isArray(formData.historyService) ? formData.historyService : [];
    const historyServiceOptions = [
        ...historyServiceEntries
            .filter((entry) => !historyServices.some((setting) => setting._id === entry.settingId))
            .map((entry) => ({
                value: entry.settingId,
                label: entry.legacy ? `${entry.name} (saved note)` : `${entry.name} (saved)`,
            })),
        ...historyServices.map((setting) => ({
            value: setting._id,
            label: `${setting.name} — ${setting.status}`,
        })),
    ];
    const selectedHistoryServiceIds = historyServiceEntries.map((entry) => entry.settingId);
    const handleHistoryServiceChange = (selectedIds) => {
        const selectedEntries = selectedIds.flatMap((settingId) => {
            const setting = historyServices.find((item) => item._id === settingId);
            if (setting) {
                return [{
                    settingId: setting._id,
                    name: setting.name,
                    status: setting.status,
                    description: setting.description || '',
                }];
            }
            const savedEntry = historyServiceEntries.find((entry) => entry.settingId === settingId);
            return savedEntry ? [savedEntry] : [];
        });
        updateFormData({ historyService: selectedEntries });
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-150">
            <div className="flex items-center gap-2 mb-4 pb-2 border-b border-gray-100">
                <FaMobileAlt className="text-blue-600 text-sm" />
                <h2 className="text-sm font-bold text-gray-800 uppercase tracking-wider">
                    Device Information
                </h2>
            </div>

            {settingsError && (
                <p className="rounded border border-rose-200 bg-rose-50 p-2 text-xs text-rose-700" role="alert">
                    {settingsError}
                </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                {/* Device Model */}
                <div>
                    <label className={labelClass}>
                        Device Model <span className="text-red-500">*</span>
                    </label>
                    <CustomSelect
                        value={modelValue}
                        onChange={(value) => {
                            const selected = models.find((model) => model._id === value);
                            const legacyModel = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
                            updateFormData({
                                modelId: selected?._id || '',
                                deviceModel: selected?.name || legacyModel,
                                colorId: '',
                                color: '',
                                modelNumberId: '',
                                modelNumber: '',
                                capacityId: '',
                                capacity: '',
                            });
                        }}
                        options={modelOptions}
                        placeholder="Select Model"
                        disabled={loadingSettings || Boolean(settingsError)}
                        clearable
                    />
                </div>

                {/* Color */}
                <div>
                    <label className={labelClass}>
                        Color
                    </label>
                    <div className="flex items-center gap-2">
                        <div className="min-w-0 flex-1">
                            {colorDisplayMode === 'text' ? (
                                <CustomSelect
                                    value={colorValue}
                                    onChange={handleColorChange}
                                    options={colorOptions}
                                    placeholder="Select Color"
                                    disabled={loadingSettings || Boolean(settingsError) || !selectedModel}
                                    clearable
                                />
                            ) : (
                                <ColorImageSelect
                                    colors={availableColors}
                                    selectedColor={selectedColor}
                                    value={colorValue}
                                    placeholder="Select Color image"
                                    onChange={handleColorChange}
                                    disabled={loadingSettings || Boolean(settingsError) || !selectedModel}
                                />
                            )}
                        </div>
                        <div className="inline-flex shrink-0 rounded border border-gray-200 bg-white p-0.5" role="group" aria-label="Color display mode">
                            {['text', 'image'].map((mode) => (
                                <button
                                    key={mode}
                                    type="button"
                                    onClick={() => setColorDisplayMode(mode)}
                                    aria-pressed={colorDisplayMode === mode}
                                    className={`rounded px-2.5 py-1.5 text-[11px] font-semibold capitalize transition ${colorDisplayMode === mode ? 'bg-blue-700 text-white' : 'text-gray-600 hover:bg-gray-100'}`}
                                >
                                    {mode}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Version */}
                <div>
                    <label className={labelClass}>
                        Version
                    </label>
                    <input
                        type="text"
                        value={formData.version}
                        inputMode="decimal"
                        onChange={(e) => updateFormData({ version: filterVersion(e.target.value) })}
                        placeholder="e.g. 17.5.1"
                        className={inputClass}
                    />
                </div>


                {/* Model Number */}
                <div>
                    <label className={labelClass}>
                        Model Number
                    </label>
                    <CustomSelect
                        value={modelNumberValue}
                        onChange={(value) => {
                            const selected = availableModelNumbers.find((modelNumber) => modelNumber._id === value);
                            const legacyModelNumber = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
                            updateFormData({
                                modelNumberId: selected?._id || '',
                                modelNumber: selected?.name || legacyModelNumber,
                                capacityId: '',
                                capacity: '',
                            });
                        }}
                        options={modelNumberOptions}
                        placeholder="Select Model Number"
                        disabled={loadingSettings || Boolean(settingsError)}
                        clearable
                    />
                </div>

                {/* Serial Number */}
                <div>
                    <label className={labelClass}>
                        Serial Number
                    </label>
                    <input
                        type="text"
                        value={formData.serialNumber}
                        autoCapitalize="characters"
                        onChange={(e) => updateFormData({ serialNumber: filterSerialNumber(e.target.value) })}
                        placeholder="e.g. SAS12OIP09"
                        className={inputClass}
                    />
                </div>

                {/* Capacity */}
                <div>
                    <label className={labelClass}>
                        Capacity
                    </label>
                    <CustomSelect
                        value={capacityValue}
                        onChange={(value) => {
                            const selected = availableCapacities.find((capacity) => capacity._id === value);
                            const legacyCapacity = value.startsWith('legacy:') ? value.slice('legacy:'.length) : '';
                            updateFormData({ capacityId: selected?._id || '', capacity: selected?.name || legacyCapacity });
                        }}
                        options={capacityOptions}
                        placeholder="Select Capacity"
                        disabled={loadingSettings || Boolean(settingsError) || !selectedModel}
                        clearable
                    />
                </div>

            </div>

            {/* History Service */}
            <div className="mt-4">
                <div className="flex items-center gap-2 mb-2">
                    <FaTools className="text-gray-500 text-xs" />
                    <label className={labelClass}>
                        History Service
                    </label>
                </div>
                <CustomSelect
                    value={selectedHistoryServiceIds}
                    onChange={handleHistoryServiceChange}
                    options={historyServiceOptions}
                    placeholder="Select History Service"
                    disabled={loadingSettings || Boolean(settingsError) || !historyServiceOptions.length}
                    clearable
                    multiple
                    ariaLabel="Select one or more History Service options"
                />
                {!!historyServiceEntries.length && (
                    <ul className="mt-2 max-h-40 space-y-2 overflow-y-auto rounded border border-gray-200 bg-white p-3">
                        {historyServiceEntries.map((entry) => (
                            <li key={entry.settingId} className="text-xs text-gray-700">
                                <span className="font-semibold">{entry.name}</span>
                                {entry.status && <span className="ml-2 text-blue-700">{entry.status}</span>}
                                {entry.description && <p className="mt-1 text-gray-500">{entry.description}</p>}
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </div>
    );
};

export default DeviceInfo;
