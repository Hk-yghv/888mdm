import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FaSearch } from 'react-icons/fa';
import { SubpageAccessDenied, usePageActionPermissions, useSubpageTabs } from '../../utils/pageTabPermissions';
import { createDailyEntry, listDailyEntries, listDailyEntrySources } from '../../services/dailyEntries';
import DateFilterDropdown from '../components/DateFilterDropdown';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';

const ROUTE = '/data_management/daily_entry';
const TABS = [
    { id: 'payment', label: 'បង់ប្រាក់ធម្មតា' },
    { id: 'payoff', label: 'បង់ផ្តាច់' },
    { id: 'renewal', label: 'បន្តកុងត្រា' },
    { id: 'non_compliance', label: 'ធ្វើខុសលក្ខខណ្ឌ' },
];

const inputClass = 'w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100';

function getToday() {
    const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Phnom_Penh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).formatToParts(new Date());
    const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
    return `${values.year}-${values.month}-${values.day}`;
}

function getCurrentMonthRange() {
    const [year, month] = getToday().split('-').map(Number);
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const monthText = String(month).padStart(2, '0');
    return {
        fromDate: `${year}-${monthText}-01`,
        toDate: `${year}-${monthText}-${String(lastDay).padStart(2, '0')}`,
    };
}

function parseIsoDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(year, month - 1, day);
}

function toIsoDate(value) {
    if (!value) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatMoney(value) {
    const amount = Number(value);
    return Number.isFinite(amount)
        ? `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : '—';
}

function getCustomerName(source) {
    const customer = source?.customer || {};
    return customer.nameEn || customer.nameKh || customer.customerId || 'Unnamed customer';
}

function getPaymentKey(payment) {
    return `${payment.installment}-${payment.payment?.paymentId || payment.payment?.orReceipt || ''}`;
}

function formatDate(value) {
    if (!value) return '—';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : value;
}

export default function DailyEntry() {
    const { activeTab, setActiveTab, visibleTabs, canPerform } = useSubpageTabs(ROUTE, TABS, 'payment');
    const canCreate = usePageActionPermissions(ROUTE, activeTab)('create');
    const [entryDate, setEntryDate] = useState(getToday);
    const [sourceSearch, setSourceSearch] = useState('');
    const [sources, setSources] = useState([]);
    const [selectedSource, setSelectedSource] = useState(null);
    const [selectedPaymentKey, setSelectedPaymentKey] = useState('');
    const [isSourceDropdownOpen, setIsSourceDropdownOpen] = useState(false);
    const [sourceDropdownPosition, setSourceDropdownPosition] = useState(null);
    const [sourceLoading, setSourceLoading] = useState(false);
    const [sourceError, setSourceError] = useState('');
    const [entries, setEntries] = useState([]);
    const [dateFilters, setDateFilters] = useState(() => Object.fromEntries(
        TABS.map((tab) => [tab.id, getCurrentMonthRange()]),
    ));
    const [entriesLoading, setEntriesLoading] = useState(false);
    const [entriesError, setEntriesError] = useState('');
    const [newContractAmount, setNewContractAmount] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isCreateOpen, setIsCreateOpen] = useState(false);
    const [formError, setFormError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');
    const sourcePickerRef = useRef(null);
    const sourceDropdownRef = useRef(null);

    const needsInstallment = activeTab === 'payment' || activeTab === 'non_compliance';
    const dateFilter = dateFilters[activeTab] || getCurrentMonthRange();
    const selectedPayment = useMemo(() => (
        selectedSource?.payments?.find((payment) => getPaymentKey(payment) === selectedPaymentKey) || null
    ), [selectedPaymentKey, selectedSource]);

    useEffect(() => {
        setEntryDate(getToday());
        setSourceSearch('');
        setSelectedSource(null);
        setSelectedPaymentKey('');
        setNewContractAmount('');
        setFormError('');
        setSuccessMessage('');
        setIsSourceDropdownOpen(false);
    }, [activeTab]);

    useEffect(() => {
        if (!activeTab || !isCreateOpen) return undefined;
        let isCurrent = true;
        const timer = window.setTimeout(async () => {
            setSourceLoading(true);
            setSourceError('');
            try {
                const results = await listDailyEntrySources(activeTab, sourceSearch.trim(), entryDate);
                if (isCurrent) setSources(results);
            } catch (error) {
                if (isCurrent) setSourceError(error.message || 'Could not load Daily Entry source records');
            } finally {
                if (isCurrent) setSourceLoading(false);
            }
        }, sourceSearch.trim() ? 250 : 0);

        return () => {
            isCurrent = false;
            window.clearTimeout(timer);
        };
    }, [activeTab, entryDate, isCreateOpen, sourceSearch]);

    useEffect(() => {
        if (!activeTab) return undefined;
        let isCurrent = true;
        setEntriesLoading(true);
        setEntriesError('');
        listDailyEntries(activeTab, dateFilter)
            .then((result) => {
                if (isCurrent) setEntries(result);
            })
            .catch((error) => {
                if (isCurrent) setEntriesError(error.message || 'Could not load saved Daily Entry records');
            })
            .finally(() => {
                if (isCurrent) setEntriesLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [activeTab, dateFilter.fromDate, dateFilter.toDate]);

    useEffect(() => {
        const handleClickOutside = (event) => {
            if (
                sourcePickerRef.current
                && !sourcePickerRef.current.contains(event.target)
                && !sourceDropdownRef.current?.contains(event.target)
            ) {
                setIsSourceDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!isSourceDropdownOpen) return undefined;
        const updatePosition = () => updateSourceDropdownPosition();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
        };
    }, [isSourceDropdownOpen]);

    useEffect(() => {
        if (!isCreateOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !isSaving) {
                setIsCreateOpen(false);
                setIsSourceDropdownOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isCreateOpen, isSaving]);

    const selectedAmounts = selectedPayment || selectedSource?.totals || null;

    const handleDateFilter = ({ start, end }) => {
        setDateFilters((current) => ({
            ...current,
            [activeTab]: {
                fromDate: toIsoDate(start),
                toDate: toIsoDate(end),
            },
        }));
    };

    const updateSourceDropdownPosition = () => {
        const bounds = sourcePickerRef.current?.getBoundingClientRect();
        if (!bounds) return;
        const spaceBelow = window.innerHeight - bounds.bottom;
        const spaceAbove = bounds.top;
        const openAbove = spaceBelow < 260 && spaceAbove > spaceBelow;
        const maxHeight = Math.min(360, Math.max(120, (openAbove ? spaceAbove : spaceBelow) - 12));
        setSourceDropdownPosition({
            left: bounds.left,
            top: openAbove ? bounds.top - maxHeight : bounds.bottom,
            width: bounds.width,
            maxHeight,
        });
    };

    const openSourceDropdown = () => {
        updateSourceDropdownPosition();
        setIsSourceDropdownOpen(true);
    };

    const openCreateForm = () => {
        setEntryDate(getToday());
        setSourceSearch('');
        setSelectedSource(null);
        setSelectedPaymentKey('');
        setNewContractAmount('');
        setFormError('');
        setSuccessMessage('');
        setIsSourceDropdownOpen(false);
        setIsCreateOpen(true);
    };

    const closeCreateForm = () => {
        if (isSaving) return;
        setIsCreateOpen(false);
        setIsSourceDropdownOpen(false);
    };

    const selectSource = (source) => {
        setSelectedSource(source);
        setSelectedPaymentKey('');
        setSourceSearch(getCustomerName(source));
        setIsSourceDropdownOpen(false);
        setFormError('');
    };

    const changeEntryDate = (value) => {
        setEntryDate(value);
        setSources([]);
        setSourceSearch('');
        setSelectedSource(null);
        setSelectedPaymentKey('');
        setIsSourceDropdownOpen(false);
        setSourceError('');
        setFormError('');
    };

    const refreshEntries = async () => {
        const result = await listDailyEntries(activeTab, dateFilter);
        setEntries(result);
    };

    const submitEntry = async (event) => {
        event.preventDefault();
        if (!entryDate || !selectedSource || (needsInstallment && !selectedPayment)) {
            setFormError('សូមជ្រើសរើសកាលបរិច្ឆេទ អតិថិជន និង Installment ត្រឹមត្រូវ។');
            return;
        }
        if (activeTab === 'renewal' && (!Number.isFinite(Number(newContractAmount)) || Number(newContractAmount) <= 0)) {
            setFormError('សូមបញ្ចូលប្រាក់ចេញសម្រាប់កុងត្រាថ្មី។');
            return;
        }

        setIsSaving(true);
        setFormError('');
        setSuccessMessage('');
        try {
            await createDailyEntry({
                type: activeTab,
                date: entryDate,
                contractId: selectedSource.contractId,
                ...(selectedPayment ? {
                    installment: selectedPayment.installment,
                    paymentId: selectedPayment.payment?.paymentId || '',
                    orReceipt: selectedPayment.payment?.orReceipt || '',
                } : {}),
                ...(activeTab === 'renewal' ? { newContractAmount: Number(newContractAmount) } : {}),
            });
            await refreshEntries();
            setSelectedSource(null);
            setSelectedPaymentKey('');
            setSourceSearch('');
            setNewContractAmount('');
            setIsSourceDropdownOpen(false);
            setSuccessMessage('បានរក្សាទុកទិន្នន័យ Daily Entry ដោយជោគជ័យ។');
            setIsCreateOpen(false);
        } catch (error) {
            setFormError(error.message || 'Could not save Daily Entry');
        } finally {
            setIsSaving(false);
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;

    return (
        <main className="relative flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <header className="flex shrink-0 items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Data Management / Daily Entry</h1>
                {canCreate && (
                    <button
                        type="button"
                        onClick={openCreateForm}
                        className="rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
                    >
                        Create
                    </button>
                )}
            </header>
            {successMessage && <p role="status" className="mt-3 shrink-0 text-sm text-emerald-700">{successMessage}</p>}

            <nav aria-label="Daily Entry pages" className="mt-4 flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200">
                {visibleTabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        aria-current={activeTab === tab.id ? 'page' : undefined}
                        className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
                            activeTab === tab.id
                                ? 'border-blue-950 text-blue-950'
                                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </nav>

            <div className="mt-3 flex shrink-0 justify-end">
                <DateFilterDropdown
                    key={activeTab}
                    align="right"
                    initialRange={{
                        start: parseIsoDate(dateFilter.fromDate),
                        end: parseIsoDate(dateFilter.toDate),
                    }}
                    onFilter={handleDateFilter}
                />
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-auto">
                <section className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                    <div className="border-b border-gray-200 px-4 py-3">
                        <h2 className="font-semibold text-gray-800">{TABS.find((tab) => tab.id === activeTab)?.label} · Saved Entries</h2>
                    </div>
                    {entriesError ? (
                        <p role="alert" className="p-5 text-sm text-red-600">{entriesError}</p>
                    ) : (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="bg-slate-50 uppercase tracking-wide text-slate-700">
                                <tr>
                                    <th className="px-3 py-2">Date</th>
                                    <th className="px-3 py-2">Customer</th>
                                    <th className="px-3 py-2">Contract</th>
                                    {needsInstallment && <th className="px-3 py-2">Installment</th>}
                                    {needsInstallment && <th className="px-3 py-2">OR.Receipt</th>}
                                    <th className="px-3 py-2 text-right">Principal</th>
                                    <th className="px-3 py-2 text-right">Interest</th>
                                    <th className="px-3 py-2 text-right">Late Penalty</th>
                                    <th className="px-3 py-2 text-right">Total</th>
                                    {activeTab === 'renewal' && <th className="px-3 py-2 text-right">New Contract Cash</th>}
                                    <th className="px-3 py-2">Submitted By</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-gray-800">
                                {entriesLoading ? (
                                    <tr><td colSpan={needsInstallment ? 10 : activeTab === 'renewal' ? 9 : 8} className="p-6 text-center text-gray-500">កំពុងផ្ទុកទិន្នន័យ...</td></tr>
                                ) : entries.length === 0 ? (
                                    <tr><td colSpan={needsInstallment ? 10 : activeTab === 'renewal' ? 9 : 8} className="p-6 text-center text-gray-500">មិនទាន់មានទិន្នន័យទេ។</td></tr>
                                ) : entries.map((entry) => (
                                    <tr key={entry._id}>
                                        <td className="px-3 py-2">{formatDate(entry.date)}</td>
                                        <td className="px-3 py-2">{entry.snapshot?.customer?.nameEn || entry.snapshot?.customer?.nameKh || entry.snapshot?.customer?.customerId || '—'}</td>
                                        <td className="px-3 py-2">{entry.snapshot?.contractNumber || '—'}</td>
                                        {needsInstallment && <td className="px-3 py-2">{entry.snapshot?.installment || '—'}</td>}
                                        {needsInstallment && <td className="px-3 py-2">{entry.snapshot?.orReceipt || '—'}</td>}
                                        <td className="px-3 py-2 text-right">{formatMoney(entry.snapshot?.principal)}</td>
                                        <td className="px-3 py-2 text-right">{formatMoney(entry.snapshot?.interest)}</td>
                                        <td className="px-3 py-2 text-right">{formatMoney(entry.snapshot?.latePenalty)}</td>
                                        <td className="px-3 py-2 text-right">{formatMoney(entry.snapshot?.total)}</td>
                                        {activeTab === 'renewal' && <td className="px-3 py-2 text-right">{formatMoney(entry.newContractAmount)}</td>}
                                        <td className="px-3 py-2">{entry.submittedBy || '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </section>
            </div>
            {isSourceDropdownOpen && sourceDropdownPosition && createPortal(
                <div
                    ref={sourceDropdownRef}
                    className="fixed z-[150] overflow-auto rounded-md border border-gray-200 bg-white py-1 shadow-xl"
                    style={{
                        left: sourceDropdownPosition.left,
                        top: sourceDropdownPosition.top,
                        width: sourceDropdownPosition.width,
                        maxHeight: sourceDropdownPosition.maxHeight,
                    }}
                >
                    {sourceLoading && <p className="px-3 py-2 text-xs font-normal text-gray-500">កំពុងស្វែងរក...</p>}
                    {!sourceLoading && sourceError && <p role="alert" className="px-3 py-2 text-xs font-normal text-red-600">{sourceError}</p>}
                    {!sourceLoading && !sourceError && sources.length === 0 && (
                        <p className="px-3 py-2 text-xs font-normal text-gray-500">មិនមានទិន្នន័យត្រូវគ្នាទេ។</p>
                    )}
                    {!sourceLoading && !sourceError && sources.map((source) => (
                        <button
                            key={source.contractId}
                            type="button"
                            onClick={() => selectSource(source)}
                            className="block w-full px-3 py-2 text-left hover:bg-blue-50"
                        >
                            <span className="block text-sm font-semibold text-gray-800">{getCustomerName(source)}</span>
                            <span className="block text-[11px] font-normal text-gray-500">
                                {source.customer?.customerId || '—'} · {source.contractNumber || '—'} · {source.customer?.subBrand || '—'}
                            </span>
                        </button>
                    ))}
                </div>,
                document.body,
            )}
            {isCreateOpen && (
                <div
                    className="absolute inset-0 z-[120] flex items-center justify-center bg-gray-900/50"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) closeCreateForm();
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="daily-entry-create-title"
                        className="flex h-full w-full flex-col overflow-hidden bg-white shadow-2xl"
                    >
                        <header className="flex shrink-0 items-center justify-between border-b border-gray-200 px-5 py-4">
                            <div>
                                <h2 id="daily-entry-create-title" className="text-lg font-bold text-gray-800">
                                    Create · {TABS.find((tab) => tab.id === activeTab)?.label}
                                </h2>
                                <p className="mt-1 text-xs text-gray-500">បញ្ចូលព័ត៌មាន រួចចុច Submit ដើម្បីរក្សាទុក</p>
                            </div>
                            <button
                                type="button"
                                onClick={closeCreateForm}
                                disabled={isSaving}
                                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Close
                            </button>
                        </header>
                        <form onSubmit={submitEntry} className="min-h-0 overflow-y-auto p-5">
                    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                        <label className="text-xs font-semibold text-gray-700">
                            កាលបរិច្ឆេទ
                            <CustomDatePicker
                                value={entryDate}
                                onChange={changeEntryDate}
                                valueFormat="iso"
                                placeholder="DD-MM-YYYY"
                                ariaLabel="Entry date"
                                disabled={isSaving}
                                className="mt-1"
                            />
                        </label>

                        <div ref={sourcePickerRef} className="relative text-xs font-semibold text-gray-700">
                            អតិថិជន
                            <div className="relative mt-1">
                                <input
                                    type="search"
                                    value={sourceSearch}
                                    onFocus={openSourceDropdown}
                                    onChange={(event) => {
                                        setSourceSearch(event.target.value);
                                        setSelectedSource(null);
                                        setSelectedPaymentKey('');
                                        openSourceDropdown();
                                        setFormError('');
                                    }}
                                    placeholder="ស្វែងរកឈ្មោះ ឬលេខកុងត្រា"
                                    autoComplete="off"
                                    className={inputClass}
                                    disabled={isSaving}
                                />
                                <FaSearch className="pointer-events-none absolute right-3 top-3 text-gray-400" />
                            </div>
                        </div>

                        {needsInstallment && (
                            <div className="text-xs font-semibold text-gray-700">
                                {activeTab === 'non_compliance' ? 'Non-Compliance / Installment' : 'Installment'}
                                <CustomSelect
                                    value={selectedPaymentKey}
                                    onChange={setSelectedPaymentKey}
                                    options={(selectedSource?.payments || []).map((payment) => ({
                                        value: getPaymentKey(payment),
                                        label: `Month ${payment.installment} · OR ${payment.payment?.orReceipt || '—'}`,
                                    }))}
                                    placeholder="ជ្រើសរើស Installment"
                                    disabled={!selectedSource || isSaving}
                                    ariaLabel="Installment"
                                    className="mt-1"
                                />
                            </div>
                        )}

                        {activeTab === 'renewal' && (
                            <label className="text-xs font-semibold text-gray-700">
                                ប្រាក់ចេញកុងត្រាថ្មី
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={newContractAmount}
                                    onChange={(event) => setNewContractAmount(event.target.value)}
                                    disabled={isSaving}
                                    className={`${inputClass} mt-1`}
                                />
                            </label>
                        )}
                    </div>

                    {selectedAmounts && (
                        <div className="mt-4 grid gap-3 rounded-md bg-slate-50 p-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
                            {needsInstallment && (
                                <>
                                    <p><span className="text-gray-500">OR.Receipt: </span><strong>{selectedPayment?.payment?.orReceipt || '—'}</strong></p>
                                    <p><span className="text-gray-500">Installment: </span><strong>{selectedPayment?.installment || '—'}</strong></p>
                                </>
                            )}
                            <p><span className="text-gray-500">ប្រាក់ដើម: </span><strong>{formatMoney(selectedAmounts.principal)}</strong></p>
                            <p><span className="text-gray-500">ការប្រាក់: </span><strong>{formatMoney(selectedAmounts.interest)}</strong></p>
                            <p><span className="text-gray-500">ពិន័យយឺត: </span><strong>{formatMoney(selectedAmounts.latePenalty)}</strong></p>
                            <p><span className="text-gray-500">សរុប: </span><strong>{formatMoney(selectedAmounts.total)}</strong></p>
                        </div>
                    )}

                    {activeTab === 'renewal' && selectedSource && (
                        <p className="mt-3 text-sm text-blue-900">
                            New contract cash: <strong>{formatMoney(newContractAmount)}</strong>
                        </p>
                    )}

                    {formError && <p role="alert" className="mt-3 text-sm text-red-600">{formError}</p>}
                    <div className="mt-5 flex justify-end gap-2 border-t border-gray-100 pt-4">
                        <button
                            type="button"
                            onClick={closeCreateForm}
                            disabled={isSaving}
                            className="rounded-md border border-gray-300 px-5 py-2 text-sm font-semibold text-gray-700 transition hover:bg-gray-50 disabled:opacity-50"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={isSaving || !canPerform('create')}
                            className="rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {isSaving ? 'កំពុងរក្សាទុក...' : 'Submit'}
                        </button>
                    </div>
                </form>
                    </section>
                </div>
            )}
        </main>
    );
}
