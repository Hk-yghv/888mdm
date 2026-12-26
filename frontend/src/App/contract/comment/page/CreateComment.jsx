import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { FaArrowLeft, FaCheck, FaPlus } from 'react-icons/fa';
import { MdClose, MdKeyboardArrowDown } from 'react-icons/md';
import { applyContractAction, listContracts } from '../../../../services/contracts';
import { listProductSettings } from '../../../../services/productSettings';
import { usePageActionPermissions } from '../../../../utils/pageTabPermissions';
import CustomDatePicker from '../../applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../../applicent/components/create_contract/CustomSelect';
import formatContractNumber from '../../utils/formatContractNumber';
import NameSelect from '../../../settings/Name/components/NameSelect';
import {
    formatCommentWithCurrentDate,
    formatKhmerDateLabel,
    getCambodiaTodayDisplay,
    getCambodiaTomorrowDisplay,
    getCommentDisplayContent,
    getLatestActiveComment,
    stripLeadingKhmerDatePrefix,
} from '../commentDateUtils';

const fieldDefinitions = [
    { key: 'customerName', label: 'Customer name' },
    { key: 'contractNumber', label: 'Contract' },
    { key: 'customerId', label: 'ID.Customer' },
];

const toIsoDate = (value) => {
    const match = String(value || '').match(/^(\d{2})-(\d{2})-(\d{4})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

const toDisplayDate = (isoDate) => {
    const match = String(isoDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : '';
};

const getCustomerName = (contract) => contract.data?.nameEn || contract.data?.nameKh || '';

const getContractValues = (contract) => ({
    customerName: getCustomerName(contract),
    contractNumber: formatContractNumber(contract.contractNumber),
    customerId: contract.data?.customerId || '',
});

const expirationOptions = [
    { value: 'oneDay', label: '1 day' },
    { value: 'custom', label: 'Custom expiration date' },
    { value: 'untilNext', label: 'Until the next comment is created' },
];

const CreateComment = () => {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const requestedContractId = searchParams.get('contractId') || '';
    const isUpdateMode = searchParams.get('mode') === 'update';
    const returnTo = searchParams.get('returnTo') === 'installment'
        ? '/installment/installment/installment_list'
        : '/contract/comment/comment_list';
    const backLabel = searchParams.get('returnTo') === 'installment'
        ? 'Back to Installment List'
        : 'Back to Comment List';
    const canPerform = usePageActionPermissions('/contract/comment/create');
    const dropdownRef = useRef(null);
    const expirationDropdownRef = useRef(null);
    const [contracts, setContracts] = useState([]);
    const [contactSettings, setContactSettings] = useState([]);
    const [contactsLoading, setContactsLoading] = useState(false);
    const [contactsError, setContactsError] = useState('');
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [selectedContract, setSelectedContract] = useState(null);
    const [activeField, setActiveField] = useState('');
    const [values, setValues] = useState({
        customerName: '',
        contractNumber: '',
        customerId: '',
    });
    const [contactVia, setContactVia] = useState('');
    const [comment, setComment] = useState('');
    const [expiration, setExpiration] = useState('oneDay');
    const [customDate, setCustomDate] = useState('');
    const [dateInserted, setDateInserted] = useState(false);
    const [isExpirationDropdownOpen, setIsExpirationDropdownOpen] = useState(false);
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const [commentBy, setCommentBy] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    const loadContacts = useCallback(async () => {
        setContactsLoading(true);
        setContactsError('');
        try {
            const results = await listProductSettings('Contact');
            setContactSettings(results);
        } catch (requestError) {
            setContactsError(requestError.message || 'Could not load Contact options');
        } finally {
            setContactsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadContacts();
    }, [loadContacts]);

    useEffect(() => {
        let isCurrent = true;
        const loadContracts = async () => {
            setIsLoading(true);
            setLoadError('');
            try {
                const results = await listContracts('activated_list');
                if (isCurrent) setContracts(results);
            } catch (requestError) {
                if (isCurrent) setLoadError(requestError.message);
            } finally {
                if (isCurrent) setIsLoading(false);
            }
        };
        loadContracts();
        return () => { isCurrent = false; };
    }, []);

    useEffect(() => {
        if (isLoading || !requestedContractId) return;
        const contract = contracts.find((item) => String(item._id) === requestedContractId);
        if (!contract) return;
        setSelectedContract(contract);
        setValues(getContractValues(contract));
        if (isUpdateMode) {
            const latestActive = getLatestActiveComment(contract);
            if (latestActive?.comment) {
                const existing = latestActive.comment;
                const display = getCommentDisplayContent(existing);
                setComment(display.editText || '');
                setContactVia(String(existing.contactVia || '').trim());
                if (existing.expirationType && ['oneDay', 'custom', 'untilNext'].includes(existing.expirationType)) {
                    setExpiration(existing.expirationType);
                    setCustomDate(existing.expirationType === 'custom' ? toDisplayDate(existing.expirationDate) : '');
                }
            }
        }
        setActiveField('');
        setError('');
    }, [contracts, isLoading, isUpdateMode, requestedContractId]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setActiveField('');
            }
            if (expirationDropdownRef.current && !expirationDropdownRef.current.contains(event.target)) {
                setIsExpirationDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const matches = useMemo(() => {
        if (!activeField) return [];
        const query = values[activeField].trim().toLowerCase();
        return contracts
            .filter((contract) => {
                const searchableValues = [
                    getCustomerName(contract),
                    contract.data?.nameEn,
                    contract.data?.nameKh,
                    contract.contractNumber,
                    formatContractNumber(contract.contractNumber),
                    contract.data?.customerId,
                ];
                return !query || searchableValues.some((value) => (
                    typeof value === 'string' && value.toLowerCase().includes(query)
                ));
            })
            .slice(0, 20);
    }, [activeField, contracts, values]);

    const contactOptions = useMemo(() => {
        const options = contactSettings
            .filter((setting) => setting.name)
            .map((setting) => ({ value: setting.name, label: setting.name }));
        if (contactVia && !options.some((option) => option.value === contactVia)) {
            options.unshift({ value: contactVia, label: contactVia });
        }
        return options;
    }, [contactSettings, contactVia]);

    const expirationDate = expiration === 'oneDay' ? getCambodiaTomorrowDisplay() : expiration === 'custom' ? customDate : '';
    const formattedExpiration = formatKhmerDateLabel(expirationDate);
    const finalComment = comment.trim();

    const chooseContract = (contract) => {
        setSelectedContract(contract);
        setValues(getContractValues(contract));
        setActiveField('');
        setError('');
    };

    const openConfirmation = (event) => {
        event.preventDefault();
        if (!selectedContract) {
            setError('Please select a customer, contract, and Customer ID from the suggestions.');
            return;
        }
        if (!stripLeadingKhmerDatePrefix(comment)) {
            setError('Please enter a comment.');
            return;
        }
        if (expiration === 'custom' && !customDate) {
            setError('Please select a Comment Expiration date.');
            return;
        }
        if (!dateInserted) {
            setError('');
            setComment(formatCommentWithCurrentDate(comment, getCambodiaTodayDisplay()));
            setDateInserted(true);
            return;
        }
        setError('');
        setCommentBy('');
        setIsConfirmOpen(true);
    };

    const saveComment = async (event) => {
        event.preventDefault();
        if (!commentBy.trim()) {
            setError('Please enter Comment By.');
            return;
        }
        setIsSaving(true);
        setError('');
        try {
            await applyContractAction(selectedContract._id, {
                action: 'comment',
                comment: finalComment,
                contactVia: contactVia.trim(),
                expirationType: expiration,
                expirationDate: toIsoDate(expirationDate),
                expiration: expiration === 'untilNext'
                    ? expirationOptions.find((option) => option.value === expiration)?.label
                    : formattedExpiration,
                officerName: commentBy.trim(),
            });
            navigate(returnTo);
        } catch (requestError) {
            setError(requestError.message);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <main className="flex-1 min-w-0 min-h-[calc(100vh-52px)] bg-gray-50 p-6">
            <div className="mx-auto max-w-3xl">
                <button
                    type="button"
                    onClick={() => navigate(returnTo)}
                    className="mb-5 flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-blue-800"
                >
                    <FaArrowLeft /> {backLabel}
                </button>

                <section className="overflow-visible rounded-xl border border-gray-200 bg-white shadow-sm">
                    <header className="border-b border-gray-100 px-6 py-5">
                        <div className="flex items-center gap-3">
                            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-50 text-blue-800">
                                <FaPlus />
                            </span>
                            <div>
                                <h1 className="text-xl font-bold text-gray-800">
                                    {isUpdateMode ? 'Update Comment' : 'Create Comment'}
                                </h1>
                                <p className="mt-1 text-sm text-gray-500">Choose a customer or contract to add a comment.</p>
                            </div>
                        </div>
                    </header>

                    <form onSubmit={openConfirmation}>
                        <div className="space-y-5 p-6">
                            {(error || loadError) && (
                                <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                                    {error || loadError}
                                </p>
                            )}
                            {isLoading && <p className="text-sm text-gray-500">Loading contracts...</p>}

                            <div ref={dropdownRef} className="grid gap-4 md:grid-cols-3">
                                {fieldDefinitions.map(({ key, label }) => (
                                    <label key={key} className="relative block">
                                        <span className="mb-1.5 block text-sm font-semibold text-gray-700">{label}</span>
                                        <input
                                            type="text"
                                            value={values[key]}
                                            onFocus={() => setActiveField(key)}
                                            onChange={(event) => {
                                                setValues((current) => ({ ...current, [key]: event.target.value }));
                                                setSelectedContract(null);
                                                setActiveField(key);
                                            }}
                                            placeholder={`Search ${label}`}
                                            autoComplete="off"
                                            aria-expanded={activeField === key}
                                            className="w-full rounded-md border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                                        />
                                        {activeField === key && (
                                            <div role="listbox" className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-xl">
                                                {matches.length === 0 ? (
                                                    <p className="px-3 py-2 text-xs text-gray-500">
                                                        {isLoading ? 'Loading...' : 'No matching contracts found.'}
                                                    </p>
                                                ) : matches.map((contract) => (
                                                    <button
                                                        key={contract._id}
                                                        type="button"
                                                        role="option"
                                                        onClick={() => chooseContract(contract)}
                                                        className="flex w-full flex-col items-start gap-0.5 px-3 py-2 text-left hover:bg-blue-50"
                                                    >
                                                        <span className="text-sm font-semibold text-gray-800">
                                                            {getCustomerName(contract) || 'Unnamed customer'}
                                                        </span>
                                                        <span className="text-xs text-gray-500">
                                                            {formatContractNumber(contract.contractNumber)} · {contract.data?.customerId || 'No Customer ID'}
                                                        </span>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </label>
                                ))}
                            </div>

                            {selectedContract && (
                                <div className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-900">
                                    Selected: {getCustomerName(selectedContract) || 'Unnamed customer'} · {formatContractNumber(selectedContract.contractNumber)} · {selectedContract.data?.customerId || 'No Customer ID'}
                                </div>
                            )}

                            <div className="grid gap-4 sm:grid-cols-2">
                                <label className="block">
                                    <span className="mb-1.5 block text-sm font-semibold text-gray-700">Contact var</span>
                                    <CustomSelect
                                        value={contactVia}
                                        onChange={setContactVia}
                                        options={[
                                            { value: '', label: '-- Select Contact var --' },
                                            ...contactOptions,
                                        ]}
                                        ariaLabel="Contact var"
                                        placeholder={contactsLoading ? 'Loading contacts...' : '-- Select Contact var --'}
                                        disabled={contactsLoading || isSaving}
                                    />
                                    {contactsError && (
                                        <span role="alert" className="mt-1 flex items-center justify-between gap-2 text-xs text-rose-700">
                                            <span>{contactsError}</span>
                                            <button type="button" onClick={loadContacts} className="shrink-0 font-semibold underline">
                                                Retry
                                            </button>
                                        </span>
                                    )}
                                </label>

                                <label className="block">
                                    <span className="mb-1.5 block text-sm font-semibold text-gray-700">Comment Expiration</span>
                                    <div className="relative" ref={expirationDropdownRef}>
                                        <button
                                            type="button"
                                            onClick={() => setIsExpirationDropdownOpen((open) => !open)}
                                            aria-expanded={isExpirationDropdownOpen}
                                            className="flex w-full items-center justify-between rounded-md border border-gray-300 bg-white px-3 py-2.5 text-left text-sm outline-none hover:border-blue-500 focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                                        >
                                            <span>{expirationOptions.find((option) => option.value === expiration)?.label}</span>
                                            <MdKeyboardArrowDown className={`text-lg text-gray-500 transition-transform ${isExpirationDropdownOpen ? 'rotate-180' : ''}`} />
                                        </button>
                                        {isExpirationDropdownOpen && (
                                            <div role="listbox" className="absolute left-0 right-0 top-full z-[70] mt-1 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-xl">
                                                {expirationOptions.map((option) => (
                                                    <button
                                                        key={option.value}
                                                        type="button"
                                                        role="option"
                                                        aria-selected={expiration === option.value}
                                                        onClick={() => {
                                                            setExpiration(option.value);
                                                            setIsExpirationDropdownOpen(false);
                                                        }}
                                                        className={`w-full px-3 py-2.5 text-left text-sm transition hover:bg-blue-50 ${
                                                            expiration === option.value ? 'bg-blue-50 font-semibold text-blue-800' : 'text-gray-700'
                                                        }`}
                                                    >
                                                        {option.label}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </label>
                            </div>

                            {expiration === 'custom' && (
                                <label className="block">
                                    <span className="mb-1.5 block text-sm font-semibold text-gray-700">Expiration Date</span>
                                    <CustomDatePicker
                                        value={customDate}
                                        onChange={setCustomDate}
                                    />
                                </label>
                            )}

                            <label className="block">
                                <span className="mb-1.5 block text-sm font-semibold text-gray-700">Comment</span>
                                <textarea
                                    value={comment}
                                    onChange={(event) => setComment(event.target.value)}
                                    rows={4}
                                    placeholder="Enter your comment..."
                                    className="w-full resize-y rounded-md border border-gray-300 px-3 py-2.5 text-sm outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-100"
                                />
                            </label>

                            {formattedExpiration && (
                                <p className="text-sm text-gray-500">
                                    Comment preview: <span className="font-medium text-gray-800">{finalComment || formattedExpiration}</span>
                                </p>
                            )}
                        </div>

                        <footer className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-6 py-4">
                            <button
                                type="button"
                                onClick={() => navigate(returnTo)}
                                className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100"
                            >
                                Cancel
                            </button>
                            {canPerform('comment') && (
                                <button
                                    type="submit"
                                    disabled={isLoading || Boolean(loadError)}
                                    className="flex items-center gap-2 rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    {!dateInserted ? 'Set Date' : isUpdateMode ? 'Update Comment' : 'Set Comment'}
                                </button>
                            )}
                        </footer>
                    </form>
                </section>
            </div>

            {isConfirmOpen && (
                <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/40 p-4" onClick={() => !isSaving && setIsConfirmOpen(false)}>
                    <div className="w-full max-w-md rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
                        <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
                            <div>
                                <h2 className="font-bold text-gray-800">
                                    {isUpdateMode ? 'Confirm Update Comment' : 'Confirm Comment'}
                                </h2>
                                <p className="mt-1 text-xs text-gray-500">{getCustomerName(selectedContract)} · {formatContractNumber(selectedContract.contractNumber)}</p>
                            </div>
                            <button type="button" onClick={() => setIsConfirmOpen(false)} disabled={isSaving} aria-label="Close" className="rounded-full p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-50">
                                <MdClose className="text-xl" />
                            </button>
                        </header>
                        <form onSubmit={saveComment}>
                            <div className="space-y-4 p-5">
                                {error && <p role="alert" className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
                                <label className="block">
                                    <span className="mb-1.5 block text-sm font-semibold text-gray-700">Comment By</span>
                                    <NameSelect
                                        value={commentBy}
                                        onChange={setCommentBy}
                                        disabled={isSaving}
                                        placeholder="Select the name of the person commenting"
                                    />
                                </label>
                                <div className="rounded-md bg-gray-50 p-3 text-sm text-gray-600">
                                    {contactVia && (
                                        <p className="mb-1"><span className="font-semibold">Contact var:</span> {contactVia}</p>
                                    )}
                                    <p><span className="font-semibold">Comment:</span> {finalComment}</p>
                                    <p className="mt-1"><span className="font-semibold">Comment Date:</span> Current date and time</p>
                                </div>
                            </div>
                            <footer className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50/70 px-5 py-3.5">
                                <button type="button" onClick={() => setIsConfirmOpen(false)} disabled={isSaving} className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50">
                                    Cancel
                                </button>
                                {canPerform('comment') && <button type="submit" disabled={isSaving} className="flex items-center gap-2 rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50">
                                    <FaCheck /> {isSaving ? 'Saving...' : isUpdateMode ? 'Confirm Update' : 'Confirm Comment'}
                                </button>}
                            </footer>
                        </form>
                    </div>
                </div>
            )}
        </main>
    );
};

export default CreateComment;
