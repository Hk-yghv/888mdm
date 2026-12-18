import React, { useEffect, useMemo, useState } from 'react';
import { FaArrowLeft, FaChartLine, FaChevronDown } from 'react-icons/fa';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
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
    principalCollected: { label: 'ប្រាក់ដើមទទួលបាន', sublabel: 'Principal collected' },
    interestCollected: { label: 'ការប្រាក់ទទួលបាន', sublabel: 'Interest collected' },
    latePenaltyCollected: { label: 'ពិន័យយឺតទទួលបាន', sublabel: 'Late penalties collected' },
    nonCompliancePenaltyCollected: { label: 'ពិន័យខុសលក្ខខណ្ឌ', sublabel: 'Non-compliance penalties' },
    principalOutstanding: { label: 'ប្រាក់ដើមនៅសល់', sublabel: 'Principal outstanding' },
    interestOutstanding: { label: 'ការប្រាក់នៅសល់', sublabel: 'Interest outstanding' },
    penaltyOutstanding: { label: 'ពិន័យនៅសល់', sublabel: 'Penalties outstanding' },
    lostModeDeviceCount: { label: 'ឧបករណ៍ Lost បច្ចុប្បន្ន', sublabel: 'Devices currently in Lost Mode', numeric: true },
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

export default function DashboardDetail() {
    const navigate = useNavigate();
    const { metric } = useParams();
    const [searchParams] = useSearchParams();
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [expandedRows, setExpandedRows] = useState(new Set());
    const metricConfig = METRIC_CONFIG[metric];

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

    const toggleRow = (contractId) => {
        setExpandedRows((current) => {
            const next = new Set(current);
            if (next.has(contractId)) next.delete(contractId);
            else next.add(contractId);
            return next;
        });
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

    return (
        <main className="dashboard-root">
            <div className="dashboard-ambient-glow glow-left" aria-hidden="true" />
            <div className="dashboard-ambient-glow glow-right" aria-hidden="true" />
            <div className="dashboard-content">
                <header className="dashboard-detail-header detail-card">
                    <button type="button" className="dashboard-detail-back" onClick={() => navigate(dashboardUrl)}>
                        <FaArrowLeft aria-hidden="true" /> ត្រឡប់ទៅ Dashboard
                    </button>
                    <div className="dashboard-detail-title">
                        <span className="dashboard-detail-icon"><FaChartLine aria-hidden="true" /></span>
                        <div>
                            <h1>{metricConfig.label}</h1>
                            <p>{metricConfig.sublabel}</p>
                        </div>
                    </div>
                    <div className="dashboard-detail-total">
                        <span>សរុប</span>
                        <strong>{formatValue(total)}</strong>
                    </div>
                </header>

                {error && <p role="alert" className="dashboard-alert">មិនអាចទាញយក Detail បាន៖ {error}</p>}
                {loading && <p role="status" className="dashboard-detail-message">កំពុងផ្ទុក Detail...</p>}

                {!loading && !error && (
                    <section className="dashboard-detail-table-card detail-card">
                        <div className="dashboard-detail-table-heading">
                            <strong>Detail List</strong>
                            <span>{rows.length} records</span>
                        </div>
                        <div className="dashboard-detail-table-scroll">
                            <table className="dashboard-detail-table">
                                <thead>
                                    <tr>
                                        <th>Contract</th>
                                        <th>Customer</th>
                                        <th>Device</th>
                                        <th>Date</th>
                                        <th className="dashboard-detail-value">Value</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((row) => {
                                        const contract = row.contract || {};
                                        const data = contract.data || {};
                                        const contractId = row.contractId || `${row.contractNumber}-${row.date}`;
                                        const isExpanded = expandedRows.has(contractId);
                                        return (
                                            <React.Fragment key={contractId}>
                                                <tr className={isExpanded ? 'dashboard-detail-row is-expanded' : 'dashboard-detail-row'}>
                                                    <td>
                                                        <button
                                                            type="button"
                                                            className="dashboard-detail-expand"
                                                            aria-expanded={isExpanded}
                                                            onClick={() => toggleRow(contractId)}
                                                        >
                                                            <FaChevronDown aria-hidden="true" />
                                                            <span>
                                                                <strong>{row.contractNumber || contract.contractNumber || '—'}</strong>
                                                                <small>{contract.status || '—'} · {contract.deviceStatus || '—'}</small>
                                                            </span>
                                                        </button>
                                                    </td>
                                                    <td>
                                                        <strong>{getCustomerName(contract)}</strong>
                                                        <small>{data.customerId || data.idNumber || '—'}</small>
                                                    </td>
                                                    <td>
                                                        <strong>{getDeviceName(contract)}</strong>
                                                        <small>{data.serialNumber || data.imei || '—'}</small>
                                                    </td>
                                                    <td>{row.date || '—'}</td>
                                                    <td className="dashboard-detail-value">
                                                        <strong>{formatValue(row.value)}</strong>
                                                    </td>
                                                </tr>
                                                {isExpanded && (
                                                    <tr className="dashboard-detail-expanded-row">
                                                        <td colSpan="5">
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
                                                                        <div><dt>Lost Mode</dt><dd>{data.lostMode || '—'}</dd></div>
                                                                    </dl>
                                                                </section>
                                                                <section>
                                                                    <h3>Contract</h3>
                                                                    <dl>
                                                                        <div><dt>Status</dt><dd>{contract.status || '—'}</dd></div>
                                                                        <div><dt>Contract Amount</dt><dd>{formatMoney(getContractAmount(contract))}</dd></div>
                                                                        <div><dt>Disbursement Date</dt><dd>{row.date || '—'}</dd></div>
                                                                        <div><dt>Payment Schedule</dt><dd>{contract.paymentSchedule ? 'Available' : '—'}</dd></div>
                                                                        <div><dt>Metric Value</dt><dd>{formatValue(row.value)}</dd></div>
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
                        {rows.length === 0 && (
                            <p className="dashboard-detail-message">មិនមាន Detail សម្រាប់ Card នេះទេ។</p>
                        )}
                    </section>
                )}
            </div>
        </main>
    );
}
