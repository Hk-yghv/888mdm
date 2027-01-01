import React, { useEffect, useState } from 'react';
import { FaCheck, FaEdit, FaPhoneAlt, FaPlus, FaTimes, FaTrash } from 'react-icons/fa';
import { createEmptyRelativePhone } from '../../../../../utils/relativePhones';

const inputClass = "w-full bg-gray-50 border border-gray-200 rounded-[5px] px-3 py-2 text-sm text-gray-800 transition focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-100 outline-none font-khmer placeholder:text-gray-400";
const actionButtonClass = 'rounded border border-blue-200 bg-blue-50 p-2 text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40';
const tableCellClass = 'border-b border-gray-100 px-3 py-2.5 text-sm text-gray-700';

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

export default function CustomerContact({ formData, updateFormData, focusField }) {
    const phones = formData.phones;
    const relativePhones = formData.relativePhones || [createEmptyRelativePhone()];
    const [editingPhoneIndex, setEditingPhoneIndex] = useState(null);
    const [phoneDraft, setPhoneDraft] = useState('');
    const [isNewPhone, setIsNewPhone] = useState(false);
    const [editingRelativeIndex, setEditingRelativeIndex] = useState(null);
    const [relativeDraft, setRelativeDraft] = useState(createEmptyRelativePhone());
    const [isNewRelative, setIsNewRelative] = useState(false);

    const startPhoneEdit = (index, isNew = false) => {
        setPhoneDraft(phones[index] || '');
        setEditingPhoneIndex(index);
        setIsNewPhone(isNew);
    };

    const savePhoneEdit = () => {
        const updated = [...phones];
        updated[editingPhoneIndex] = phoneDraft;
        updateFormData({ phones: updated });
        setEditingPhoneIndex(null);
        setIsNewPhone(false);
    };

    const cancelPhoneEdit = () => {
        if (isNewPhone) {
            updateFormData({ phones: phones.filter((_, index) => index !== editingPhoneIndex) });
        }
        setEditingPhoneIndex(null);
        setIsNewPhone(false);
    };

    const startRelativeEdit = (index, isNew = false) => {
        setRelativeDraft({ ...relativePhones[index] });
        setEditingRelativeIndex(index);
        setIsNewRelative(isNew);
    };

    const saveRelativeEdit = () => {
        const updated = [...relativePhones];
        updated[editingRelativeIndex] = relativeDraft;
        updateFormData({ relativePhones: updated });
        setEditingRelativeIndex(null);
        setIsNewRelative(false);
    };

    const cancelRelativeEdit = () => {
        if (isNewRelative) {
            updateFormData({
                relativePhones: relativePhones.filter((_, index) => index !== editingRelativeIndex),
            });
        }
        setEditingRelativeIndex(null);
        setIsNewRelative(false);
    };

    useEffect(() => {
        if (focusField === 'phones' && editingPhoneIndex === null && phones.length) {
            startPhoneEdit(0);
        }
        if (focusField === 'relativePhones' && editingRelativeIndex === null && relativePhones.length) {
            const incompleteIndex = relativePhones.findIndex((relative) => (
                !relative.name?.trim() || !relative.phone?.trim() || !relative.relationship?.trim()
            ));
            startRelativeEdit(incompleteIndex >= 0 ? incompleteIndex : 0);
        }
    }, [focusField]);

    return (
        <div className="space-y-6 animate-in fade-in duration-150">
            <section className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50/70 p-4">
                    <div className="flex items-center gap-2">
                        <FaPhoneAlt className="text-blue-600 text-xs" />
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">Phone Number</h2>
                    </div>
                    <button
                        type="button"
                        disabled={editingPhoneIndex !== null}
                        onClick={() => {
                            const updated = [...phones, ''];
                            updateFormData({ phones: updated });
                            startPhoneEdit(updated.length - 1, true);
                        }}
                        className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <FaPlus className="text-[10px]" />
                        <span>Add Phone</span>
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[420px] text-left">
                        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                            <tr>
                                <th className="px-3 py-2.5">No.</th>
                                <th className="px-3 py-2.5">Phone Number <span className="text-red-500">*</span></th>
                                <th className="w-24 px-3 py-2.5 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {phones.map((phone, index) => (
                                <tr key={index} className="last:[&>td]:border-b-0">
                                    <td className={`${tableCellClass} w-16`}>{index + 1}</td>
                                    <td className={tableCellClass}>
                                        {editingPhoneIndex === index ? (
                                            <input
                                                type="tel"
                                                inputMode="tel"
                                                data-required-field="phones"
                                                aria-label={`Phone Number ${index + 1}`}
                                                autoFocus
                                                value={phoneDraft}
                                                onChange={(event) => setPhoneDraft(formatPhoneNumber(event.target.value))}
                                                placeholder={`Phone Number ${index + 1}`}
                                                className={inputClass}
                                            />
                                        ) : (
                                            phone || <span className="text-gray-400">—</span>
                                        )}
                                    </td>
                                    <td className={`${tableCellClass} text-center`}>
                                        <div className="flex items-center justify-center gap-1.5">
                                            {editingPhoneIndex === index ? (
                                                <>
                                                    <button type="button" onClick={savePhoneEdit} className={actionButtonClass} aria-label={`Save phone number ${index + 1}`} title="Save">
                                                        <FaCheck aria-hidden="true" />
                                                    </button>
                                                    <button type="button" onClick={cancelPhoneEdit} className="rounded border border-gray-200 bg-white p-2 text-gray-600 transition hover:bg-gray-100" aria-label={`Cancel editing phone number ${index + 1}`} title="Cancel">
                                                        <FaTimes aria-hidden="true" />
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={editingPhoneIndex !== null}
                                                        data-required-field={index === 0 ? 'phones' : undefined}
                                                        onClick={() => startPhoneEdit(index)}
                                                        className={actionButtonClass}
                                                        aria-label={`Edit phone number ${index + 1}`}
                                                        title="Edit"
                                                    >
                                                        <FaEdit aria-hidden="true" />
                                                    </button>
                                                    {phones.length > 1 && (
                                                        <button
                                                            type="button"
                                                            disabled={editingPhoneIndex !== null}
                                                            onClick={() => updateFormData({
                                                                phones: phones.filter((_, phoneIndex) => phoneIndex !== index),
                                                            })}
                                                            className="rounded border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                            aria-label={`Remove phone number ${index + 1}`}
                                                            title="Remove"
                                                        >
                                                            <FaTrash aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <section className="overflow-hidden rounded-lg border border-gray-200 bg-white">
                <div className="flex items-center justify-between gap-3 border-b border-gray-200 bg-gray-50/70 p-4">
                    <div className="flex items-center gap-2">
                        <FaPhoneAlt className="text-purple-600 text-xs" />
                        <h2 className="text-xs font-bold uppercase tracking-wider text-gray-700">Relative Phone</h2>
                    </div>
                    <button
                        type="button"
                        disabled={editingRelativeIndex !== null}
                        onClick={() => {
                            const updated = [...relativePhones, createEmptyRelativePhone()];
                            updateFormData({ relativePhones: updated });
                            startRelativeEdit(updated.length - 1, true);
                        }}
                        className="flex cursor-pointer items-center gap-1.5 rounded-[5px] border border-purple-200 bg-purple-50 px-3 py-1.5 text-xs font-semibold text-purple-700 transition hover:bg-purple-100 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        <FaPlus className="text-[10px]" />
                        <span>Add Relative Phone</span>
                    </button>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left">
                        <thead className="bg-gray-50 text-xs font-semibold uppercase tracking-wide text-gray-500">
                            <tr>
                                <th className="px-3 py-2.5">No.</th>
                                <th className="px-3 py-2.5">Full Name <span className="text-red-500">*</span></th>
                                <th className="px-3 py-2.5">Phone Number <span className="text-red-500">*</span></th>
                                <th className="px-3 py-2.5">Relationship <span className="text-red-500">*</span></th>
                                <th className="w-24 px-3 py-2.5 text-center">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {relativePhones.map((relative, index) => (
                                <tr key={index} className="last:[&>td]:border-b-0">
                                    <td className={`${tableCellClass} w-16`}>{index + 1}</td>
                                    {['name', 'phone', 'relationship'].map((field) => (
                                        <td key={field} className={tableCellClass}>
                                            {editingRelativeIndex === index ? (
                                                <input
                                                    type={field === 'phone' ? 'tel' : 'text'}
                                                    inputMode={field === 'phone' ? 'tel' : undefined}
                                                    data-required-field={editingRelativeIndex === index && !relativeDraft[field]?.trim()
                                                        ? 'relativePhones'
                                                        : undefined}
                                                    aria-label={`${field === 'name' ? 'Full Name' : field === 'phone' ? 'Phone Number' : 'Relationship'} for relative ${index + 1}`}
                                                    autoFocus={field === 'name'}
                                                    value={relativeDraft[field] || ''}
                                                    onChange={(event) => setRelativeDraft((current) => ({
                                                        ...current,
                                                        [field]: field === 'phone'
                                                            ? formatPhoneNumber(event.target.value)
                                                            : event.target.value,
                                                    }))}
                                                    placeholder={field === 'name' ? "Relative's full name" : field === 'phone' ? "Relative's phone number" : 'Relationship'}
                                                    className={inputClass}
                                                />
                                            ) : (
                                                relative[field] || <span className="text-gray-400">—</span>
                                            )}
                                        </td>
                                    ))}
                                    <td className={`${tableCellClass} text-center`}>
                                        <div className="flex items-center justify-center gap-1.5">
                                            {editingRelativeIndex === index ? (
                                                <>
                                                    <button type="button" onClick={saveRelativeEdit} className={actionButtonClass} aria-label={`Save relative ${index + 1}`} title="Save">
                                                        <FaCheck aria-hidden="true" />
                                                    </button>
                                                    <button type="button" onClick={cancelRelativeEdit} className="rounded border border-gray-200 bg-white p-2 text-gray-600 transition hover:bg-gray-100" aria-label={`Cancel editing relative ${index + 1}`} title="Cancel">
                                                        <FaTimes aria-hidden="true" />
                                                    </button>
                                                </>
                                            ) : (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={editingRelativeIndex !== null}
                                                        data-required-field={index === relativePhones.findIndex((relative) => (
                                                            !relative.name?.trim() || !relative.phone?.trim() || !relative.relationship?.trim()
                                                        )) ? 'relativePhones' : undefined}
                                                        onClick={() => startRelativeEdit(index)}
                                                        className={actionButtonClass}
                                                        aria-label={`Edit relative ${index + 1}`}
                                                        title="Edit"
                                                    >
                                                        <FaEdit aria-hidden="true" />
                                                    </button>
                                                    {relativePhones.length > 1 && (
                                                        <button
                                                            type="button"
                                                            disabled={editingRelativeIndex !== null}
                                                            onClick={() => updateFormData({
                                                                relativePhones: relativePhones.filter((_, relativeIndex) => relativeIndex !== index),
                                                            })}
                                                            className="rounded border border-red-200 bg-red-50 p-2 text-red-600 transition hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-40"
                                                            aria-label={`Remove relative ${index + 1}`}
                                                            title="Remove"
                                                        >
                                                            <FaTrash aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </section>
        </div>
    );
}
