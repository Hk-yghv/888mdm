import { useEffect, useMemo, useState } from 'react';
import { FaCopy, FaEdit, FaFileAlt, FaTrashAlt } from 'react-icons/fa';
import { SubpageAccessDenied, usePageActionPermissions, useSubpageTabs } from '../../utils/pageTabPermissions';
import useContractList from '../contract/hooks/useContractList';
import {
    createDailyReport,
    deleteDailyReport,
    listDailyReports,
    updateDailyReport,
} from '../../services/dailyReports';
import { getDailyReportCombinedAmount, sumDailyReportEntries } from '../../utils/dailyReportMetrics';
import {
    buildLostUnlostDailyReportText,
    getDailyReportAutofill,
    getLostUnlostReportPeriodAmounts,
    getReportMonthToDateRange,
} from './dailyReportAutofill';
import {
    filterLostUnlostRows,
    getLostUnlostRows,
    summarizeLostUnlostRows,
} from '../Report/lostUnlostReportUtils';
import DateFilterDropdown from '../components/DateFilterDropdown';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import Route from '../../routes/Routes.json';

const ROUTE = Route.dataManagement.reportDaily;
const TABS = [
    { id: 'stock', label: 'Stock Report' },
    { id: 'redeem', label: 'Redeem Report' },
    { id: 'lostUnlost', label: 'Lost & Unlost' },
];
const KHMER_MONTHS = [
    'មករា', 'កុម្ភៈ', 'មីនា', 'មេសា', 'ឧសភា', 'មិថុនា',
    'កក្កដា', 'សីហា', 'កញ្ញា', 'តុលា', 'វិច្ឆិកា', 'ធ្នូ',
];
const FORM_INPUT_CLASS = 'mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-gray-100';
const AUTOFILL_TABS = new Set(['stock', 'redeem', 'lostUnlost']);

const REPORT_GROUPS = {
    stock: [
        {
            title: 'ភ្ញៀវស្នើរដាក់ឡើងវិញ',
            countKey: 'renewalCustomerCount',
            amountKey: 'renewalAmount',
            amountLabel: 'ទឹកប្រាក់បញ្ចាំ',
            reportHeading: 'ភ្ញៀវស្នើរដាក់ឡើងវិញ ៖ System Phone',
        },
        {
            title: 'ភ្ញៀវដាក់ថ្មី',
            countKey: 'newCustomerCount',
            amountKey: 'newAmount',
            amountLabel: 'ទឹកប្រាក់បញ្ចាំ',
            reportHeading: 'ភ្ញៀវដាក់ថ្មី ៖ System Phone',
        },
    ],
    redeem: [
        {
            title: 'អតិថិជនលោះនិងបង់ផ្ដាច់',
            countKey: 'payoffCustomerCount',
            amountKey: 'payoffPrincipalAmount',
            amountLabel: 'ទឹកប្រាក់បង់ដើមសរុប',
            reportHeading: 'អតិថិជនលោះនិងបង់ផ្ដាច់',
        },
        {
            title: 'អតិថិជនបង់ដើម',
            countKey: 'principalPaymentCustomerCount',
            amountKey: 'principalPaymentAmount',
            amountLabel: 'ទឹកប្រាក់បង់ដើមសរុប',
            reportHeading: 'អតិថិជនបង់ដើម៖ System Phone',
        },
    ],
    lostUnlost: [
        {
            title: 'ភ្ញៀវត្រូវ Lost Device (ចាក់សោរទូរស័ព្ទ)',
            countKey: 'lostCustomerCount',
            amountKey: 'lostAmount',
            amountLabel: 'ទឹកប្រាក់សរុប',
            reportHeading: 'សរុបភ្ញៀវត្រូវ Lost Device',
        },
        {
            title: 'ភ្ញៀវត្រូវ Unlost Device (ដោះការចាក់សោរទូរស័ព្ទ)',
            countKey: 'unlostCustomerCount',
            amountKey: 'unlostAmount',
            amountLabel: 'ទឹកប្រាក់សរុប',
            reportHeading: 'សរុបភ្ញៀវត្រូវ Unlost Device',
        },
    ],
};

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
    if (!(value instanceof Date) || !Number.isFinite(value.getTime())) return '';
    const year = value.getFullYear();
    const month = String(value.getMonth() + 1).padStart(2, '0');
    const day = String(value.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

function formatKhmerDate(value) {
    const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return '—';
    const [, year, month, day] = match;
    return `${Number(day)}-${KHMER_MONTHS[Number(month) - 1]}-${year}`;
}

function formatPeriod(fromDate, toDate) {
    const from = String(fromDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const to = String(toDate || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!from || !to) return `${formatKhmerDate(fromDate)} - ${formatKhmerDate(toDate)}`;
    if (fromDate === toDate) return formatKhmerDate(fromDate);
    if (from[1] === to[1] && from[2] === to[2]) {
        return `${Number(from[3])}-${Number(to[3])} ${KHMER_MONTHS[Number(from[2]) - 1]}-${from[1]}`;
    }
    return `${formatKhmerDate(fromDate)} - ${formatKhmerDate(toDate)}`;
}

function formatMoney(value) {
    const amount = Number(value || 0);
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatCount(value) {
    return Number(value || 0).toLocaleString('en-US');
}

function createEmptyForm(type, date = getToday()) {
    return {
        date,
        ...REPORT_GROUPS[type].reduce((values, group) => {
            values[group.countKey] = 0;
            if (group.amountKey) values[group.amountKey] = 0;
            return values;
        }, {}),
    };
}

function buildReportText(type, entries, totals, dateRange, periodTotals = totals) {
    const groups = REPORT_GROUPS[type];
    const reportDate = entries[0]?.date || dateRange.toDate;
    const period = formatPeriod(dateRange.fromDate, dateRange.toDate);

    if (type === 'lostUnlost') {
        return buildLostUnlostDailyReportText(
            entries[0],
            periodTotals.dailyRows,
            period,
            periodTotals.amounts,
        );
    }

    if (type === 'stock') {
        return [
            'Dear CEO:',
            'Stock Report (MDM):',
            formatKhmerDate(reportDate),
            '',
            `1.${groups[0].reportHeading}`,
            `-ចំនួនអតិថិជន = ${formatCount(totals.renewalCustomerCount)} នាក់`,
            `-ទឹកប្រាក់បញ្ចាំ = ${formatMoney(totals.renewalAmount)}`,
            '',
            `2.${groups[1].reportHeading}`,
            `-ចំនួនអតិថិជន = ${formatCount(totals.newCustomerCount)} នាក់`,
            `-ទឹកប្រាក់បញ្ចាំ = ${formatMoney(totals.newAmount)}`,
            '',
            `Total ដាក់បញ្ចាំថ្មី (${period}) = ${formatMoney(periodTotals.newAmount)}`,
            `Total ស្នើរដាក់ឡើងវិញ (${period}) = ${formatMoney(periodTotals.renewalAmount)}`,
            `Grand Total (${period}) = ${formatMoney(getDailyReportCombinedAmount(type, periodTotals))}`,
        ].join('\n');
    }

    const combinedPrincipal = getDailyReportCombinedAmount(type, periodTotals);
    const periodType = dateRange.fromDate === dateRange.toDate ? 'ក្នុងថ្ងៃ' : 'ក្នុងខែ';
    return [
        'Dear CEO:',
        'Redeem Report (MDM)',
        formatKhmerDate(reportDate),
        '',
        `*${groups[0].reportHeading}`,
        `-ចំនួនអតិថិជន = ${formatCount(totals.payoffCustomerCount)} នាក់`,
        `-ទឹកប្រាក់បង់ដើមសរុប = ${formatMoney(totals.payoffPrincipalAmount)}`,
        '',
        `*${groups[1].reportHeading}`,
        `-ចំនួនអតិថិជន = ${formatCount(totals.principalPaymentCustomerCount)} នាក់`,
        `-ទឹកប្រាក់បង់ដើមសរុប = ${formatMoney(totals.principalPaymentAmount)}`,
        '',
        `**ទឹកប្រាក់លោះ បង់ផ្ដាច់ និងទម្លាក់ដើមសរុប${periodType} (${period}) = ${formatMoney(combinedPrincipal)}`,
    ].join('\n');
}

export default function ReportDaily() {
    const { activeTab, setActiveTab, visibleTabs } = useSubpageTabs(ROUTE, TABS, 'stock');
    const canPerform = usePageActionPermissions(ROUTE, activeTab);
    const [dateFilters, setDateFilters] = useState(() => Object.fromEntries(
        TABS.map((tab) => [tab.id, getCurrentMonthRange()]),
    ));
    const [entries, setEntries] = useState([]);
    const [entriesLoading, setEntriesLoading] = useState(false);
    const [entriesError, setEntriesError] = useState('');
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [reportDates, setReportDates] = useState([]);
    const [reportDatesLoading, setReportDatesLoading] = useState(true);
    const [reportDatesError, setReportDatesError] = useState('');
    const [formData, setFormData] = useState(() => createEmptyForm('stock'));
    const [editingEntry, setEditingEntry] = useState(null);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [deletingId, setDeletingId] = useState('');
    const [formError, setFormError] = useState('');
    const [successMessage, setSuccessMessage] = useState('');
    const [isReportOpen, setIsReportOpen] = useState(false);
    const [reportEntry, setReportEntry] = useState(null);
    const [reportPeriodEntries, setReportPeriodEntries] = useState([]);
    const [reportPeriodLoading, setReportPeriodLoading] = useState(false);
    const [reportPeriodError, setReportPeriodError] = useState('');
    const [copyMessage, setCopyMessage] = useState('');
    const [autofillError, setAutofillError] = useState('');
    const {
        contracts: sourceContracts,
        loading: sourceLoading,
        error: sourceError,
        refresh: refreshSourceContracts,
    } = useContractList('all', undefined, true);

    const dateFilter = dateFilters[activeTab] || getCurrentMonthRange();
    const today = getToday();
    const groups = REPORT_GROUPS[activeTab] || [];
    const reportDateSet = useMemo(() => new Set(reportDates), [reportDates]);
    const fields = useMemo(() => groups.flatMap((group) => [
        { key: group.countKey, label: `${group.title} · ចំនួនអតិថិជន`, kind: 'count' },
        ...(group.amountKey
            ? [{ key: group.amountKey, label: `${group.title} · ${group.amountLabel}`, kind: 'amount' }]
            : []),
    ]), [groups]);
    const totals = useMemo(() => sumDailyReportEntries(entries, groups), [entries, groups]);
    const lostUnlostRows = useMemo(() => getLostUnlostRows(sourceContracts), [sourceContracts]);
    const reportText = useMemo(() => {
        if (!activeTab || !reportEntry || reportPeriodLoading || reportPeriodError) return '';
        const reportPeriod = getReportMonthToDateRange(reportEntry.date);
        const reportTotals = sumDailyReportEntries([reportEntry], groups);
        const monthToDateTotals = sumDailyReportEntries(reportPeriodEntries, groups);
        const periodTotals = activeTab === 'lostUnlost'
            ? {
                dailyRows: filterLostUnlostRows(lostUnlostRows, {
                    fromDate: reportEntry.date,
                    toDate: reportEntry.date,
                }),
                amounts: {
                    ...summarizeLostUnlostRows(filterLostUnlostRows(
                        lostUnlostRows,
                        reportPeriod,
                    )),
                    ...getLostUnlostReportPeriodAmounts(reportPeriodEntries, sourceContracts),
                    lostCount: monthToDateTotals.lostCustomerCount,
                    unlostCount: monthToDateTotals.unlostCustomerCount,
                },
            }
            : monthToDateTotals;
        return buildReportText(activeTab, [reportEntry], reportTotals, reportPeriod, periodTotals);
    }, [
        activeTab,
        groups,
        lostUnlostRows,
        reportEntry,
        reportPeriodEntries,
        reportPeriodError,
        reportPeriodLoading,
        sourceContracts,
    ]);

    useEffect(() => {
        if (!activeTab) return undefined;
        let isCurrent = true;
        setEntriesLoading(true);
        setEntriesError('');
        listDailyReports(activeTab, dateFilter)
            .then((result) => {
                if (isCurrent) setEntries(result);
            })
            .catch((error) => {
                if (isCurrent) setEntriesError(error.message || 'Could not load Daily Reports');
            })
            .finally(() => {
                if (isCurrent) setEntriesLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [activeTab, dateFilter.fromDate, dateFilter.toDate, refreshVersion]);

    useEffect(() => {
        if (!activeTab) return undefined;
        let isCurrent = true;
        setReportDatesLoading(true);
        setReportDatesError('');
        listDailyReports(activeTab)
            .then((result) => {
                if (isCurrent) setReportDates(result.map((entry) => entry.date));
            })
            .catch((error) => {
                if (isCurrent) setReportDatesError(error.message || 'Could not load Daily Report dates');
            })
            .finally(() => {
                if (isCurrent) setReportDatesLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [activeTab, refreshVersion]);

    useEffect(() => {
        const handleBrandChange = () => {
            setRefreshVersion((version) => version + 1);
            refreshSourceContracts();
        };
        window.addEventListener('active-brand-changed', handleBrandChange);
        return () => window.removeEventListener('active-brand-changed', handleBrandChange);
    }, [refreshSourceContracts]);

    useEffect(() => {
        if (!isFormOpen || editingEntry || !AUTOFILL_TABS.has(activeTab) || !formData.date || sourceLoading) return;
        if (sourceError) {
            setAutofillError(`Could not load report data for automatic entry: ${sourceError}`);
            return;
        }
        setFormData((current) => ({
            ...current,
            ...getDailyReportAutofill(activeTab, current.date, sourceContracts),
        }));
        setAutofillError('');
    }, [
        activeTab,
        editingEntry,
        formData.date,
        isFormOpen,
        sourceContracts,
        sourceError,
        sourceLoading,
    ]);

    useEffect(() => {
        if (!isFormOpen && !isReportOpen) return undefined;
        const handleKeyDown = (event) => {
            if (event.key === 'Escape' && !isSaving) {
                setIsFormOpen(false);
                setIsReportOpen(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isFormOpen, isReportOpen, isSaving]);

    useEffect(() => {
        if (!isReportOpen || !reportEntry) return undefined;
        let isCurrent = true;
        setReportPeriodLoading(true);
        setReportPeriodError('');
        listDailyReports(activeTab, getReportMonthToDateRange(reportEntry.date))
            .then((result) => {
                if (isCurrent) setReportPeriodEntries(result);
            })
            .catch((error) => {
                if (isCurrent) setReportPeriodError(error.message || 'Could not load month-to-date Daily Reports');
            })
            .finally(() => {
                if (isCurrent) setReportPeriodLoading(false);
            });
        return () => {
            isCurrent = false;
        };
    }, [activeTab, isReportOpen, reportEntry]);

    const handleDateFilter = ({ start, end }) => {
        setDateFilters((current) => ({
            ...current,
            [activeTab]: {
                fromDate: toIsoDate(start),
                toDate: toIsoDate(end || start),
            },
        }));
    };

    const openCreateForm = () => {
        setEditingEntry(null);
        setFormData(createEmptyForm(activeTab));
        setFormError('');
        setAutofillError('');
        setIsFormOpen(true);
        if (AUTOFILL_TABS.has(activeTab)) refreshSourceContracts();
    };

    const openEditForm = (entry) => {
        setEditingEntry(entry);
        setFormData({
            date: entry.date,
            ...fields.reduce((values, { key }) => ({ ...values, [key]: entry[key] ?? 0 }), {}),
        });
        setFormError('');
        setAutofillError('');
        setIsFormOpen(true);
    };

    const openReport = (entry) => {
        setReportEntry(entry);
        setReportPeriodEntries([]);
        setReportPeriodLoading(true);
        setReportPeriodError('');
        setCopyMessage('');
        setIsReportOpen(true);
    };

    const handleSubmit = async (event) => {
        event.preventDefault();
        if (!formData.date) {
            setFormError('សូមបញ្ចូល Report Date។');
            return;
        }
        if (reportDatesLoading || reportDatesError) {
            setFormError(reportDatesError || 'កំពុងផ្ទុកកាលបរិច្ឆេទ Report សូមរង់ចាំបន្តិច។');
            return;
        }
        if (reportDateSet.has(formData.date) && formData.date !== editingEntry?.date) {
            setFormError('ថ្ងៃនេះមាន Report រួចហើយ។ សូមជ្រើសរើសថ្ងៃផ្សេង។');
            return;
        }
        setIsSaving(true);
        setFormError('');
        setSuccessMessage('');
        const values = {
            type: activeTab,
            date: formData.date,
            ...fields.reduce((result, { key }) => ({ ...result, [key]: Number(formData[key]) }), {}),
        };
        try {
            if (editingEntry) await updateDailyReport(editingEntry._id, values);
            else await createDailyReport(values);
            setIsFormOpen(false);
            setSuccessMessage(editingEntry ? 'បានកែប្រែ Report ដោយជោគជ័យ។' : 'បានបង្កើត Report ដោយជោគជ័យ។');
            setRefreshVersion((version) => version + 1);
        } catch (error) {
            setFormError(error.message || 'Could not save Daily Report');
        } finally {
            setIsSaving(false);
        }
    };

    const handleDelete = async (entry) => {
        if (!window.confirm(`តើអ្នកពិតជាចង់លុប Report ថ្ងៃ ${formatKhmerDate(entry.date)} មែនទេ?`)) return;
        setDeletingId(entry._id);
        setEntriesError('');
        setSuccessMessage('');
        try {
            await deleteDailyReport(entry._id, activeTab);
            setSuccessMessage('បានលុប Report ដោយជោគជ័យ។');
            setRefreshVersion((version) => version + 1);
        } catch (error) {
            setEntriesError(error.message || 'Could not delete Daily Report');
        } finally {
            setDeletingId('');
        }
    };

    const copyReport = async () => {
        setCopyMessage('');
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is not available');
            await navigator.clipboard.writeText(reportText);
            setCopyMessage('បានចម្លង Report ទៅ Clipboard រួចរាល់។');
        } catch (error) {
            setCopyMessage(`មិនអាចចម្លង Report បានទេ៖ ${error.message}`);
        }
    };

    if (!activeTab) return <SubpageAccessDenied />;

    const reportDateRange = {
        start: parseIsoDate(dateFilter.fromDate),
        end: parseIsoDate(dateFilter.toDate),
    };
    const columnCount = 2 + groups.reduce((count, group) => count + (group.amountKey ? 2 : 1), 0);

    return (
        <main className="relative flex h-[calc(100vh-52px)] min-w-0 flex-1 flex-col overflow-hidden bg-gray-50 p-6">
            <header className="flex shrink-0 items-center justify-between gap-4">
                <h1 className="text-2xl font-bold leading-tight text-gray-800">Report Daily</h1>
                <div className="flex shrink-0 gap-2">
                    {canPerform('create') && (
                        <button
                            type="button"
                            onClick={openCreateForm}
                            className="rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800"
                        >
                            Create
                        </button>
                    )}
                </div>
            </header>
            {successMessage && <p role="status" className="mt-3 shrink-0 text-sm text-emerald-700">{successMessage}</p>}
            {activeTab === 'lostUnlost' && sourceLoading && (
                <p role="status" className="mt-3 shrink-0 text-sm text-blue-700">កំពុងផ្ទុកទិន្នន័យ Lost &amp; Unlost...</p>
            )}
            {activeTab === 'lostUnlost' && sourceError && (
                <p role="alert" className="mt-3 shrink-0 text-sm text-red-600">
                    មិនអាចផ្ទុកទិន្នន័យ Lost &amp; Unlost ដើម្បីបង្កើត Report បានទេ៖ {sourceError}
                </p>
            )}

            <nav aria-label="Daily Report pages" className="mt-4 flex w-full max-w-full min-w-0 shrink-0 gap-2 overflow-x-auto overscroll-x-contain border-b border-gray-200 touch-pan-x">
                {visibleTabs.map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        aria-current={activeTab === tab.id ? 'page' : undefined}
                        className={`shrink-0 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition ${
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
                    initialRange={reportDateRange}
                    onFilter={handleDateFilter}
                />
            </div>

            <div className="mt-4 min-h-0 flex-1 overflow-auto">
                <section className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
                    <div className="border-b border-gray-200 px-4 py-3">
                        <h2 className="font-semibold text-gray-800">{TABS.find((tab) => tab.id === activeTab)?.label}</h2>
                    </div>
                    {entriesError ? (
                        <p role="alert" className="p-5 text-sm text-red-600">{entriesError}</p>
                    ) : (
                        <table className="min-w-full whitespace-nowrap text-left text-xs">
                            <thead className="bg-slate-50 text-slate-700">
                                <tr className="uppercase tracking-wide">
                                    <th rowSpan={2} className="px-3 py-2 border">Report Date</th>
                                    {groups.map((group) => (
                                        <th key={group.countKey} colSpan={group.amountKey ? 2 : 1} className="px-3 py-2 text-center border">{group.title}</th>
                                    ))}
                                    <th rowSpan={2} className="px-3 py-2 text-center border">Actions</th>
                                </tr>
                                <tr>
                                    {groups.flatMap((group) => [
                                        <th key={`${group.countKey}-count`} className="px-3 py-2 text-center border">ចំនួនអតិថិជន</th>,
                                        ...(group.amountKey
                                            ? [<th key={`${group.amountKey}-amount`} className="px-3 py-2 text-center border">
                                                {group.amountLabel}
                                            </th>]
                                            : []),
                                    ])}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-gray-800">
                                {entriesLoading ? (
                                    <tr><td colSpan={columnCount} className="p-6 text-center text-gray-500 border">កំពុងផ្ទុកទិន្នន័យ...</td></tr>
                                ) : entries.length === 0 ? (
                                    <tr><td colSpan={columnCount} className="p-6 text-center text-gray-500 border">មិនទាន់មានទិន្នន័យទេ។</td></tr>
                                ) : entries.map((entry) => (
                                    <tr key={entry._id}>
                                        <td className="px-3 py-2 border">{formatKhmerDate(entry.date)}</td>
                                        {groups.map((group) => (
                                            <DailyReportGroupCells
                                                key={group.countKey}
                                                group={group}
                                                entry={entry}
                                            />
                                        ))}
                                        <td className="px-3 py-2 border">
                                            <div className="flex justify-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => openReport(entry)}
                                                    disabled={activeTab === 'lostUnlost' && (sourceLoading || Boolean(sourceError))}
                                                    className="inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                                                    aria-label={`Report ${formatKhmerDate(entry.date)}`}
                                                >
                                                    <FaFileAlt aria-hidden="true" />
                                                    <span>Report</span>
                                                </button>
                                                {canPerform('edit') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditForm(entry)}
                                                        className="rounded p-1.5 text-blue-700 hover:bg-blue-50"
                                                        aria-label={`Edit report ${formatKhmerDate(entry.date)}`}
                                                    >
                                                        <FaEdit aria-hidden="true" />
                                                    </button>
                                                )}
                                                {canPerform('delete') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(entry)}
                                                        disabled={deletingId === entry._id}
                                                        className="rounded p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-50"
                                                        aria-label={`Delete report ${formatKhmerDate(entry.date)}`}
                                                    >
                                                        <FaTrashAlt aria-hidden="true" />
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                            {!entriesLoading && !entriesError && (
                                <tfoot className="border-t-2 border bg-slate-50 font-semibold text-gray-800">
                                    <tr>
                                        <td className="px-3 py-2 border">សរុប</td>
                                        {groups.map((group) => (
                                            <DailyReportGroupCells
                                                key={group.countKey}
                                                group={group}
                                                entry={totals}
                                            />
                                        ))}
                                        <td className="px-3 py-2 border" />
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    )}
                </section>
            </div>

            {isFormOpen && (
                <div
                    className="fixed inset-0 z-[120] flex items-center justify-center bg-gray-900/50 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget && !isSaving) setIsFormOpen(false);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="daily-report-form-title"
                        className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-lg bg-white shadow-2xl"
                    >
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <h2 id="daily-report-form-title" className="text-lg font-bold text-gray-800">
                                {editingEntry ? 'Edit' : 'Create'} · {TABS.find((tab) => tab.id === activeTab)?.label}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsFormOpen(false)}
                                disabled={isSaving}
                                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Close
                            </button>
                        </header>
                        <form onSubmit={handleSubmit} className="p-5">
                            <label className="block text-xs font-semibold text-gray-700">
                                Report Date
                                <CustomDatePicker
                                    value={formData.date}
                                    onChange={(date) => setFormData((current) => ({ ...current, date }))}
                                    valueFormat="iso"
                                    placeholder="DD-MM-YYYY"
                                    ariaLabel="Report Date"
                                    disabled={isSaving || reportDatesLoading || Boolean(reportDatesError)}
                                    isDateDisabled={(date) => date !== editingEntry?.date && reportDateSet.has(date)}
                                    getDateClassName={(date) => (
                                        reportDateSet.has(date)
                                            ? 'border-2 border-emerald-500'
                                            : date < today ? 'border-2 border-red-500' : ''
                                    )}
                                    className="mt-1"
                                />
                            </label>
                            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                                <span className="inline-flex items-center gap-1.5">
                                    <span aria-hidden="true" className="h-3 w-3 rounded border-2 border-emerald-500" />
                                    មាន Report រួចហើយ
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span aria-hidden="true" className="h-3 w-3 rounded border-2 border-red-500" />
                                    ថ្ងៃអតីតកាល មិនទាន់មាន Report
                                </span>
                            </div>
                            {reportDatesLoading && (
                                <p role="status" className="mt-2 text-sm text-blue-700">
                                    កំពុងពិនិត្យកាលបរិច្ឆេទ Report...
                                </p>
                            )}
                            {reportDatesError && (
                                <p role="alert" className="mt-2 text-sm text-red-600">
                                    មិនអាចផ្ទុកកាលបរិច្ឆេទ Report បានទេ៖ {reportDatesError}
                                </p>
                            )}
                            {!editingEntry && AUTOFILL_TABS.has(activeTab) && (
                                <p role={autofillError ? 'alert' : 'status'} className={`mt-3 text-sm ${autofillError ? 'text-amber-700' : 'text-blue-700'}`}>
                                    {autofillError || (sourceLoading
                                        ? 'កំពុងប្រមូលទិន្នន័យតាមកាលបរិច្ឆេទ...'
                                        : 'បានបំពេញទិន្នន័យតាមកាលបរិច្ឆេទរួចរាល់។ អ្នកអាចកែតម្លៃមុនពេលរក្សាទុក។')}
                                </p>
                            )}
                            <div className="mt-4 grid gap-4 md:grid-cols-2">
                                {fields.map(({ key, label, kind }) => (
                                    <label key={key} className="block text-xs font-semibold text-gray-700">
                                        {label}
                                        <input
                                            type="number"
                                            min="0"
                                            step={kind === 'count' ? '1' : '0.01'}
                                            required
                                            value={formData[key] ?? 0}
                                            onChange={(event) => setFormData((current) => ({
                                                ...current,
                                                [key]: event.target.value,
                                            }))}
                                            disabled={isSaving}
                                            className={FORM_INPUT_CLASS}
                                        />
                                    </label>
                                ))}
                            </div>
                            {formError && <p role="alert" className="mt-4 text-sm text-red-600">{formError}</p>}
                            <div className="mt-6 flex justify-end gap-2">
                                <button
                                    type="button"
                                    onClick={() => setIsFormOpen(false)}
                                    disabled={isSaving}
                                    className="rounded-md border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={isSaving || (!editingEntry
                                        && AUTOFILL_TABS.has(activeTab)
                                        && (sourceLoading || Boolean(sourceError)))
                                        || reportDatesLoading
                                        || Boolean(reportDatesError)}
                                    className="rounded-md bg-blue-950 px-5 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                                >
                                    {isSaving ? 'Saving...' : editingEntry ? 'Save Changes' : 'Create'}
                                </button>
                            </div>
                        </form>
                    </section>
                </div>
            )}

            {isReportOpen && (
                <div
                    className="fixed inset-0 z-[130] flex items-center justify-center bg-gray-900/50 p-4"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) setIsReportOpen(false);
                    }}
                >
                    <section
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="daily-report-preview-title"
                        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-lg bg-white shadow-2xl"
                    >
                        <header className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
                            <h2 id="daily-report-preview-title" className="text-lg font-bold text-gray-800">
                                Report Preview · {formatKhmerDate(reportEntry?.date)}
                            </h2>
                            <button
                                type="button"
                                onClick={() => setIsReportOpen(false)}
                                className="rounded-md border border-gray-300 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                            >
                                Close
                            </button>
                        </header>
                        <div className="p-5">
                            {reportPeriodLoading && (
                                <p role="status" className="text-sm text-blue-700">កំពុងប្រមូលទិន្នន័យពីថ្ងៃទី១ ដល់ថ្ងៃ Report...</p>
                            )}
                            {reportPeriodError && (
                                <p role="alert" className="text-sm text-red-600">{reportPeriodError}</p>
                            )}
                            {!reportPeriodLoading && !reportPeriodError && (
                                <pre className="whitespace-pre-wrap rounded-md border border-gray-200 bg-gray-50 p-4 font-sans text-sm leading-7 text-gray-800">
                                    {reportText}
                                </pre>
                            )}
                            {copyMessage && (
                                <p role="status" className="mt-3 text-sm text-blue-700">{copyMessage}</p>
                            )}
                            <div className="mt-4 flex justify-end">
                                <button
                                    type="button"
                                    onClick={copyReport}
                                    disabled={reportPeriodLoading || Boolean(reportPeriodError)}
                                    className="inline-flex items-center gap-2 rounded-md bg-blue-950 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <FaCopy aria-hidden="true" /> Copy Report
                                </button>
                            </div>
                        </div>
                    </section>
                </div>
            )}
        </main>
    );
}

function DailyReportGroupCells({ group, entry }) {
    return (
        <>
            <td className="px-3 py-2 text-center border">{formatCount(entry[group.countKey])}</td>
            {group.amountKey && (
                <td className="px-3 py-2 text-center border">{formatMoney(entry[group.amountKey])}</td>
            )}
        </>
    );
}
