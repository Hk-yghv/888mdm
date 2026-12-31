import React from 'react';
import { FaPlus, FaPhoneAlt, FaTrash } from 'react-icons/fa';
import { createEmptyRelativePhone } from '../../../../../utils/relativePhones';

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3.5 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";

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

export default function CustomerContact({ formData, updateFormData }) {
    const handlePhoneChange = (index, value) => {
        const updated = [...formData.phones];
        updated[index] = formatPhoneNumber(value);
        updateFormData({ phones: updated });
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

    return (
        <div className="space-y-6 animate-in fade-in duration-150">
            <section className="rounded-lg border border-gray-200 bg-gray-50/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <FaPhoneAlt className="text-blue-600 text-xs" />
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">Phone Number</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => updateFormData({ phones: [...formData.phones, ''] })}
                        className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                    >
                        <FaPlus className="text-[10px]" />
                        <span>Add Phone</span>
                    </button>
                </div>
                <div className="space-y-3">
                    {formData.phones.map((phone, index) => (
                        <div key={index} className="flex items-center gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="tel"
                                    inputMode="tel"
                                    value={phone}
                                    onChange={(event) => handlePhoneChange(index, event.target.value)}
                                    placeholder={`Phone Number ${index + 1}`}
                                    className={inputClass}
                                />
                                <span className="pointer-events-none absolute right-3 top-2.5 text-[11px] font-semibold text-gray-400">
                                    #{index + 1}
                                </span>
                            </div>
                            {formData.phones.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => updateFormData({
                                        phones: formData.phones.filter((_, phoneIndex) => phoneIndex !== index),
                                    })}
                                    className="rounded-[5px] border border-transparent p-2 text-red-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                    title="Remove this phone number"
                                ><FaTrash className="text-xs" /></button>
                            )}
                        </div>
                    ))}
                </div>
            </section>

            <section className="rounded-lg border border-gray-200 bg-gray-50/70 p-4">
                <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <FaPhoneAlt className="text-purple-600 text-xs" />
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">Relative Phone</h2>
                    </div>
                    <button
                        type="button"
                        onClick={() => updateFormData({
                            relativePhones: [...(formData.relativePhones || [createEmptyRelativePhone()]), createEmptyRelativePhone()],
                        })}
                        className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100"
                    >
                        <FaPlus className="text-[10px]" />
                        <span>Add Relative Phone</span>
                    </button>
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                    {(formData.relativePhones || [createEmptyRelativePhone()]).map((relative, index) => (
                        <div key={index} className="rounded-lg border border-gray-200 bg-white p-3">
                            <div className="mb-3 flex items-center justify-between">
                                <span className="text-xs font-semibold text-gray-600">Relative #{index + 1}</span>
                                {(formData.relativePhones || [createEmptyRelativePhone()]).length > 1 && (
                                    <button
                                        type="button"
                                        onClick={() => updateFormData({
                                            relativePhones: formData.relativePhones.filter((_, relativeIndex) => relativeIndex !== index),
                                        })}
                                        className="rounded-[5px] border border-transparent p-2 text-red-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                                        title="Remove this relative"
                                    ><FaTrash className="text-xs" /></button>
                                )}
                            </div>
                            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                                <label className="block text-xs font-semibold text-gray-700">
                                    Full Name
                                    <input
                                        type="text"
                                        value={relative.name || ''}
                                        onChange={(event) => handleRelativePhoneChange(index, 'name', event.target.value)}
                                        placeholder="Relative's full name"
                                        className={`${inputClass} mt-1.5`}
                                    />
                                </label>
                                <label className="block text-xs font-semibold text-gray-700">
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
                                <label className="block text-xs font-semibold text-gray-700">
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
            </section>
        </div>
    );
}
