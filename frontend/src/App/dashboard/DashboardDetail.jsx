import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    FaArrowLeft,
    FaArrowUp,
    FaChartLine,
    FaChevronDown,
    FaCompressAlt,
    FaExpandAlt,
    FaSearch,
    FaTimes,
} from 'react-icons/fa';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import ContractNumberLink from '../contract/components/ContractNumberLink';
import { getDashboardContracts } from '../../services/dashboard';
import Route from '../../routes/Routes.json';
import {
    buildDashboardMetrics,
    getCambodiaDate,
} from '../../utils/dashboardMetrics';
import './Dashboard.css';

const METRIC_CONFIG = {
    principalDisbursed: { label: 'ប្រាក់ចេញសរុប', sublabel: 'Total money disbursed' },
    customerCount: { label: 'អតិថិជនសរុប', sublabel: 'All contract customers', numeric: true },
    activatedContractCount: {
        label: 'កុងត្រា Activated',
        sublabel: 'Currently activated contracts · total disbursed principal',
        numeric: true,
        isActivatedContractMetric: true,
    },
    principalCollected: { label: 'ប្រាក់ដើមទទួលបាន', sublabel: 'Principal collected' },
    interestCollected: { label: 'ការប្រាក់ទទួលបាន', sublabel: 'Interest collected' },
    latePenaltyCollected: { label: 'ពិន័យយឺតទទួលបាន', sublabel: 'Late penalties collected' },
    nonCompliancePenaltyCollected: { label: 'ពិន័យខុសលក្ខខណ្ឌ', sublabel: 'Non-compliance penalties' },
    principalOutstanding: { label: 'ប្រាក់ដើមនៅសល់', sublabel: 'Principal outstanding' },
    interestOutstanding: { label: 'ការប្រាក់នៅសល់', sublabel: 'Interest outstanding' },
    penaltyOutstanding: { label: 'ពិន័យនៅសល់', sublabel: 'Penalties outstanding' },
    lostModeDeviceCount: { label: 'ឧបករណ៍ Lost បច្ចុប្បន្ន', sublabel: 'Devices currently in Lost Mode', numeric: true },
    lateCustomerCount: {
        label: 'អតិថិជនយឺតបង់ប្រាក់',
        sublabel: 'Overdue payment customers · Lost / Unlost & Comment',
        numeric: true,
        isLateMetric: true,
    },
};

const formatMoney = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const formatCount = (value) => Math.round(Number(value || 0)).toLocaleString('en-US');

const getCustomerName = (contract) => {
    const data = contract?.data || {};
    return data.nameEn || data.nameKh || data.name || data.customerName || '—';
};

const getPhones = (contract) => {
    const phones = contract?.data?.phones;
    const values = Array.isArray(phones) ? phones : [phones];
    return values.filter(Boolean).join(', ') || '—';
};

const getDeviceName = (contract) => {
    const data = contract?.data || {};
    return data.deviceModel || data.serialNumber || data.imei || '—';
};

const getDeviceDetails = (contract) => {
    const data = contract?.data || {};
    return [
        data.brand,
        data.subBrand,
        data.deviceModel,
        data.color,
    ].filter(Boolean).join(' · ') || '—';
};

const getContractAmount = (contract) => (
    contract?.paymentSchedule?.totalPrincipal
    ?? contract?.paymentSchedule?.amount
    ?? contract?.disbursement?.amount
    ?? contract?.data?.pawnPrice
);

const getDeviceLostStatus = (row) => (
    row?.lostStatus
    || (['LostMode', 'Lost Mode'].includes(row?.contract?.data?.lostMode) ? 'Lost' : 'Unlost')
);

const statusToneClass = (status) => {
    const normalized = String(status || '').trim().toLowerCase();
    if (normalized === 'activated' || normalized === 'active' || normalized === 'new') return 'is-active-status';
    if (normalized === 'redeem' || normalized === 'redeemed' || normalized === 'completed' || normalized === 'paid off') return 'is-redeem-status';
    if (normalized === 'renew' || normalized === 'renewed') return 'is-renew-status';
    if (normalized === 'rejected' || normalized === 'cancelled' || normalized === 'terminate' || normalized === 'terminated') return 'is-danger-status';
    return 'is-neutral-status';
};

export default function DashboardDetail() {
    const navigate = useNavigate();
    const { metric } = useParams();
    const [searchParams] = useSearchParams();
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [expandedRows, setExpandedRows] = useState(new Set());
    const [showScrollTop, setShowScrollTop] = useState(false);
    const rootRef = useRef(null);
    const metricConfig = METRIC_CONFIG[metric];
    const isLateMetric = Boolean(metricConfig?.isLateMetric);
    const isActivatedContractMetric = Boolean(metricConfig?.isActivatedContractMetric);

    const range = useMemo(() => {
        const start = searchParams.get('start');
        const end = searchParams.get('end');
        return start && end
            ? { isAll: false, start, end }
            : { isAll: true };
    }, [searchParams]);
    const dashboardUrl = `${Route.dashboard}${searchParams.toString() ? `?${searchParams}` : ''}`;

    useEffect(() => {
        const controller = new AbortController();
        let isCurrent = true;
        setLoading(true);
        setError('');
        getDashboardContracts({ signal: controller.signal })
            .then((result) => {
                if (isCurrent) setContracts(result);
            })
            .catch((requestError) => {
                if (isCurrent && !controller.signal.aborted) {
                    setError(requestError.message || 'Could not load dashboard details');
                }
            })
            .finally(() => {
                if (isCurrent) setLoading(false);
            });
        return () => {
            isCurrent = false;
            controller.abort();
        };
    }, []);

    const metrics = useMemo(
        () => buildDashboardMetrics(contracts, range, getCambodiaDate()),
        [contracts, range],
    );
    const rows = metricConfig ? metrics.details[metric] || [] : [];
    const total = metricConfig ? metrics.summary[metric] : 0;
    const formatValue = metricConfig?.numeric ? formatCount : formatMoney;

    const statusOptions = useMemo(() => {
        const counts = new Map();
        for (const row of rows) {
            const label = isLateMetric
                ? getDeviceLostStatus(row)
                : (String(row.contract?.status || 'Unknown').trim() || 'Unknown');
            counts.set(label, (counts.get(label) || 0) + 1);
        }
        return Array.from(counts.entries()).map(([status, count]) => ({ status, count }));
    }, [rows, isLateMetric]);

    const filteredRows = useMemo(() => {
        const query = search.trim().toLocaleLowerCase();
        return rows.filter((row) => {
            const contract = row.contract || {};
            const data = contract.data || {};
            const filterKey = isLateMetric
                ? getDeviceLostStatus(row)
                : (String(contract.status || 'Unknown').trim() || 'Unknown');
            if (statusFilter !== 'all' && filterKey !== statusFilter) return false;
            if (!query) return true;
            return [
                row.contractNumber,
                contract.contractNumber,
                getCustomerName(contract),
                data.nameEn,
                data.nameKh,
                data.customerId,
                data.idNumber,
                getPhones(contract),
                getDeviceName(contract),
                data.serialNumber,
                data.imei,
                row.date,
                row.contactVia,
                row.comment,
                getDeviceLostStatus(row),
                contract.status,
            ].some((value) => String(value || '').toLocaleLowerCase().includes(query));
        });
    }, [rows, search, statusFilter, isLateMetric]);

    const filteredTotal = useMemo(
        () => filteredRows.reduce((sum, row) => sum + Number(row.value || 0), 0),
        [filteredRows],
    );
    const filteredPrincipalTotal = useMemo(
        () => filteredRows.reduce((sum, row) => sum + Number(row.principalValue || 0), 0),
        [filteredRows],
    );

    const rowKeys = useMemo(
        () => filteredRows.map((row) => row.contractId || `${row.contractNumber}-${row.date}`),
        [filteredRows],
    );

    const allExpanded = rowKeys.length > 0 && rowKeys.every((key) => expandedRows.has(key));

    const toggleRow = (contractId) => {
        setExpandedRows((current) => {
            const next = new Set(current);
            if (next.has(contractId)) next.delete(contractId);
            else next.add(contractId);
            return next;
        });
    };

    const toggleAllRows = () => {
        if (allExpanded) {
            setExpandedRows(new Set());
        } else {
            setExpandedRows(new Set(rowKeys));
        }
    };

    const handlePointerMove = (event) => {
        const root = rootRef.current;
        if (!root) return;
        const rect = root.getBoundingClientRect();
        root.style.setProperty('--dx', `${Math.round(event.clientX - rect.left)}px`);
        root.style.setProperty('--dy', `${Math.round(event.clientY - rect.top)}px`);
    };

    const handleScroll = (event) => {
        const shouldShow = event.currentTarget.scrollTop > 220;
        setShowScrollTop((current) => (current === shouldShow ? current : shouldShow));
    };

    if (!metricConfig) {
        return (
            <main className="dashboard-root">
                <div className="dashboard-content dashboard-detail-empty">
                    <button type="button" className="dashboard-detail-back" onClick={() => navigate(dashboardUrl)}>
                        <FaArrowLeft aria-hidden="true" /> ត្រឡប់ទៅ Dashboard
                    </button>
                    <p role="alert" className="dashboard-alert">Metric មិនត្រឹមត្រូវទេ។</p>
                </div>
            </main>
        );
    }

    const totalColumnCount = isLateMetric ? 7 : 5;

    return (
        <main
            ref={rootRef}
            onMouseMove={handlePointerMove}
            onScroll={handleScroll}
            className="dashboard-root"
        >
            <div className="dashboard-pointer-spotlight" aria-hidden="true" />
            <div className="dashboard-ambient-glow glow-left" aria-hidden="true" />
            <div className="dashboard-ambient-glow glow-right" aria-hidden="true" />
            <div className="dashboard-content">
                <header className="dashboard-detail-header detail-card dashboard-enter">
                    <button type="button" className="dashboard-detail-back" onClick={() => navigate(dashboardUrl)}>
                        <FaArrowLeft aria-hidden="true" /> ត្រឡប់ទៅ Dashboard
                    </button>
                    <div className="dashboard-detail-title">
                        <span className="dashboard-detail-icon"><FaChartLine aria-hidden="true" /></span>
                        <div>
                            <h1>{metricConfig.label}</h1>
                            <p>
                                {metricConfig.sublabel}
                                {!range.isAll && ` · ${range.start} — ${range.end}`}
                            </p>
                        </div>
                    </div>
                    <div className="dashboard-detail-total">
                        <span>{search || statusFilter !== 'all' ? 'សរុបតាមតម្រង' : 'សរុប'}</span>
                        {isLateMetric ? (
                            <>
                                <strong>{formatCount(filteredRows.length)} នាក់</strong>
                                <small className="dashboard-detail-subamount">ទឹកលុយយឺត: {formatMoney(filteredTotal)}</small>
                            </>
                        ) : isActivatedContractMetric ? (
                            <>
                                <strong>{formatCount(filteredRows.length)} កុងត្រា</strong>
                                <small className="dashboard-detail-subamount">
                                    Total disbursed principal: {formatMoney(filteredPrincipalTotal)}
                                </small>
                            </>
                        ) : (
                            <strong>{formatValue(search || statusFilter !== 'all' ? filteredTotal : total)}</strong>
                        )}
                    </div>
                </header>

                {error && <p role="alert" className="dashboard-alert">មិនអាចទាញយក Detail បាន៖ {error}</p>}
                {loading && (
                    <div className="dashboard-loading-banner" role="status" aria-live="polite">
                        <span className="loading-spinner-dot" aria-hidden="true" />
                        <span>កំពុងផ្ទុក Detail...</span>
                    </div>
                )}

                {!loading && !error && (
                    <section className="dashboard-detail-table-card detail-card dashboard-enter" style={{ animationDelay: '70ms' }}>
                        <div className="dashboard-detail-toolbar">
                            <div className="dashboard-detail-table-heading">
                                <strong>Detail List</strong>
                                <span>
                                    {filteredRows.length === rows.length
                                        ? `${rows.length} records`
                                        : `${filteredRows.length} / ${rows.length} records`}
                                </span>
                            </div>

                            <div className="dashboard-detail-controls">
                                <label className="dashboard-detail-search">
                                    <FaSearch aria-hidden="true" />
                                    <input
                                        type="search"
                                        value={search}
                                        onChange={(event) => setSearch(event.target.value)}
                                        placeholder="ស្វែងរក Contract, អតិថិជន, ទូរស័ព្ទ, IMEI, Comment..."
                                        aria-label="Search detail list"
                                    />
                                    {search && (
                                        <button
                                            type="button"
                                            onClick={() => setSearch('')}
                                            aria-label="Clear search"
                                            className="dashboard-detail-search-clear"
                                        >
                                            <FaTimes aria-hidden="true" />
                                        </button>
                                    )}
                                </label>

                                {filteredRows.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={toggleAllRows}
                                        className="dashboard-detail-toggle-all"
                                    >
                                        {allExpanded ? <FaCompressAlt aria-hidden="true" /> : <FaExpandAlt aria-hidden="true" />}
                                        <span>{allExpanded ? 'បិទលម្អិតទាំងអស់' : 'បើកលម្អិតទាំងអស់'}</span>
                                    </button>
                                )}
                            </div>
                        </div>

                        {statusOptions.length > 0 && (isLateMetric || statusOptions.length > 1) && (
                            <div
                                className="dashboard-detail-status-pills"
                                role="group"
                                aria-label={isLateMetric ? 'Filter by Lost or Unlost status' : 'Filter by contract status'}
                            >
                                <button
                                    type="button"
                                    onClick={() => setStatusFilter('all')}
                                    className={`dashboard-detail-status-pill ${statusFilter === 'all' ? 'is-active' : ''}`}
                                >
                                    All ({rows.length})
                                </button>
                                {statusOptions.map(({ status, count }) => (
                                    <button
                                        key={status}
                                        type="button"
                                        onClick={() => setStatusFilter(status)}
                                        className={`dashboard-detail-status-pill ${statusFilter === status ? 'is-active' : ''}`}
                                    >
                                        {status} ({count})
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className="dashboard-detail-table-scroll">
                            <table className="dashboard-detail-table">
                                <thead>
                                    <tr>
                                        <th>Contract</th>
                                        <th>Customer</th>
                                        <th>{isLateMetric ? 'Device (Lost / Unlost)' : 'Device'}</th>
                                        <th>{isLateMetric ? 'Due Date' : 'Date'}</th>
                                        <th className="dashboard-detail-value">
                                            {isLateMetric ? 'ទឹកលុយយឺត' : isActivatedContractMetric ? 'Disbursed principal' : 'Value'}
                                        </th>
                                        {isLateMetric && <th>Contact Via</th>}
                                        {isLateMetric && <th>Comment</th>}
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredRows.map((row) => {
                                        const contract = row.contract || {};
                                        const data = contract.data || {};
                                        const contractId = row.contractId || `${row.contractNumber}-${row.date}`;
                                        const resolvedContractId = contract._id || row.contractId;
                                        const isExpanded = expandedRows.has(contractId);
                                        const lostStatus = getDeviceLostStatus(row);
                                        const isLost = lostStatus === 'Lost';
                                        const commentText = row.comment || '';
                                        return (
                                            <React.Fragment key={contractId}>
                                                <tr
                                                    onClick={() => toggleRow(contractId)}
                                                    className={isExpanded ? 'dashboard-detail-row is-expanded' : 'dashboard-detail-row'}
                                                >
                                                    <td>
                                                        <div className="dashboard-detail-contract-cell">
                                                            <button
                                                                type="button"
                                                                className="dashboard-detail-expand"
                                                                aria-expanded={isExpanded}
                                                                aria-label={`Toggle details for ${row.contractNumber || contract.contractNumber || 'contract'}`}
                                                                onClick={(event) => {
                                                                    event.stopPropagation();
                                                                    toggleRow(contractId);
                                                                }}
                                                            >
                                                                <FaChevronDown aria-hidden="true" />
                                                            </button>
                                                            <div>
                                                                <div className="dashboard-detail-contract-top">
                                                                    <ContractNumberLink
                                                                        contractId={resolvedContractId}
                                                                        contractNumber={row.contractNumber || contract.contractNumber}
                                                                    />
                                                                    {isLateMetric ? (
                                                                        <span className="dashboard-detail-status-badge is-danger-status">
                                                                            យឺត {row.lateDays} ថ្ងៃ
                                                                        </span>
                                                                    ) : (
                                                                        <span className={`dashboard-detail-status-badge ${statusToneClass(contract.status)}`}>
                                                                            {contract.status || '—'}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <small>{contract.deviceStatus || '—'}</small>
                                                            </div>
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <strong>{getCustomerName(contract)}</strong>
                                                        <small>{getPhones(contract) !== '—' ? getPhones(contract) : (data.customerId || data.idNumber || '—')}</small>
                                                    </td>
                                                    <td>
                                                        <div className="dashboard-detail-device-top">
                                                            <strong>{getDeviceName(contract)}</strong>
                                                            {isLateMetric && (
                                                                <span className={`dashboard-detail-lost-badge ${isLost ? 'is-lost' : 'is-unlost'}`}>
                                                                    {lostStatus}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <small>{data.serialNumber || data.imei || '—'}</small>
                                                    </td>
                                                    <td>{row.date || '—'}</td>
                                                    <td className="dashboard-detail-value">
                                                        <strong>
                                                            {isLateMetric || isActivatedContractMetric
                                                                ? formatMoney(isActivatedContractMetric ? row.principalValue : row.value)
                                                                : formatValue(row.value)}
                                                        </strong>
                                                    </td>
                                                    {isLateMetric && (
                                                        <td>
                                                            {row.contactVia ? (
                                                                <span className="dashboard-detail-contact-badge">{row.contactVia}</span>
                                                            ) : '—'}
                                                        </td>
                                                    )}
                                                    {isLateMetric && (
                                                        <td className="dashboard-detail-comment-cell" title={commentText || undefined}>
                                                            {commentText || '—'}
                                                        </td>
                                                    )}
                                                </tr>
                                                {isExpanded && (
                                                    <tr className="dashboard-detail-expanded-row">
                                                        <td colSpan={totalColumnCount}>
                                                            <div className="dashboard-detail-expanded-grid">
                                                                <section>
                                                                    <h3>Customer</h3>
                                                                    <dl>
                                                                        <div><dt>Name (EN)</dt><dd>{data.nameEn || '—'}</dd></div>
                                                                        <div><dt>Name (KH)</dt><dd>{data.nameKh || '—'}</dd></div>
                                                                        <div><dt>Customer ID</dt><dd>{data.customerId || '—'}</dd></div>
                                                                        <div><dt>ID Number</dt><dd>{data.idNumber || '—'}</dd></div>
                                                                        <div><dt>Phone</dt><dd>{getPhones(contract)}</dd></div>
                                                                    </dl>
                                                                </section>
                                                                <section>
                                                                    <h3>Device</h3>
                                                                    <dl>
                                                                        <div><dt>Brand / Model</dt><dd>{getDeviceDetails(contract)}</dd></div>
                                                                        <div><dt>Serial Number</dt><dd>{data.serialNumber || '—'}</dd></div>
                                                                        <div><dt>IMEI</dt><dd>{data.imei || '—'}</dd></div>
                                                                        <div><dt>Device Status</dt><dd>{contract.deviceStatus || '—'}</dd></div>
                                                                        <div><dt>Lost / Unlost</dt><dd>{lostStatus}</dd></div>
                                                                    </dl>
                                                                </section>
                                                                <section>
                                                                    <h3>{isLateMetric ? 'Overdue & Comment' : 'Contract'}</h3>
                                                                    <dl>
                                                                        <div><dt>Status</dt><dd>{contract.status || '—'}</dd></div>
                                                                        <div><dt>Contract Amount</dt><dd>{formatMoney(getContractAmount(contract))}</dd></div>
                                                                        {isLateMetric ? (
                                                                            <>
                                                                                <div><dt>Principal Due</dt><dd>{formatMoney(row.principalDue)}</dd></div>
                                                                                <div><dt>Interest Due</dt><dd>{formatMoney(row.interestDue)}</dd></div>
                                                                                <div><dt>Penalty Due</dt><dd>{formatMoney(row.penaltyDue)}</dd></div>
                                                                                <div><dt>Contact Via</dt><dd>{row.contactVia || '—'}</dd></div>
                                                                                <div><dt>Comment</dt><dd>{commentText || '—'}</dd></div>
                                                                            </>
                                                                        ) : (
                                                                            <>
                                                                                <div><dt>Disbursement Date</dt><dd>{row.date || '—'}</dd></div>
                                                                                <div><dt>Payment Schedule</dt><dd>{contract.paymentSchedule ? 'Available' : '—'}</dd></div>
                                                                                <div><dt>Metric Value</dt><dd>{formatValue(row.value)}</dd></div>
                                                                            </>
                                                                        )}
                                                                    </dl>
                                                                </section>
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )}
                                            </React.Fragment>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                        {filteredRows.length === 0 && (
                            <p className="dashboard-detail-message">មិនមាន Detail សម្រាប់ Card ឬលក្ខខណ្ឌស្វែងរកនេះទេ។</p>
                        )}
                    </section>
                )}
            </div>

            {showScrollTop && (
                <button
                    type="button"
                    onClick={() => rootRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                    aria-label="Scroll to top"
                    title="Scroll to top"
                    className="dashboard-scroll-top dashboard-no-print"
                >
                    <FaArrowUp aria-hidden="true" />
                </button>
            )}
        </main>
    );
}
