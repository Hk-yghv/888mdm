import { useEffect, useState } from 'react';

const MAX_PHONE_SLOTS = 50;

function createForm(type, config) {
    const phoneNumberLimit = config?.phoneNumberLimit ?? 1;
    return {
        type,
        orderNum: config?.orderNum ?? '',
        name: config?.name || '',
        account: config?.account || '',
        oldPassword: config?.oldPassword || '',
        newPassword: config?.newPassword || '',
        twoFactor: config?.twoFactor || '',
        pin: config?.pin || '',
        clearOldPassword: false,
        clearNewPassword: false,
        clearTwoFactor: false,
        clearPin: false,
        phoneNumberLimit,
        phoneNumbers: Array.from({ length: phoneNumberLimit }, (_, index) => config?.phoneNumbers?.[index] || ''),
        description: config?.description || '',
    };
}

const SECRET_FIELDS = [
    ['oldPassword', 'Old Password'],
    ['newPassword', 'New Password'],
    ['twoFactor', 'Two Factor'],
    ['pin', 'Pin'],
];

export default function MailConfigForm({
    type,
    config,
    nextOrderNum,
    saving,
    error,
    onClose,
    onSubmit,
}) {
    const [form, setForm] = useState(() => createForm(type, config));
    const [formError, setFormError] = useState('');
    const [showSecrets, setShowSecrets] = useState(false);

    useEffect(() => {
        if (!config) setForm((current) => ({ ...current, orderNum: nextOrderNum }));
    }, [config, nextOrderNum]);

    useEffect(() => {
        setForm(createForm(type, config));
        setFormError('');
        setShowSecrets(false);
    }, [type, config]);

    const updateField = (field, value) => {
        setForm((current) => ({ ...current, [field]: value }));
        setFormError('');
    };

    const changePhoneNumberLimit = (nextLimit) => {
        if (nextLimit < 0 || nextLimit > MAX_PHONE_SLOTS) return;
        if (form.phoneNumbers.slice(nextLimit).some((value) => value.trim())) {
            setFormError('Remove the phone number from the last slot before reducing the slot count.');
            return;
        }
        setForm((current) => ({
            ...current,
            phoneNumberLimit: nextLimit,
            phoneNumbers: Array.from({ length: nextLimit }, (_, index) => current.phoneNumbers[index] || ''),
        }));
        setFormError('');
    };

    const submit = (event) => {
        event.preventDefault();
        if (!form.name.trim() || !form.account.trim()) {
            setFormError('Name and account are required.');
            return;
        }
        onSubmit({
            ...form,
            name: form.name.trim(),
            account: form.account.trim(),
            phoneNumbers: form.phoneNumbers.map((phoneNumber) => phoneNumber.trim()).filter(Boolean),
            description: form.description.trim(),
        });
    };

    return (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/50 p-4">
            <form
                onSubmit={submit}
                role="dialog"
                aria-modal="true"
                aria-labelledby="mail-config-form-title"
                className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white p-5 shadow-xl"
            >
                <h2 id="mail-config-form-title" className="text-lg font-bold text-gray-800">
                    {config ? `Edit ${type} Config` : `Create ${type} Config`}
                </h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-gray-700">
                        Name *
                        <input
                            value={form.name}
                            onChange={(event) => updateField('name', event.target.value)}
                            maxLength={120}
                            required
                            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                    </label>
                    <label className="block text-sm font-medium text-gray-700">
                        {type} *
                        <input
                            value={form.account}
                            onChange={(event) => updateField('account', event.target.value)}
                            maxLength={200}
                            required
                            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                    </label>
                    <label className="block text-sm font-medium text-gray-700">
                        Order num
                        <input
                            type="number"
                            min="1"
                            step="1"
                            value={form.orderNum}
                            onChange={(event) => updateField('orderNum', event.target.value)}
                            readOnly={!config}
                            required
                            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 read-only:bg-gray-100 read-only:text-gray-500"
                        />
                    </label>
                    {SECRET_FIELDS.map(([field, label]) => {
                        const configuredKey = field === 'twoFactor'
                            ? 'twoFactorConfigured'
                            : field === 'pin' ? 'pinConfigured' : `${field}Configured`;
                        const clearField = `clear${field[0].toUpperCase()}${field.slice(1)}`;
                        return (
                            <label key={field} className="block text-sm font-medium text-gray-700">
                                {label}
                                {config?.[configuredKey] && (
                                    <span className="ml-2 text-xs font-normal text-gray-500">Stored; leave blank to keep</span>
                                )}
                                <input
                                    type={showSecrets ? 'text' : 'password'}
                                    value={form[field]}
                                    onChange={(event) => updateField(field, event.target.value)}
                                    maxLength={1000}
                                    autoComplete="new-password"
                                    disabled={form[clearField]}
                                    className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100"
                                />
                                {config?.[configuredKey] && (
                                    <span className="mt-1 flex items-center gap-2 text-xs font-normal text-gray-600">
                                        <input
                                            type="checkbox"
                                            checked={form[clearField]}
                                            onChange={(event) => updateField(clearField, event.target.checked)}
                                        />
                                        Clear stored {label.toLocaleLowerCase()}
                                    </span>
                                )}
                            </label>
                        );
                    })}
                    <label className="flex items-center gap-2 text-xs text-gray-600 sm:col-span-2">
                        <input
                            type="checkbox"
                            checked={showSecrets}
                            onChange={(event) => setShowSecrets(event.target.checked)}
                        />
                        Show password and security values
                    </label>
                    <div className="sm:col-span-2">
                        <div className="flex items-center justify-between">
                            <p className="text-sm font-medium text-gray-700">Phone numbers</p>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => changePhoneNumberLimit(form.phoneNumberLimit - 1)}
                                    disabled={form.phoneNumberLimit === 0}
                                    aria-label="Remove phone number slot"
                                    className="h-8 w-8 rounded border border-gray-300 text-lg disabled:opacity-40"
                                >−</button>
                                <span className="min-w-24 text-center text-sm">{form.phoneNumberLimit} slot(s)</span>
                                <button
                                    type="button"
                                    onClick={() => changePhoneNumberLimit(form.phoneNumberLimit + 1)}
                                    disabled={form.phoneNumberLimit === MAX_PHONE_SLOTS}
                                    aria-label="Add phone number slot"
                                    className="h-8 w-8 rounded border border-gray-300 text-lg disabled:opacity-40"
                                >+</button>
                            </div>
                        </div>
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                            {form.phoneNumbers.map((phoneNumber, index) => (
                                <input
                                    key={index}
                                    type="tel"
                                    value={phoneNumber}
                                    onChange={(event) => updateField(
                                        'phoneNumbers',
                                        form.phoneNumbers.map((value, fieldIndex) => (
                                            fieldIndex === index ? event.target.value : value
                                        )),
                                    )}
                                    maxLength={50}
                                    placeholder={`Phone number ${index + 1}`}
                                    aria-label={`Phone number ${index + 1}`}
                                    className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />
                            ))}
                        </div>
                    </div>
                    <label className="block text-sm font-medium text-gray-700 sm:col-span-2">
                        Description
                        <textarea
                            value={form.description}
                            onChange={(event) => updateField('description', event.target.value)}
                            maxLength={1000}
                            rows={3}
                            className="mt-1 w-full rounded-md border border-gray-300 px-3 py-2 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                        />
                    </label>
                </div>
                {(formError || error) && <p role="alert" className="mt-3 text-sm text-red-600">{formError || error}</p>}
                <div className="mt-5 flex justify-end gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={saving}
                        className="rounded-md border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                    >Cancel</button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                    >{saving ? 'Saving…' : 'Save'}</button>
                </div>
            </form>
        </div>
    );
}
