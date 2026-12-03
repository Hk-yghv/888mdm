import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    FaArrowLeft,
    FaArrowTrendUp,
    FaCalendarCheck,
    FaCalendarDays,
    FaChartArea,
    FaChartLine,
    FaCoins,
    FaCreditCard,
    FaFileContract,
    FaLayerGroup,
    FaMobileScreenButton,
    FaPrint,
    FaReceipt,
    FaRotate,
    FaWallet
} from 'react-icons/fa6';
import { getDashboardContracts } from '../../services/dashboard';
import { addDays, buildDashboardMetrics, getCambodiaDate } from '../../utils/dashboardMetrics';
import CustomDatePicker from '../contract/applicent/components/create_contract/CustomDatePicker';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import './Dashboard.css';

const translations = {
    en: {
        dashboard: 'Dashboard',
        description: 'Financial overview of payment schedules and customer payments.',
        refreshed: 'Updated',
        live: 'LIVE DATA',
        offline: 'OFFLINE',
        loading: 'Loading dashboard data...',
        refresh: 'Refresh',
        print: 'Print report',
        totalDisbursed: 'Total Principal',
        totalInterest: 'Scheduled Interest',
        totalScheduled: 'Total Scheduled',
        totalCollected: 'Total Collected',
        outstanding: 'Outstanding Balance',
        lostModeDevices: 'Devices in LostMode',
        currentStatus: 'Current status',
        contracts: 'Contracts',
        payments: 'Payments',
        interestCollected: 'Interest collected',
        penalty: 'Penalty',
        interestOutstanding: 'Interest outstanding',
        collectionRate: 'Collection rate',
        chartTitle: 'Collection & Disbursement Trend',
        chartSubtitle: 'Principal disbursed, confirmed payments, and contract count.',
        disbursed: 'Principal',
        collected: 'Collected',
        customers: 'Contracts',
        contractStatus: 'Contract Pipeline',
        cases: 'contracts',
        application: 'Applicant',
        approval: 'Approval',
        schedule: 'Payment schedule',
        activated: 'Active',
        redeemed: 'Redeemed',
        closed: 'Closed',
        today: 'Today',
        last7Days: '7 days',
        last30Days: '30 days',
        thisMonth: 'This month',
        allTime: 'All time',
        customDate: 'Custom',
        filterDateRange: 'Choose date range',
        from: 'From',
        to: 'To',
        cancel: 'Cancel',
        apply: 'Apply',
        selectDateRange: 'Choose both dates.',
        invalidDateRange: 'The start date must be on or before the end date.',
        noChartData: 'No financial activity in this period.',
        detail: 'Details',
        back: 'Back to dashboard',
        noDetails: 'No records found for this metric and period.',
        no: 'No.',
        customer: 'Customer',
        contract: 'Contract',
        brand: 'Brand / Subbrand',
        date: 'Date',
        type: 'Type',
        amount: 'Amount',
        total: 'Total',
        status: 'Status',
        principalDetail: 'Principal',
        interestDetail: 'Interest',
        scheduledDetail: 'Scheduled repayment',
        collectedDetail: 'Payment received',
        outstandingDetail: 'Balance due',
        paid: 'Paid',
        due: 'Due',
        overdue: 'Overdue',
        note: 'Financial figures use finalized payment schedules. Penalties are estimated from each contract’s daily penalty setting; payments include confirmed transactions only.',
        fetchError: 'Could not load dashboard data'
    },
    km: {
        dashboard: 'ផ្ទាំងព័ត៌មាន',
        description: 'សង្ខេបហិរញ្ញវត្ថុ កាលវិភាគទូទាត់ និងការទូទាត់របស់អតិថិជន។',
        refreshed: 'ធ្វើបច្ចុប្បន្នភាព',
        live: 'ទិន្នន័យផ្ទាល់',
        offline: 'ក្រៅបណ្ដាញ',
        loading: 'កំពុងទាញយកទិន្នន័យ...',
        refresh: 'ទាញយកថ្មី',
        print: 'បោះពុម្ពរបាយការណ៍',
        totalDisbursed: 'ប្រាក់ដើមសរុប',
        totalInterest: 'ការប្រាក់ត្រូវទូទាត់',
        totalScheduled: 'ប្រាក់ត្រូវសងសរុប',
        totalCollected: 'ប្រាក់បានទទួល',
        outstanding: 'សមតុល្យនៅសល់',
        lostModeDevices: 'ឧបករណ៍ដែលកំពុង LostMode',
        currentStatus: 'ស្ថានភាពបច្ចុប្បន្ន',
        contracts: 'កិច្ចសន្យា',
        payments: 'ការទូទាត់',
        interestCollected: 'ការប្រាក់បានទទួល',
        penalty: 'ប្រាក់ពិន័យ',
        interestOutstanding: 'ការប្រាក់នៅសល់',
        collectionRate: 'អត្រាប្រមូលប្រាក់',
        chartTitle: 'និន្នាការបញ្ចេញ និងប្រមូលប្រាក់',
        chartSubtitle: 'ប្រាក់ដើមបានបញ្ចេញ ប្រាក់បានទទួល និងចំនួនកិច្ចសន្យា។',
        disbursed: 'ប្រាក់ដើម',
        collected: 'ប្រាក់បានទទួល',
        customers: 'កិច្ចសន្យា',
        contractStatus: 'ស្ថានភាពកិច្ចសន្យា',
        cases: 'កិច្ចសន្យា',
        application: 'ពាក្យស្នើសុំ',
        approval: 'រង់ចាំអនុម័ត',
        schedule: 'កាលវិភាគទូទាត់',
        activated: 'កំពុងដំណើរការ',
        redeemed: 'បានប្រោសលោះ',
        closed: 'បិទ / បដិសេធ',
        today: 'ថ្ងៃនេះ',
        last7Days: '៧ ថ្ងៃ',
        last30Days: '៣០ ថ្ងៃ',
        thisMonth: 'ខែនេះ',
        allTime: 'ទាំងអស់',
        customDate: 'កំណត់ថ្ងៃ',
        filterDateRange: 'ជ្រើសរើសចន្លោះថ្ងៃ',
        from: 'ចាប់ពី',
        to: 'ដល់',
        cancel: 'បោះបង់',
        apply: 'អនុវត្ត',
        selectDateRange: 'សូមជ្រើសរើសថ្ងៃទាំងពីរ។',
        invalidDateRange: 'ថ្ងៃចាប់ផ្តើមត្រូវតែនៅមុន ឬត្រូវនឹងថ្ងៃបញ្ចប់។',
        noChartData: 'មិនមានសកម្មភាពហិរញ្ញវត្ថុក្នុងរយៈពេលនេះទេ។',
        detail: 'ព័ត៌មានលម្អិត',
        back: 'ត្រឡប់ទៅ Dashboard',
        noDetails: 'រកមិនឃើញទិន្នន័យសម្រាប់សូចនាករនេះទេ។',
        no: 'ល.រ',
        customer: 'អតិថិជន',
        contract: 'កិច្ចសន្យា',
        brand: 'Brand / Subbrand',
        date: 'កាលបរិច្ឆេទ',
        type: 'ប្រភេទ',
        amount: 'ចំនួនប្រាក់',
        total: 'សរុប',
        status: 'ស្ថានភាព',
        principalDetail: 'ប្រាក់ដើម',
        interestDetail: 'ការប្រាក់',
        scheduledDetail: 'ប្រាក់ត្រូវសង',
        collectedDetail: 'ប្រាក់បានទទួល',
        outstandingDetail: 'ប្រាក់នៅសល់',
        paid: 'បានបង់',
        due: 'ត្រូវបង់',
        overdue: 'ហួសកាលកំណត់',
        note: 'ទិន្នន័យហិរញ្ញវត្ថុរាប់តែកិច្ចសន្យាដែលបានបញ្ចប់ Payment Schedule។ ប្រាក់ពិន័យគណនាតាមអត្រាប្រចាំថ្ងៃ ហើយរាប់តែការទូទាត់ដែលបានបញ្ជាក់។',
        fetchError: 'មិនអាចទាញយកទិន្នន័យ Dashboard បានទេ'
    }
};

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
})}`;

const formatNumber = (value) => Number(value || 0).toLocaleString('en-US');

function getRange(mode, month, year, customStart, customEnd, today) {
    if (mode === 'all') return { start: '', end: '', isAll: true };
    if (mode === 'today') return { start: today, end: today, isAll: false };
    if (mode === '7d' || mode === '30d') {
        const days = mode === '7d' ? 6 : 29;
        return { start: addDays(today, -days), end: today, isAll: false };
    }
    if (mode === 'month_select') {
        const start = `${year}-${String(month).padStart(2, '0')}-01`;
        const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
        return { start, end: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`, isAll: false };
    }
    if (mode === 'custom') return { start: customStart, end: customEnd, isAll: false };
    const [currentYear, currentMonth] = today.split('-').map(Number);
    const lastDay = new Date(Date.UTC(currentYear, currentMonth, 0)).getUTCDate();
    return {
        start: `${today.slice(0, 7)}-01`,
        end: `${today.slice(0, 7)}-${String(lastDay).padStart(2, '0')}`,
        isAll: false
    };
}

function formatChartLabel(date, granularity) {
    return granularity === 'month' ? `${date.slice(5, 7)}/${date.slice(2, 4)}` : `${Number(date.slice(8, 10))}/${Number(date.slice(5, 7))}`;
}

function LineChartCanvas({ points, t }) {
    const [hoverIndex, setHoverIndex] = useState(null);
    const width = 800;
    const height = 250;
    const paddingX = 52;
    const paddingY = 28;
    const chartWidth = width - paddingX * 2;
    const chartHeight = height - paddingY * 2;
    const maxAmount = Math.max(0, ...points.flatMap((point) => [point.disbursed, point.collected])) || 100;
    const maxContracts = Math.max(1, ...points.map((point) => point.customers));
    const coordinates = points.map((point, index) => {
        const x = points.length === 1 ? paddingX + chartWidth / 2 : paddingX + index / (points.length - 1) * chartWidth;
        return {
            ...point,
            x,
            yDisbursed: paddingY + chartHeight - point.disbursed / maxAmount * chartHeight,
            yCollected: paddingY + chartHeight - point.collected / maxAmount * chartHeight,
            yCustomers: paddingY + chartHeight - point.customers / maxContracts * chartHeight
        };
    });
    const pathFor = (key) => coordinates
        .map((point, index) => `${index ? 'L' : 'M'} ${point.x.toFixed(1)} ${point[key].toFixed(1)}`)
        .join(' ');
    const labelsStep = Math.max(1, Math.ceil(coordinates.length / 9));

    if (points.length === 0) return <div className="chart-empty">{t('noChartData')}</div>;

    return (
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t('chartTitle')} onMouseLeave={() => setHoverIndex(null)}>
            <defs>
                <linearGradient id="dashboard-disbursed-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.01" />
                </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                const y = paddingY + chartHeight * (1 - ratio);
                return (
                    <g key={ratio}>
                        <line x1={paddingX} y1={y} x2={width - paddingX} y2={y} stroke="#e2e8f0" strokeDasharray="4 4" />
                        <text x={paddingX - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#94a3b8">
                            {formatMoney(maxAmount * ratio)}
                        </text>
                    </g>
                );
            })}
            <path
                d={`${pathFor('yDisbursed')} L ${coordinates[coordinates.length - 1].x} ${paddingY + chartHeight} L ${coordinates[0].x} ${paddingY + chartHeight} Z`}
                fill="url(#dashboard-disbursed-fill)"
            />
            <path d={pathFor('yDisbursed')} fill="none" stroke="#3b82f6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d={pathFor('yCollected')} fill="none" stroke="#10b981" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <path d={pathFor('yCustomers')} fill="none" stroke="#8b5cf6" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" strokeLinejoin="round" />
            {coordinates.map((point, index) => (
                <g key={point.date} onMouseEnter={() => setHoverIndex(index)}>
                    <circle cx={point.x} cy={point.yDisbursed} r={hoverIndex === index ? 5 : 3.5} fill="white" stroke="#3b82f6" strokeWidth="2">
                        <title>{`${point.label} · ${t('disbursed')}: ${formatMoney(point.disbursed)}`}</title>
                    </circle>
                    <circle cx={point.x} cy={point.yCollected} r={hoverIndex === index ? 4.5 : 3} fill="white" stroke="#10b981" strokeWidth="2">
                        <title>{`${point.label} · ${t('collected')}: ${formatMoney(point.collected)}`}</title>
                    </circle>
                    <circle cx={point.x} cy={point.yCustomers} r={hoverIndex === index ? 4 : 2.5} fill="white" stroke="#8b5cf6" strokeWidth="1.5">
                        <title>{`${point.label} · ${t('customers')}: ${point.customers}`}</title>
                    </circle>
                    {(coordinates.length <= 15 || index % labelsStep === 0 || index === coordinates.length - 1) && (
                        <text x={point.x} y={height - 8} textAnchor="middle" fontSize="10" fill="#64748b">{point.label}</text>
                    )}
                </g>
            ))}
            {hoverIndex !== null && coordinates[hoverIndex] && (
                <g transform={`translate(${coordinates[hoverIndex].x > width - 150 ? coordinates[hoverIndex].x - 146 : coordinates[hoverIndex].x + 8}, 8)`}>
                    <rect width="138" height="72" rx="7" fill="#fff" stroke="#e2e8f0" filter="drop-shadow(0 3px 8px rgba(0,0,0,.12))" />
                    <text x="9" y="16" fontSize="10" fontWeight="700" fill="#0f172a">{coordinates[hoverIndex].label}</text>
                    <text x="9" y="33" fontSize="9.5" fill="#2563eb">{t('disbursed')}: {formatMoney(coordinates[hoverIndex].disbursed)}</text>
                    <text x="9" y="49" fontSize="9.5" fill="#059669">{t('collected')}: {formatMoney(coordinates[hoverIndex].collected)}</text>
                    <text x="9" y="65" fontSize="9.5" fill="#7c3aed">{t('customers')}: {coordinates[hoverIndex].customers}</text>
                </g>
            )}
        </svg>
    );
}

function PipelineItem({ label, count, percent, color }) {
    return (
        <div className="pipeline-item">
            <div className="pipeline-labels">
                <span className="pipeline-title"><strong>{label}</strong></span>
                <span className="pipeline-count"><strong>{formatNumber(count)}</strong> ({percent.toFixed(1)}%)</span>
            </div>
            <div className="progress-track" style={{ backgroundColor: 'rgba(100, 116, 139, 0.12)' }}>
                <div className={`progress-fill fill-${color}`} style={{ width: `${Math.min(100, Math.max(percent, count ? 3 : 0))}%` }} />
            </div>
        </div>
    );
}

const Dashboard = () => {
    const lang = localStorage.getItem('mdm_lang') || 'km';
    const t = useCallback((key) => translations[lang]?.[key] || translations.en[key] || key, [lang]);
    const today = useMemo(() => getCambodiaDate(), []);
    const [selectedTimeframe, setSelectedTimeframe] = useState('monthly');
    const [selectedMonth, setSelectedMonth] = useState(Number(today.slice(5, 7)));
    const [selectedYear, setSelectedYear] = useState(Number(today.slice(0, 4)));
    const [customStartDate, setCustomStartDate] = useState('');
    const [customEndDate, setCustomEndDate] = useState('');
    const [customDateError, setCustomDateError] = useState('');
    const [customPopoverOpen, setCustomPopoverOpen] = useState(false);
    const [customPopoverRendered, setCustomPopoverRendered] = useState(false);
    const [customPopoverClosing, setCustomPopoverClosing] = useState(false);
    const [lateFilter, setLateFilter] = useState('all');
    const [selectedMetric, setSelectedMetric] = useState(null);
    const [contracts, setContracts] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [lastSyncTime, setLastSyncTime] = useState('');
    const [refreshKey, setRefreshKey] = useState(0);
    const popoverRef = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setError('');
        getDashboardContracts({ signal: controller.signal })
            .then((result) => {
                setContracts(result);
                setLastSyncTime(new Date().toLocaleTimeString(lang === 'km' ? 'km-KH' : 'en-US', {
                    hour: '2-digit',
                    minute: '2-digit'
                }));
            })
            .catch((requestError) => {
                if (requestError.name !== 'AbortError') {
                    setError(`${t('fetchError')}: ${requestError.message}`);
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false);
            });
        return () => controller.abort();
    }, [refreshKey, t, lang]);

    useEffect(() => {
        if (customPopoverOpen) {
            setCustomPopoverRendered(true);
            setCustomPopoverClosing(false);
        } else if (customPopoverRendered) {
            setCustomPopoverClosing(true);
            const timer = window.setTimeout(() => {
                setCustomPopoverRendered(false);
                setCustomPopoverClosing(false);
            }, 160);
            return () => window.clearTimeout(timer);
        }
        return undefined;
    }, [customPopoverOpen, customPopoverRendered]);

    useEffect(() => {
        if (!customPopoverOpen) return undefined;
        const closeOnOutsideClick = (event) => {
            if (!popoverRef.current?.contains(event.target)) setCustomPopoverOpen(false);
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') setCustomPopoverOpen(false);
        };
        document.addEventListener('mousedown', closeOnOutsideClick);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('mousedown', closeOnOutsideClick);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, [customPopoverOpen]);

    const dateRange = useMemo(
        () => getRange(selectedTimeframe, selectedMonth, selectedYear, customStartDate, customEndDate, today),
        [selectedTimeframe, selectedMonth, selectedYear, customStartDate, customEndDate, today]
    );
    const metrics = useMemo(
        () => buildDashboardMetrics(contracts || [], dateRange, today),
        [contracts, dateRange, today]
    );
    const monthNames = useMemo(() => Array.from({ length: 12 }, (_, index) => (
        new Intl.DateTimeFormat(lang, { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, index, 1)))
    )), [lang]);
    const timeframeLabel = useMemo(() => {
        if (selectedTimeframe === 'all') return t('allTime');
        if (selectedTimeframe === 'today') return `${t('today')} · ${today}`;
        if (selectedTimeframe === '7d') return `${dateRange.start} — ${dateRange.end}`;
        if (selectedTimeframe === '30d') return `${dateRange.start} — ${dateRange.end}`;
        if (selectedTimeframe === 'month_select') return `${monthNames[selectedMonth - 1]} ${selectedYear}`;
        if (selectedTimeframe === 'custom' && customStartDate && customEndDate) return `${customStartDate} — ${customEndDate}`;
        return `${monthNames[Number(today.slice(5, 7)) - 1]} ${today.slice(0, 4)}`;
    }, [selectedTimeframe, today, dateRange, monthNames, selectedMonth, selectedYear, customStartDate, customEndDate, t]);

    const dateFilterOptions = [
        { key: 'today', label: t('today') },
        { key: '7d', label: t('last7Days') },
        { key: '30d', label: t('last30Days') },
        { key: 'monthly', label: t('thisMonth') },
        { key: 'all', label: t('allTime') },
        { key: 'custom', label: t('customDate') }
    ];
    const summary = metrics.summary;
    const kpiCards = [
        { id: 'principal', label: t('totalDisbursed'), value: summary.principal, footerLabel: t('contracts'), footerValue: formatNumber(summary.contractCount), icon: FaCreditCard, color: 'blue' },
        { id: 'interest', label: t('totalInterest'), value: summary.interest, footerLabel: t('interestCollected'), footerValue: formatMoney(summary.interestCollected), icon: FaArrowTrendUp, color: 'green' },
        { id: 'totalScheduled', label: t('totalScheduled'), value: summary.totalScheduled, footerLabel: t('penalty'), footerValue: formatMoney(summary.scheduledPenalty), icon: FaReceipt, color: 'purple' },
        { id: 'collected', label: t('totalCollected'), value: summary.collected, footerLabel: t('payments'), footerValue: formatNumber(summary.paymentCount), icon: FaCoins, color: 'blue' },
        { id: 'outstanding', label: t('outstanding'), value: summary.outstanding, footerLabel: t('interestOutstanding'), footerValue: formatMoney(summary.interestOutstanding), icon: FaWallet, color: 'orange' }
    ];
    const selectedCard = kpiCards.find((card) => card.id === selectedMetric);
    const chartPoints = metrics.chart.map((point) => ({ ...point, label: formatChartLabel(point.date, metrics.granularity) }));

    const applyDatePreset = (days) => {
        setCustomStartDate(addDays(today, -(days - 1)));
        setCustomEndDate(today);
        setCustomDateError('');
        setSelectedTimeframe('custom');
        setCustomPopoverOpen(false);
    };

    const applyMonthPreset = (month, year) => {
        setSelectedMonth(Number(month));
        setSelectedYear(Number(year));
        setSelectedTimeframe('month_select');
        setCustomDateError('');
        setCustomPopoverOpen(false);
    };

    const applyCustomRange = () => {
        if (!customStartDate || !customEndDate) {
            setCustomDateError(t('selectDateRange'));
            return;
        }
        if (customStartDate > customEndDate) {
            setCustomDateError(t('invalidDateRange'));
            return;
        }
        setCustomDateError('');
        setSelectedTimeframe('custom');
        setCustomPopoverOpen(false);
    };

    const detailRows = selectedMetric ? metrics.detailRows[selectedMetric] || [] : [];
    const detailLabelByMetric = {
        principal: t('principalDetail'),
        interest: t('interestDetail'),
        totalScheduled: t('scheduledDetail'),
        collected: t('collectedDetail'),
        outstanding: t('outstandingDetail')
    };
    const getDetailAmount = (row) => {
        if (selectedMetric === 'principal') return row.principal;
        if (selectedMetric === 'interest') return row.interest;
        if (selectedMetric === 'totalScheduled') return row.totalDue;
        if (selectedMetric === 'collected') return row.amount;
        return row.remaining;
    };
    const getDetailType = (row) => {
        if (selectedMetric === 'collected') {
            if (row.kind === 'payoff') return 'Paid off';
            if (row.kind === 'penalty') return t('penalty');
        }
        return detailLabelByMetric[selectedMetric];
    };
    const collectedTotals = useMemo(() => {
        if (selectedMetric !== 'collected') return { principal: 0, interest: 0, amount: 0 };
        return detailRows.reduce((acc, row) => ({
            principal: acc.principal + Number(row.principal || 0),
            interest: acc.interest + Number(row.interest || 0),
            amount: acc.amount + Number(row.amount || 0),
        }), { principal: 0, interest: 0, amount: 0 });
    }, [selectedMetric, detailRows]);
    const getDetailDate = (row) => row.finalizedAt || row.date || row.dueDate || '—';
    const getDetailStatus = (row) => {
        if (selectedMetric === 'collected') return t('paid');
        return row.status === 'overdue' ? t('overdue') : row.status === 'paid' ? t('paid') : t('due');
    };

    return (
        <main className="dashboard-root">
            <div className="dashboard-content">
                <header className="executive-header">
                    <div className="top-ticker-row">
                        <div className="brand-title">
                            <span className="brand-badge-icon"><FaLayerGroup /></span>
                            <h1>SYSTEM MDM</h1>
                        </div>
                        <div className="system-status-chip">
                            <span className="status-live-indicator">
                                <span className="live-status-dot" />
                                <span className="status-text">{contracts && !error ? t('live') : loading ? t('loading') : t('offline')}</span>
                            </span>
                            {lastSyncTime && <><span className="status-divider">·</span><span className="sync-time-box">{t('refreshed')}: {lastSyncTime}</span></>}
                        </div>
                    </div>

                    <div className="header-main-bar">
                        <div className="header-info-col">
                            <div className="title-with-badge">
                                <span className="header-icon-box"><FaChartLine /></span>
                                <div className="title-text-group"><h2>{t('dashboard')}</h2><span className="live-badge"><span className="pulse-dot" />{t('live')}</span></div>
                            </div>
                            <div className="header-desc-row">
                                <p className="header-desc">{t('description')}</p>
                                <span className="desc-timeframe-tag"><FaCalendarCheck />{timeframeLabel}</span>
                            </div>
                        </div>
                        <div className="header-actions dashboard-no-print">
                            <button type="button" className={`btn-action btn-reload ${loading ? 'reloading' : ''}`} onClick={() => setRefreshKey((key) => key + 1)} disabled={loading}>
                                <FaRotate />{t('refresh')}
                            </button>
                            <button type="button" className="btn-action btn-print" onClick={() => window.print()}><FaPrint />{t('print')}</button>
                        </div>
                    </div>
                </header>

                {error && <div role="alert" className="dashboard-alert">{error}</div>}
                {loading && <div role="status" className="dashboard-loading">{t('loading')}</div>}

                {selectedCard ? (
                    <section className="detail-card">
                        <button type="button" className="detail-back dashboard-no-print" onClick={() => setSelectedMetric(null)}>
                            <FaArrowLeft />{t('back')}
                        </button>
                        <div className="c-head-row">
                            <div className="c-title-box">
                                <div className="title-icon-line"><span className="mini-icon orange-icon"><FaFileContract /></span><h3>{t('detail')}: {selectedCard.label}</h3></div>
                                <span className="c-subtitle">{t('cases')}: {formatNumber(detailRows.length)}</span>
                            </div>
                            <strong className="card-value">{formatMoney(selectedCard.value)}</strong>
                        </div>
                        <div className="detail-range"><span>{timeframeLabel}</span><span>{detailLabelByMetric[selectedMetric]}</span></div>
                        {detailRows.length === 0 ? (
                            <div className="empty-table-cell">{t('noDetails')}</div>
                        ) : (
                            <div className="table-responsive">
                                <table className="analytics-table">
                                    <thead>
                                        <tr>
                                            <th>{t('no')}</th>
                                            <th>{t('contract')}</th>
                                            <th>{t('customer')}</th>
                                            <th>{t('brand')}</th>
                                            <th>{t('date')}</th>
                                            <th>{t('type')}</th>
                                            {selectedMetric === 'collected' ? (
                                                <>
                                                    <th className="num">{t('principalDetail')}</th>
                                                    <th className="num">{t('interestDetail')}</th>
                                                    <th className="num">{t('total')}</th>
                                                </>
                                            ) : (
                                                <th className="num">{t('amount')}</th>
                                            )}
                                            <th>{t('status')}</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {detailRows.map((row, index) => (
                                            <tr key={row.id || `${row.contractNumber}-${index}`}>
                                                <td>{detailRows.length - index}</td>
                                                <td><ContractNumberLink contractId={row.contractId || row.id} contractNumber={row.contractNumber} /></td>
                                                <td>{lang === 'km' ? row.customerNameKh || row.customerNameEn || row.customerId : row.customerNameEn || row.customerNameKh || row.customerId}</td>
                                                <td>{[row.brand, row.subBrand].filter(Boolean).join(' / ') || '—'}</td>
                                                <td>{getDetailDate(row)}</td>
                                                <td>{getDetailType(row)}</td>
                                                {selectedMetric === 'collected' ? (
                                                    <>
                                                        <td className="num">{formatMoney(row.principal)}</td>
                                                        <td className="num">{formatMoney(row.interest)}</td>
                                                        <td className="num">{formatMoney(row.amount)}</td>
                                                    </>
                                                ) : (
                                                    <td className="num">{formatMoney(getDetailAmount(row))}</td>
                                                )}
                                                <td>{getDetailStatus(row)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    {selectedMetric === 'collected' && (
                                        <tfoot>
                                            <tr className="bg-slate-50 font-bold text-slate-800">
                                                <td colSpan={6} className="num">{t('total')}</td>
                                                <td className="num">{formatMoney(collectedTotals.principal)}</td>
                                                <td className="num">{formatMoney(collectedTotals.interest)}</td>
                                                <td className="num">{formatMoney(collectedTotals.amount)}</td>
                                                <td />
                                            </tr>
                                        </tfoot>
                                    )}
                                </table>
                            </div>
                        )}
                    </section>
                ) : (
                    <>
                        <section className="executive-kpi-grid">
                            {kpiCards.map((card) => {
                                const Icon = card.icon;
                                return (
                                    <button
                                        key={card.id}
                                        type="button"
                                        className="exec-card"
                                        disabled={loading || !contracts}
                                        onClick={() => setSelectedMetric(card.id)}
                                    >
                                        <span className="exec-card-header">
                                            <span className="card-label">{card.label}</span>
                                            <span className={`exec-card-icon icon-${card.color}`}><Icon /></span>
                                        </span>
                                        <span className={`card-value ${card.color === 'green' ? 'color-green' : card.color === 'purple' ? 'color-purple' : card.color === 'orange' ? 'color-orange' : ''}`}>
                                            {contracts ? formatMoney(card.value) : '—'}
                                        </span>
                                        <span className="exec-card-footer">
                                            <span className="stacked-stat"><span>{card.footerLabel}: <strong>{card.footerValue}</strong></span></span>
                                            <span className="badge-pill">{t('detail')} →</span>
                                        </span>
                                    </button>
                                );
                            })}
                            <div
                                className="exec-card exec-card-static"
                                role="group"
                                aria-label={`${t('lostModeDevices')}: ${contracts ? formatNumber(summary.lostModeDeviceCount) : '—'}`}
                            >
                                <span className="exec-card-header">
                                    <span className="card-label">{t('lostModeDevices')}</span>
                                    <span className="exec-card-icon icon-red"><FaMobileScreenButton /></span>
                                </span>
                                <span className="card-value color-red">
                                    {contracts ? formatNumber(summary.lostModeDeviceCount) : '—'}
                                </span>
                                <span className="exec-card-footer">
                                    <span className="stacked-stat"><span>{t('currentStatus')}</span></span>
                                    <span className="lost-mode-badge">LostMode</span>
                                </span>
                            </div>
                        </section>

                        <section className="middle-dashboard-row">
                            <div className="chart-card flow-trend-card">
                                <div className="c-head-row">
                                    <div className="c-title-box">
                                        <div className="title-icon-line"><span className="mini-icon green-icon"><FaChartArea /></span><h3>{t('chartTitle')}</h3></div>
                                        <span className="c-subtitle">{t('chartSubtitle')}</span>
                                    </div>
                                    <div className="chart-controls dashboard-no-print">
                                        <div className="custom-legend">
                                            <span className="legend-badge"><span className="legend-dot dot-green" />{t('collected')}</span>
                                            <span className="legend-badge"><span className="legend-dot dot-blue" />{t('disbursed')}</span>
                                            <span className="legend-badge"><span className="legend-dot dot-purple" />{t('customers')}</span>
                                        </div>
                                        <div className="timeframe-container" ref={popoverRef}>
                                            <div className="timeframe-switch">
                                                {dateFilterOptions.map((option) => (
                                                    <button
                                                        key={option.key}
                                                        type="button"
                                                        className={`btn-timeframe ${selectedTimeframe === option.key ? 'active' : ''}`}
                                                        onClick={() => {
                                                            if (option.key === 'custom') setCustomPopoverOpen((open) => !open);
                                                            else {
                                                                setCustomPopoverOpen(false);
                                                                setSelectedTimeframe(option.key);
                                                            }
                                                        }}
                                                    >
                                                        {option.key === 'custom' && selectedTimeframe === 'custom' && customStartDate
                                                            ? `${customStartDate.slice(5)} — ${customEndDate.slice(5)}`
                                                            : option.label}
                                                    </button>
                                                ))}
                                            </div>
                                            {customPopoverRendered && (
                                                <div className={`custom-date-popover ${customPopoverClosing ? 'animate-popup-out' : 'animate-popup'}`} ref={popoverRef}>
                                                    <div className="popover-header">
                                                        <span className="popover-title"><FaCalendarDays />{t('filterDateRange')}</span>
                                                        <button type="button" className="btn-close-popover" onClick={() => setCustomPopoverOpen(false)} aria-label={t('cancel')}>×</button>
                                                    </div>
                                                    <div className="popover-shortcuts">
                                                        {[7, 14, 30].map((days) => (
                                                            <button key={days} type="button" onClick={() => applyDatePreset(days)}>{days} {lang === 'km' ? 'ថ្ងៃ' : 'days'}</button>
                                                        ))}
                                                        <button type="button" onClick={() => applyMonthPreset(selectedMonth, selectedYear)}>{t('thisMonth')}</button>
                                                    </div>
                                                    <div className="popover-inputs">
                                                        <label className="date-input-group">
                                                            <span className="input-label">{t('from')}</span>
                                                            <CustomDatePicker
                                                                value={customStartDate}
                                                                onChange={(value) => { setCustomStartDate(value); setCustomDateError(''); }}
                                                                valueFormat="iso"
                                                                placeholder="DD-MM-YYYY"
                                                                ariaLabel={t('from')}
                                                                className="min-w-0 flex-1"
                                                            />
                                                        </label>
                                                        <label className="date-input-group">
                                                            <span className="input-label">{t('to')}</span>
                                                            <CustomDatePicker
                                                                value={customEndDate}
                                                                onChange={(value) => { setCustomEndDate(value); setCustomDateError(''); }}
                                                                valueFormat="iso"
                                                                placeholder="DD-MM-YYYY"
                                                                ariaLabel={t('to')}
                                                                className="min-w-0 flex-1"
                                                            />
                                                        </label>
                                                    </div>
                                                    <div className="popover-shortcuts">
                                                        <CustomSelect
                                                            ariaLabel={t('thisMonth')}
                                                            value={String(selectedMonth)}
                                                            onChange={(value) => setSelectedMonth(Number(value))}
                                                            options={monthNames.map((name, index) => ({ value: String(index + 1), label: name }))}
                                                            className="min-w-0 flex-1"
                                                            portal={false}
                                                        />
                                                        <CustomSelect
                                                            ariaLabel="Year"
                                                            value={String(selectedYear)}
                                                            onChange={(value) => setSelectedYear(Number(value))}
                                                            options={[2024, 2025, 2026, 2027, 2028].map((year) => ({ value: String(year), label: String(year) }))}
                                                            className="min-w-0 flex-1"
                                                            portal={false}
                                                        />
                                                        <button type="button" onClick={() => applyMonthPreset(selectedMonth, selectedYear)}>{t('apply')}</button>
                                                    </div>
                                                    {customDateError && <div className="date-popover-error">{customDateError}</div>}
                                                    <div className="popover-actions">
                                                        <button type="button" className="btn-popover-cancel" onClick={() => setCustomPopoverOpen(false)}>{t('cancel')}</button>
                                                        <button type="button" className="btn-popover-apply" onClick={applyCustomRange}>{t('apply')}</button>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <div className="line-canvas-box">
                                    {contracts ? <LineChartCanvas points={chartPoints} t={t} /> : <div className="chart-empty">{error || t('loading')}</div>}
                                </div>
                            </div>

                            <div className="chart-card contract-status-card">
                                <div className="c-head-row">
                                    <div className="c-title-box">
                                        <div className="title-icon-line"><span className="mini-icon purple-icon"><FaFileContract /></span><h3>{t('contractStatus')}</h3></div>
                                        <span className="c-subtitle">{t('cases')}: <strong>{formatNumber(metrics.statusCount)}</strong></span>
                                    </div>
                                </div>
                                <div className="pipeline-list">
                                    {metrics.statusGroups.map((group) => (
                                        <PipelineItem key={group.id} label={t(group.label)} count={group.count} percent={group.percent} color={group.color} />
                                    ))}
                                </div>
                                <div className="remote-lock-panel">
                                    <div className="lock-header"><span>{t('totalScheduled')}</span><span className="lock-stat-badge">{formatMoney(summary.totalScheduled)}</span></div>
                                    <div className="lock-ratio-bar"><div className="ratio-locked" style={{ width: `${summary.totalScheduled > 0 ? Math.min(100, summary.collected / summary.totalScheduled * 100) : 0}%` }} /><div className="ratio-unlocked" /></div>
                                    <div className="lock-footer"><span className="lock-text locked">{t('collected')} · {formatMoney(summary.collected)}</span><span className="lock-text unlocked">{t('outstanding')} · {formatMoney(summary.outstanding)}</span></div>
                                </div>
                            </div>
                        </section>

                        <p className="dashboard-note">{t('note')}</p>
                    </>
                )}
            </div>
        </main>
    );
};

export default Dashboard;
