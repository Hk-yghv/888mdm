import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
    FaArrowDown,
    FaArrowUp,
    FaCalendarAlt,
    FaChartLine,
    FaCoins,
    FaExclamationTriangle,
    FaHandHoldingUsd,
    FaMobileAlt,
    FaRedoAlt,
    FaReceipt,
    FaSyncAlt,
    FaUsers,
    FaWallet,
} from 'react-icons/fa';
import DateFilterDropdown from '../components/DateFilterDropdown';
import CustomSelect from '../contract/applicent/components/create_contract/CustomSelect';
import { getDashboardContracts } from '../../services/dashboard';
import { listAccountingTransactions } from '../../services/accountingTransactions';
import { listTargets } from '../../services/targets';
import Route from '../../routes/Routes.json';
import {
    buildContractBarSeries,
    buildDashboardMetrics,
    buildDeviceModelGroups,
    getCambodiaDate,
} from '../../utils/dashboardMetrics';
import { usePageActionPermissions } from '../../utils/pageTabPermissions';
import TargetProgressCard from './TargetProgressCard';
import './Dashboard.css';

const toLocalDateKey = (date) => {
    if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return '';
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const money = (value) => `$${Number(value || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
})}`;

const compactMoney = (value) => {
    const num = Number(value || 0);
    if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}m`;
    if (num >= 1000) return `$${(num / 1000).toFixed(1)}k`;
    return `$${num.toFixed(0)}`;
};

const formatCount = (value) => Math.round(Number(value || 0)).toLocaleString('en-US');

const getRangeFromSearchParams = (searchParams) => {
    const start = searchParams.get('start');
    const end = searchParams.get('end');
    if (!start || !end || toLocalDateKey(new Date(`${start}T00:00:00`)) !== start
        || toLocalDateKey(new Date(`${end}T00:00:00`)) !== end) {
        return { isAll: true };
    }
    return { isAll: false, start, end };
};

const cards = [
    { key: 'principalDisbursed', label: 'ប្រាក់ចេញសរុប', sublabel: 'Total money disbursed', icon: FaHandHoldingUsd, tone: 'blue', color: 'color-blue' },
    { key: 'customerCount', label: 'អតិថិជនសរុប', sublabel: 'All contract customers', icon: FaUsers, tone: 'purple', color: 'color-purple', numeric: true },
    { key: 'principalCollected', label: 'ប្រាក់ដើមទទួលបាន', sublabel: 'Principal collected', icon: FaCoins, tone: 'green', color: 'color-green' },
    { key: 'interestCollected', label: 'ការប្រាក់ទទួលបាន', sublabel: 'Interest collected', icon: FaChartLine, tone: 'teal', color: 'color-teal' },
    { key: 'latePenaltyCollected', label: 'ពិន័យយឺតទទួលបាន', sublabel: 'Late penalties collected', icon: FaExclamationTriangle, tone: 'orange', color: 'color-orange' },
    { key: 'nonCompliancePenaltyCollected', label: 'ពិន័យខុសលក្ខខណ្ឌ', sublabel: 'Non-compliance penalties', icon: FaExclamationTriangle, tone: 'red', color: 'color-red' },
    { key: 'principalOutstanding', label: 'ប្រាក់ដើមនៅសល់', sublabel: 'Principal outstanding', icon: FaWallet, tone: 'indigo', color: 'color-purple' },
    { key: 'interestOutstanding', label: 'ការប្រាក់នៅសល់', sublabel: 'Interest outstanding', icon: FaChartLine, tone: 'orange', color: 'color-orange' },
    { key: 'penaltyOutstanding', label: 'ពិន័យនៅសល់', sublabel: 'Penalties outstanding', icon: FaExclamationTriangle, tone: 'red', color: 'color-red' },
    { key: 'lostModeDeviceCount', label: 'ឧបករណ៍ Lost បច្ចុប្បន្ន', sublabel: 'Devices currently in Lost Mode', icon: FaMobileAlt, tone: 'red', color: 'color-red', numeric: true },
];

function AnimatedNumber({ value, numeric = false, duration = 620 }) {
    const target = Number(value || 0);
    const [displayValue, setDisplayValue] = useState(target);
    const previousRef = useRef(target);

    useEffect(() => {
        const prefersReduced = typeof window !== 'undefined'
            && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        const start = previousRef.current;

        if (prefersReduced || Math.abs(target - start) < 0.001) {
            previousRef.current = target;
            const rafId = window.requestAnimationFrame(() => setDisplayValue(target));
            return () => window.cancelAnimationFrame(rafId);
        }

        let frameId = 0;
        let startTime = 0;

        const step = (timestamp) => {
            if (!startTime) startTime = timestamp;
            const elapsed = timestamp - startTime;
            const progress = Math.min(1, elapsed / duration);
            const eased = 1 - Math.pow(1 - progress, 3);
            const current = start + (target - start) * eased;
            setDisplayValue(current);

            if (progress < 1) {
                frameId = window.requestAnimationFrame(step);
            } else {
                previousRef.current = target;
                setDisplayValue(target);
            }
        };

        frameId = window.requestAnimationFrame(step);
        return () => {
            window.cancelAnimationFrame(frameId);
            previousRef.current = target;
        };
    }, [target, duration]);

    return <>{numeric ? formatCount(displayValue) : money(displayValue)}</>;
}

function MetricCard({ card, value, index, loading, onOpen }) {
    const Icon = card.icon;
    const openCard = () => {
        if (!loading) onOpen(card);
    };
    const handleKeyDown = (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            openCard();
        }
    };
    return (
        <article
            className={`exec-card exec-card-static exec-card-clickable tone-${card.tone} dashboard-enter ${loading ? 'is-loading' : ''}`}
            style={{ animationDelay: `${index * 45}ms` }}
            role="button"
            tabIndex={loading ? -1 : 0}
            aria-label={`Open ${card.sublabel} details`}
            onClick={openCard}
            onKeyDown={handleKeyDown}
        >
            <span className="card-accent-bar" aria-hidden="true" />
            <span className="card-sheen" aria-hidden="true" />
            <div className="exec-card-header">
                <span className="card-label">{card.label}</span>
                <span className={`exec-card-icon icon-${card.tone}`}>
                    <Icon aria-hidden="true" />
                </span>
            </div>
            <div className={`card-value ${card.color}`}>
                {loading ? (
                    <span className="skeleton-value" aria-hidden="true" />
                ) : (
                    <AnimatedNumber value={value} numeric={card.numeric} />
                )}
            </div>
            <div className="exec-card-footer">
                <span>{card.sublabel}</span>
                <span className={`metric-dot dot-tone-${card.tone}`} aria-hidden="true" />
            </div>
        </article>
    );
}

function formatTransactionMoney(value, currency = 'USD') {
    const amount = Number(value || 0);
    if (currency === 'KHR') {
        return `៛${amount.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
    }
    return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function DashboardTransactionsList({ entries, loading, error, filterLabel }) {
    return (
        <section className="chart-card dashboard-transactions-card dashboard-enter">
            <ChartHeading
                icon={FaReceipt}
                title="# Transactions"
                subtitle={filterLabel}
                iconClass="green-icon"
                rightSlot={!loading && !error
                    ? <span className="dashboard-transaction-total">{formatCount(entries.length)} total</span>
                    : null}
            />
            {error ? (
                <p role="alert" className="dashboard-alert">
                    មិនអាចទាញយក Transactions បាន៖ {error}
                </p>
            ) : loading ? (
                <p role="status" className="dashboard-transactions-message">កំពុងផ្ទុក Transactions...</p>
            ) : entries.length === 0 ? (
                <p className="dashboard-transactions-message">មិនមាន Transactions ក្នុងលក្ខខណ្ឌស្វែងរកនេះទេ។</p>
            ) : (
                <div className="dashboard-transactions-scroll">
                    {entries.map((entry, index) => (
                        <article className="dashboard-transaction-item" key={entry._id || entry.receiptNumber}>
                            <div className="dashboard-transaction-main">
                                <span className="dashboard-transaction-index">#{index + 1}</span>
                                <strong className="dashboard-transaction-receipt">{entry.receiptNumber || '—'}</strong>
                                <span className={`dashboard-transaction-type ${
                                    entry.type === 'income' ? 'income' : 'expense'
                                }`}>
                                    {entry.type === 'income'
                                        ? <FaArrowDown aria-hidden="true" />
                                        : <FaArrowUp aria-hidden="true" />}
                                    {entry.type === 'income' ? 'Income' : 'Expense'}
                                </span>
                                <strong className={`dashboard-transaction-amount ${
                                    entry.type === 'income' ? 'dashboard-transaction-income' : 'dashboard-transaction-expense'
                                }`}>
                                    {entry.type === 'income' ? '+' : '−'}
                                    {formatTransactionMoney(entry.amount, entry.currency || 'USD')}
                                </strong>
                            </div>
                            <p className="dashboard-transaction-accounts">
                                {entry.fromAccount || entry.customer || '—'} <span aria-hidden="true">→</span> {entry.toAccount || '—'}
                                <span className="dashboard-transaction-time">{entry.time || '—'}</span>
                            </p>
                            {(entry.description || entry.reference) && (
                                <div className="dashboard-transaction-meta">
                                    {entry.description && <span title={entry.description}>Description: {entry.description}</span>}
                                    {entry.reference && <span title={entry.reference}>Reference: {entry.reference}</span>}
                                </div>
                            )}
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

function ChartHeading({ icon: Icon, title, subtitle, iconClass = 'green-icon', rightSlot = null }) {
    return (
        <div className="c-head-row">
            <div className="c-title-box">
                <div className="title-icon-line">
                    <span className={`mini-icon ${iconClass}`}><Icon aria-hidden="true" /></span>
                    <h3>{title}</h3>
                </div>
                <span className="c-subtitle">{subtitle}</span>
            </div>
            {rightSlot}
        </div>
    );
}

function getPointX(index, count, left, width) {
    return count < 2 ? left + width / 2 : left + (index / (count - 1)) * width;
}

function getPointCoords(points, key, maxValue, bounds) {
    return points.map((point, index) => ({
        x: getPointX(index, points.length, bounds.left, bounds.width),
        y: bounds.top + bounds.height - ((point[key] || 0) / maxValue) * bounds.height,
        value: point[key] || 0,
        date: point.date,
    }));
}

function buildSmoothPath(coords) {
    if (!coords.length) return '';
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    if (coords.length === 2) {
        return `M ${coords[0].x} ${coords[0].y} L ${coords[1].x} ${coords[1].y}`;
    }

    let path = `M ${coords[0].x} ${coords[0].y}`;
    for (let i = 0; i < coords.length - 1; i += 1) {
        const p0 = coords[Math.max(0, i - 1)];
        const p1 = coords[i];
        const p2 = coords[i + 1];
        const p3 = coords[Math.min(coords.length - 1, i + 2)];

        const cp1x = p1.x + (p2.x - p0.x) / 6;
        const cp1y = p1.y + (p2.y - p0.y) / 6;
        const cp2x = p2.x - (p3.x - p1.x) / 6;
        const cp2y = p2.y - (p3.y - p1.y) / 6;

        path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return path;
}

function buildSmoothAreaPath(coords, baselineY) {
    if (coords.length < 2) return '';
    const linePath = buildSmoothPath(coords);
    const last = coords[coords.length - 1];
    const first = coords[0];
    return `${linePath} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
}

function formatChartDate(value, granularity) {
    if (granularity === 'year') return value;
    if (granularity === 'month') {
        const [year, month] = value.split('-');
        return `${month}/${year.slice(2)}`;
    }
    return value.slice(5);
}

const MONEY_FLOW_BOUNDS = { left: 54, top: 18, width: 728, height: 164 };

function MoneyFlowChart({
    points,
    granularity,
    onGranularityChange,
    chartMode,
    onChartModeChange,
    animationKey,
}) {
    const bounds = MONEY_FLOW_BOUNDS;
    const baselineY = bounds.top + bounds.height;
    const maxValue = Math.max(1, ...points.flatMap(({ disbursed, collected }) => [disbursed, collected]));
    const barGroupWidth = Math.max(1, Math.min(20, (bounds.width / Math.max(points.length, 1)) * 0.7));
    const barGap = Math.min(1, barGroupWidth * 0.1);
    const barWidth = Math.max(0.5, (barGroupWidth - barGap) / 2);
    const labelIndexes = points.length <= 6
        ? points.map((_, index) => index)
        : [...new Set([0, Math.round((points.length - 1) / 3), Math.round((points.length - 1) * 2 / 3), points.length - 1])];
    const hasData = points.some((point) => point.disbursed || point.collected);

    const disbursedCoords = useMemo(() => getPointCoords(points, 'disbursed', maxValue, bounds), [points, maxValue, bounds]);
    const collectedCoords = useMemo(() => getPointCoords(points, 'collected', maxValue, bounds), [points, maxValue, bounds]);
    const [hoverIndex, setHoverIndex] = useState(null);

    useEffect(() => {
        setHoverIndex(null);
    }, [points]);

    const handleMouseMove = (event) => {
        if (!points.length) return;
        const rect = event.currentTarget.getBoundingClientRect();
        const svgX = ((event.clientX - rect.left) / rect.width) * 800;
        let closestIndex = 0;
        let minDistance = Infinity;
        for (let i = 0; i < points.length; i += 1) {
            const x = getPointX(i, points.length, bounds.left, bounds.width);
            const dist = Math.abs(svgX - x);
            if (dist < minDistance) {
                minDistance = dist;
                closestIndex = i;
            }
        }
        setHoverIndex(closestIndex);
    };

    const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
    const hoveredDisbursed = hoverIndex !== null ? disbursedCoords[hoverIndex] : null;
    const hoveredCollected = hoverIndex !== null ? collectedCoords[hoverIndex] : null;
    const tooltipAlignRight = hoveredDisbursed && hoveredDisbursed.x > 520;

    return (
        <section className="chart-card dashboard-panel dashboard-enter" style={{ animationDelay: '180ms' }}>
            <ChartHeading
                icon={FaChartLine}
                title="លំហូរប្រាក់ចេញ និងចូល"
                subtitle="Disbursed principal compared with confirmed collections"
                rightSlot={(
                    <div className="money-flow-controls">
                        <CustomSelect
                            value={granularity}
                            onChange={onGranularityChange}
                            options={[
                                { value: 'day', label: 'តាមថ្ងៃ' },
                                { value: 'month', label: 'តាមខែ' },
                                { value: 'year', label: 'តាមឆ្នាំ' },
                            ]}
                            ariaLabel="Group money flow by day, month, or year"
                            className="money-flow-granularity"
                        />
                        <CustomSelect
                            value={chartMode}
                            onChange={onChartModeChange}
                            options={[
                                { value: 'both', label: 'បង្ហាញទាំង ២' },
                                { value: 'line', label: 'បង្ហាញក្រាបខ្សែ' },
                                { value: 'bar', label: 'បង្ហាញក្រាបសសរ' },
                            ]}
                            ariaLabel="Choose money flow chart display"
                            className="money-flow-mode"
                        />
                        <div className="custom-legend">
                            <span className="legend-badge legend-pill-blue">
                                <i className="legend-dot dot-blue" />
                                <span>ប្រាក់ចេញ</span>
                            </span>
                            <span className="legend-badge legend-pill-green">
                                <i className="legend-dot dot-green" />
                                <span>ប្រាក់ចូល</span>
                            </span>
                        </div>
                    </div>
                )}
            />
            <div className="line-canvas-box dashboard-line-chart">
                {points.length === 0 ? (
                    <div className="chart-empty">មិនមានទិន្នន័យក្នុងចន្លោះថ្ងៃនេះទេ</div>
                ) : (
                    <>
                        <svg
                            key={animationKey}
                            viewBox="0 0 800 220"
                            preserveAspectRatio="none"
                            role="img"
                            aria-label="Money out and money in over time"
                            onMouseMove={handleMouseMove}
                            onMouseLeave={() => setHoverIndex(null)}
                            className="interactive-flow-svg"
                        >
                            <defs>
                                <linearGradient id="dashOutArea" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.24" />
                                    <stop offset="100%" stopColor="#3b82f6" stopOpacity="0.01" />
                                </linearGradient>
                                <linearGradient id="dashInArea" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="0%" stopColor="#10b981" stopOpacity="0.26" />
                                    <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                                </linearGradient>
                            </defs>

                            {[0, 1, 2, 3].map((step) => {
                                const y = bounds.top + (bounds.height / 3) * step;
                                const value = maxValue * (1 - step / 3);
                                return (
                                    <g key={step}>
                                        <line x1={bounds.left} x2="790" y1={y} y2={y} className="chart-grid-line" />
                                        <text x="46" y={y + 4} textAnchor="end" className="chart-axis-label">{compactMoney(value)}</text>
                                    </g>
                                );
                            })}

                            {chartMode !== 'bar' && hasData && points.length > 1 && (
                                <>
                                    <path d={buildSmoothAreaPath(disbursedCoords, baselineY)} fill="url(#dashOutArea)" className="chart-area-fade" />
                                    <path d={buildSmoothAreaPath(collectedCoords, baselineY)} fill="url(#dashInArea)" className="chart-area-fade" />
                                </>
                            )}

                            {chartMode !== 'line' && hasData && points.map((point, index) => {
                                const dCoord = disbursedCoords[index];
                                const cCoord = collectedCoords[index];
                                return (
                                    <g key={`flow-bars-${point.date}`} className="flow-chart-bars">
                                        <rect
                                            x={dCoord.x - barGap / 2 - barWidth}
                                            y={dCoord.y}
                                            width={barWidth}
                                            height={baselineY - dCoord.y}
                                            className="flow-chart-bar flow-chart-bar-out"
                                        >
                                            <title>{`${point.date}: ប្រាក់ចេញ ${money(point.disbursed)}`}</title>
                                        </rect>
                                        <rect
                                            x={dCoord.x + barGap / 2}
                                            y={cCoord.y}
                                            width={barWidth}
                                            height={baselineY - cCoord.y}
                                            className="flow-chart-bar flow-chart-bar-in"
                                        >
                                            <title>{`${point.date}: ប្រាក់ចូល ${money(point.collected)}`}</title>
                                        </rect>
                                    </g>
                                );
                            })}

                            {chartMode !== 'bar' && hasData && (
                                <>
                                    <path
                                        d={buildSmoothPath(disbursedCoords)}
                                        className="chart-line chart-line-out"
                                    />
                                    <path
                                        d={buildSmoothPath(collectedCoords)}
                                        className="chart-line chart-line-in"
                                    />
                                </>
                            )}

                            {hoverIndex !== null && hoveredDisbursed && (
                                <line
                                    x1={hoveredDisbursed.x}
                                    x2={hoveredDisbursed.x}
                                    y1={bounds.top}
                                    y2={baselineY}
                                    className="chart-hover-guide"
                                />
                            )}

                            {points.map((point, index) => {
                                const dCoord = disbursedCoords[index];
                                const cCoord = collectedCoords[index];
                                const isActive = hoverIndex === index;
                                return (
                                    <g key={point.date}>
                                        {chartMode !== 'bar' && hasData && (
                                            <>
                                                {isActive && (
                                                    <>
                                                        <circle cx={dCoord.x} cy={dCoord.y} r="9" className="chart-point-halo halo-out" />
                                                        <circle cx={cCoord.x} cy={cCoord.y} r="9" className="chart-point-halo halo-in" />
                                                    </>
                                                )}
                                                <circle
                                                    cx={dCoord.x}
                                                    cy={dCoord.y}
                                                    r={isActive ? 5.5 : 3.5}
                                                    className="chart-point chart-point-out"
                                                >
                                                    <title>{`${point.date}: Disbursed ${money(point.disbursed)}`}</title>
                                                </circle>
                                                <circle
                                                    cx={cCoord.x}
                                                    cy={cCoord.y}
                                                    r={isActive ? 5.5 : 3.5}
                                                    className="chart-point chart-point-in"
                                                >
                                                    <title>{`${point.date}: Collected ${money(point.collected)}`}</title>
                                                </circle>
                                            </>
                                        )}
                                        {labelIndexes.includes(index) && (
                                            <text
                                                x={dCoord.x}
                                                y="207"
                                                textAnchor="middle"
                                                className={`chart-axis-label ${isActive ? 'chart-axis-active' : ''}`}
                                            >
                                                {formatChartDate(point.date, granularity)}
                                            </text>
                                        )}
                                    </g>
                                );
                            })}
                        </svg>

                        {hoveredPoint && hoveredDisbursed && hoveredCollected && (
                            <div
                                className="chart-floating-tooltip"
                                style={{
                                    left: `${(hoveredDisbursed.x / 800) * 100}%`,
                                    top: `${Math.max(8, Math.min(58, (Math.min(hoveredDisbursed.y, hoveredCollected.y) / 220) * 100))}%`,
                                    transform: tooltipAlignRight
                                        ? 'translate(calc(-100% - 14px), -18%)'
                                        : 'translate(14px, -18%)',
                                }}
                            >
                                <div className="tooltip-date">{hoveredPoint.date}</div>
                                <div className="tooltip-row">
                                    <span className="tooltip-label"><i className="legend-dot dot-blue" /> ប្រាក់ចេញ</span>
                                    <strong className="tooltip-val-blue">{money(hoveredPoint.disbursed)}</strong>
                                </div>
                                <div className="tooltip-row">
                                    <span className="tooltip-label"><i className="legend-dot dot-green" /> ប្រាក់ចូល</span>
                                    <strong className="tooltip-val-green">{money(hoveredPoint.collected)}</strong>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}

function StatusDonut({ groups }) {
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    const radius = 62;
    const circumference = 2 * Math.PI * radius;
    const [hoveredId, setHoveredId] = useState(null);
    let offset = 0;

    const hoveredGroup = groups.find((group) => group.id === hoveredId) || null;
    const centerValue = hoveredGroup ? hoveredGroup.count : total;
    const centerLabel = hoveredGroup
        ? `${hoveredGroup.label} · ${hoveredGroup.percent.toFixed(0)}%`
        : 'Contracts';

    return (
        <section className="chart-card dashboard-panel dashboard-enter" style={{ animationDelay: '240ms' }}>
            <ChartHeading
                icon={FaRedoAlt}
                title="ស្ថានភាពកិច្ចសន្យា"
                subtitle="New · Redeem · Renew"
                iconClass="purple-icon"
            />
            <div className="donut-layout">
                <svg className="donut-chart" viewBox="0 0 180 180" role="img" aria-label="Contract status breakdown">
                    <circle cx="90" cy="90" r={radius} className="donut-track" />
                    {groups.filter(({ count }) => count > 0).map((group) => {
                        const length = total > 0 ? (group.count / total) * circumference : 0;
                        const isHovered = hoveredId === group.id;
                        const isDimmed = hoveredId !== null && !isHovered;
                        const segment = (
                            <circle
                                key={group.id}
                                cx="90"
                                cy="90"
                                r={radius}
                                className={`donut-segment ${isHovered ? 'is-hovered' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                                stroke={group.color}
                                strokeDasharray={`${length} ${circumference - length}`}
                                strokeDashoffset={-offset}
                                onMouseEnter={() => setHoveredId(group.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                <title>{`${group.label}: ${formatCount(group.count)}`}</title>
                            </circle>
                        );
                        offset += length;
                        return segment;
                    })}
                    <text x="90" y="84" textAnchor="middle" className="donut-total">{formatCount(centerValue)}</text>
                    <text x="90" y="104" textAnchor="middle" className="donut-caption">{centerLabel}</text>
                </svg>
                <div className="chart-legend-list">
                    {groups.map((group) => {
                        const pct = total > 0 ? Math.round((group.count / total) * 100) : 0;
                        const isHovered = hoveredId === group.id;
                        return (
                            <div
                                className={`chart-legend-card ${isHovered ? 'is-active' : ''}`}
                                key={group.id}
                                onMouseEnter={() => setHoveredId(group.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                <div className="chart-legend-row">
                                    <span className="chart-legend-name">
                                        <i className="chart-legend-swatch" style={{ backgroundColor: group.color }} />
                                        {group.label}
                                    </span>
                                    <strong>{formatCount(group.count)}</strong>
                                </div>
                                <div className="legend-mini-bar">
                                    <span
                                        className="legend-mini-fill"
                                        style={{ width: `${pct}%`, backgroundColor: group.color }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}

function buildPieSlicePath(cx, cy, radius, startAngle, endAngle) {
    const pointAt = (angle) => {
        const radians = (angle * Math.PI) / 180;
        return {
            x: cx + radius * Math.cos(radians),
            y: cy + radius * Math.sin(radians),
        };
    };
    const span = endAngle - startAngle;
    const start = pointAt(startAngle);
    const end = pointAt(endAngle);
    if (span >= 359.999) {
        const middle = pointAt(startAngle + 180);
        return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 1 1 ${middle.x} ${middle.y} A ${radius} ${radius} 0 1 1 ${end.x} ${end.y} Z`;
    }
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${span > 180 ? 1 : 0} 1 ${end.x} ${end.y} Z`;
}

function DeviceModelPie({ groups, statusFilter, onStatusFilterChange }) {
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    const [hoveredId, setHoveredId] = useState(null);
    let startAngle = -90;

    useEffect(() => {
        setHoveredId(null);
    }, [groups]);

    return (
        <section className="chart-card dashboard-panel dashboard-enter" style={{ animationDelay: '360ms' }}>
            <ChartHeading
                icon={FaMobileAlt}
                title="ម៉ូដែលទូរស័ព្ទ"
                subtitle="Phone models by contract status"
                iconClass="orange-icon"
                rightSlot={(
                    <CustomSelect
                        value={statusFilter}
                        onChange={onStatusFilterChange}
                        options={[
                            { value: 'activated', label: 'Activated' },
                            { value: 'all', label: 'ទាំងអស់ (Activated + Redeem)' },
                        ]}
                        ariaLabel="Filter phone models by contract status"
                        className="device-model-filter"
                    />
                )}
            />
            <div className="donut-layout">
                <svg className="device-model-pie-chart" viewBox="0 0 180 180" role="img" aria-label="Phone models by contract count">
                    {groups.filter(({ count }) => count > 0).map((group) => {
                        const span = total > 0 ? (group.count / total) * 360 : 0;
                        const endAngle = startAngle + span;
                        const isHovered = hoveredId === group.id;
                        const isDimmed = hoveredId !== null && !isHovered;
                        const segment = (
                            <path
                                key={group.id}
                                d={buildPieSlicePath(90, 90, 78, startAngle, endAngle)}
                                className={`device-model-pie-slice ${isHovered ? 'is-hovered' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                                fill={group.color}
                                onMouseEnter={() => setHoveredId(group.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                <title>{`${group.label}: ${formatCount(group.count)} (${Math.round((group.count / total) * 100)}%)`}</title>
                            </path>
                        );
                        startAngle = endAngle;
                        return segment;
                    })}
                </svg>
                {groups.length > 0 ? (
                    <div className="chart-legend-list model-legend-list">
                        {groups.map((group) => {
                            const percent = total > 0 ? Math.round((group.count / total) * 100) : 0;
                            const isHovered = hoveredId === group.id;
                            return (
                                <div
                                    className={`chart-legend-card ${isHovered ? 'is-active' : ''}`}
                                    key={group.id}
                                    onMouseEnter={() => setHoveredId(group.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                >
                                    <div className="chart-legend-row">
                                        <span className="chart-legend-name">
                                            <i className="chart-legend-swatch" style={{ backgroundColor: group.color }} />
                                            {group.label}
                                        </span>
                                        <strong>{formatCount(group.count)}</strong>
                                    </div>
                                    <div className="legend-mini-bar">
                                        <span
                                            className="legend-mini-fill"
                                            style={{ width: `${percent}%`, backgroundColor: group.color }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                ) : (
                    <p className="model-empty-state">មិនមានទិន្នន័យម៉ូដែលទូរស័ព្ទក្នុងស្ថានភាពនេះទេ។</p>
                )}
            </div>
        </section>
    );
}

function pointOnArc(cx, cy, radius, angle) {
    const radians = (angle * Math.PI) / 180;
    return { x: cx + radius * Math.cos(radians), y: cy - radius * Math.sin(radians) };
}

function DeviceGauge({ groups }) {
    const total = groups.reduce((sum, group) => sum + group.count, 0);
    const radius = 78;
    const [hoveredId, setHoveredId] = useState(null);
    let consumed = 0;

    const hoveredGroup = groups.find((group) => group.id === hoveredId) || null;
    const centerCount = hoveredGroup ? hoveredGroup.count : total;
    const centerPct = hoveredGroup && total > 0 ? Math.round((hoveredGroup.count / total) * 100) : null;
    const centerLabel = hoveredGroup ? `${hoveredGroup.label} (${centerPct}%)` : 'Devices';

    return (
        <section className="chart-card dashboard-panel dashboard-enter" style={{ animationDelay: '300ms' }}>
            <ChartHeading
                icon={FaMobileAlt}
                title="ស្ថានភាពឧបករណ៍"
                subtitle="Device enrollment status · Current"
                iconClass="orange-icon"
            />
            <div className="device-gauge-wrap">
                <svg viewBox="0 0 240 150" role="img" aria-label="Device enrollment status">
                    <path d="M 42 126 A 78 78 0 0 1 198 126" className="gauge-track" />
                    {groups.filter(({ count }) => count > 0).map((group) => {
                        const span = total > 0 ? (group.count / total) * 180 : 0;
                        const start = pointOnArc(120, 126, radius, 180 - consumed);
                        const end = pointOnArc(120, 126, radius, 180 - consumed - span);
                        const path = `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${span > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
                        consumed += span;
                        const isHovered = hoveredId === group.id;
                        const isDimmed = hoveredId !== null && !isHovered;
                        return (
                            <path
                                key={group.id}
                                d={path}
                                pathLength="1"
                                className={`gauge-segment gauge-segment-animated ${isHovered ? 'is-hovered' : ''} ${isDimmed ? 'is-dimmed' : ''}`}
                                stroke={group.color}
                                onMouseEnter={() => setHoveredId(group.id)}
                                onMouseLeave={() => setHoveredId(null)}
                            >
                                <title>{`${group.label}: ${formatCount(group.count)}`}</title>
                            </path>
                        );
                    })}
                    <text x="120" y="98" textAnchor="middle" className="gauge-total">{formatCount(centerCount)}</text>
                    <text x="120" y="118" textAnchor="middle" className="gauge-caption">{centerLabel}</text>
                </svg>
                <div className="device-legend">
                    {groups.map((group) => (
                        <div
                            className={`device-legend-item ${hoveredId === group.id ? 'is-active' : ''}`}
                            key={group.id}
                            onMouseEnter={() => setHoveredId(group.id)}
                            onMouseLeave={() => setHoveredId(null)}
                        >
                            <span className="chart-legend-name">
                                <i className="chart-legend-swatch" style={{ backgroundColor: group.color }} />
                                {group.label}
                            </span>
                            <strong>{formatCount(group.count)}</strong>
                        </div>
                    ))}
                </div>
            </div>
        </section>
    );
}

function formatBarPeriodLabel(value, granularity) {
    if (granularity === 'year') return value;
    if (granularity === 'month') {
        const [year, month] = value.split('-');
        return `${month}/${year}`;
    }
    const [, month, day] = value.split('-');
    return `${day}/${month}`;
}

function formatBarPeriodFull(value, granularity) {
    if (granularity === 'year') return `ឆ្នាំ ${value}`;
    if (granularity === 'month') {
        const [year, month] = value.split('-');
        return `ខែ ${month}/${year}`;
    }
    return `ថ្ងៃ ${value}`;
}

function ContractBarChart({
    series,
    counts,
    metricMode,
    onMetricModeChange,
    onGranularityChange,
    animationKey,
}) {
    const {
        granularity,
        points,
        amounts = { total: 0, new: 0, renewed: 0 },
        spanDays = 0,
    } = series;
    const [hoverIndex, setHoverIndex] = useState(null);

    useEffect(() => {
        setHoverIndex(null);
    }, [points, granularity, metricMode]);

    const keys = metricMode === 'money'
        ? ['disbursedAmount', 'newDisbursedAmount', 'renewedDisbursedAmount']
        : ['total', 'new', 'renewed'];
    const summaryValues = metricMode === 'money' ? amounts : counts;
    const formatBarValue = metricMode === 'money' ? compactMoney : formatCount;
    const rawMax = Math.max(1, ...points.flatMap((point) => keys.map((key) => point[key] || 0)));
    const yTicks = [rawMax, Math.ceil(rawMax / 2), 0];
    const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
    const prevPoint = hoverIndex !== null && hoverIndex > 0 ? points[hoverIndex - 1] : null;
    const getComparisonValue = (point) => metricMode === 'money' ? point.disbursedAmount : point.total;

    let diffPct = null;
    if (hoveredPoint && prevPoint && getComparisonValue(prevPoint) > 0) {
        diffPct = Math.round(
            ((getComparisonValue(hoveredPoint) - getComparisonValue(prevPoint)) / getComparisonValue(prevPoint)) * 100,
        );
    }

    return (
        <section className="chart-card dashboard-panel dashboard-enter compare-chart-card" style={{ animationDelay: '340ms' }}>
            <ChartHeading
                icon={FaUsers}
                title="ប្រៀបធៀបចំនួនកិច្ចសន្យាអតិថិជនតាមរយៈពេល"
                subtitle="ប្រៀបធៀបចំនួនកិច្ចសន្យា ឬទឹកប្រាក់បញ្ចេញ តាមថ្ងៃ ខែ និងឆ្នាំ"
                iconClass="blue-icon"
                rightSlot={(
                    <div className="compare-header-controls">
                        <div className="custom-legend">
                            <span className="legend-badge legend-pill-blue">
                                <i className="legend-dot dot-blue" />
                                <span>សរុប ({formatBarValue(summaryValues.total)})</span>
                            </span>
                            <span className="legend-badge legend-pill-green">
                                <i className="legend-dot dot-green" />
                                <span>ថ្មី ({formatBarValue(summaryValues.new)})</span>
                            </span>
                            <span className="legend-badge legend-pill-purple">
                                <i className="legend-dot dot-purple" />
                                <span>ដាក់ឡើងវិញ ({formatBarValue(summaryValues.renewed)})</span>
                            </span>
                        </div>
                        <div className="timeframe-switch" role="group" aria-label="Contract chart value type">
                            {[
                                { id: 'count', label: 'ចំនួន' },
                                { id: 'money', label: 'ទឹកប្រាក់' },
                            ].map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    aria-pressed={metricMode === option.id}
                                    className={`btn-timeframe ${metricMode === option.id ? 'active' : ''}`}
                                    onClick={() => onMetricModeChange(option.id)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                        <div className="timeframe-switch" role="group" aria-label="Bar chart period grouping">
                            {[
                                { id: 'day', label: 'តាមថ្ងៃ' },
                                { id: 'month', label: 'តាមខែ' },
                                { id: 'year', label: 'តាមឆ្នាំ' },
                            ].map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    className={`btn-timeframe ${granularity === option.id ? 'active' : ''}`}
                                    disabled={spanDays > 730 && option.id !== 'year'}
                                    onClick={() => onGranularityChange(option.id)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            />

            <div className="compare-bars-shell">
                {points.length === 0 ? (
                    <div className="chart-empty">មិនមានទិន្នន័យកិច្ចសន្យាក្នុងចន្លោះថ្ងៃនេះទេ</div>
                ) : (
                    <>
                        <div className="compare-y-axis" aria-hidden="true">
                            {yTicks.map((tick, idx) => (
                                <span key={`${tick}-${idx}`}>{formatBarValue(tick)}</span>
                            ))}
                        </div>

                        <div className="compare-bars-scroll">
                            <div
                                key={`${animationKey}-${granularity}`}
                                className="compare-bars-plot"
                                style={{ '--period-count': points.length }}
                                role="img"
                                aria-label={`${metricMode === 'money' ? 'Contract disbursement amounts' : 'Contract counts'} bar chart`}
                            >
                                <div className="compare-grid-lines" aria-hidden="true">
                                    <span />
                                    <span />
                                    <span />
                                </div>

                                {points.map((point, index) => {
                                    const isActive = hoverIndex === index;
                                    const seriesBars = [
                                        {
                                            id: 'total',
                                            label: 'សរុប',
                                            value: metricMode === 'money' ? point.disbursedAmount : point.total,
                                            gradient: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 100%)',
                                            shadow: 'rgba(37, 99, 235, 0.25)',
                                        },
                                        {
                                            id: 'new',
                                            label: 'ថ្មី',
                                            value: metricMode === 'money' ? point.newDisbursedAmount : point.new,
                                            gradient: 'linear-gradient(180deg, #34d399 0%, #059669 100%)',
                                            shadow: 'rgba(5, 150, 105, 0.25)',
                                        },
                                        {
                                            id: 'renewed',
                                            label: 'ដាក់ឡើងវិញ',
                                            value: metricMode === 'money' ? point.renewedDisbursedAmount : point.renewed,
                                            gradient: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 100%)',
                                            shadow: 'rgba(124, 58, 237, 0.25)',
                                        },
                                    ];

                                    return (
                                        <div
                                            key={point.date}
                                            className={`compare-period-col ${isActive ? 'is-active' : ''}`}
                                            onMouseEnter={() => setHoverIndex(index)}
                                            onMouseLeave={() => setHoverIndex(null)}
                                        >
                                            <div className="compare-group-bars">
                                                {seriesBars.map((bar, barIdx) => {
                                                    const heightPct = bar.value > 0
                                                        ? Math.max(6, (bar.value / rawMax) * 100)
                                                        : 0;
                                                    return (
                                                        <div className="compare-bar-slot" key={bar.id}>
                                                            {bar.value > 0 && (
                                                                <span className={`compare-bar-num ${metricMode === 'money' ? 'is-money' : ''}`}>
                                                                    {formatBarValue(bar.value)}
                                                                </span>
                                                            )}
                                                            <div className="compare-bar-track">
                                                                <div
                                                                    className="compare-bar-fill"
                                                                    style={{
                                                                        height: `${heightPct}%`,
                                                                        background: bar.gradient,
                                                                        boxShadow: bar.value > 0 ? `0 4px 10px -3px ${bar.shadow}` : 'none',
                                                                        animationDelay: `${Math.min(index * 35 + barIdx * 30, 420)}ms`,
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                            <span className="compare-period-label">
                                                {formatBarPeriodLabel(point.date, granularity)}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {hoveredPoint && (
                            <div className="compare-floating-summary" role="status">
                                <div className="compare-tooltip-head">
                                    <strong>{formatBarPeriodFull(hoveredPoint.date, granularity)}</strong>
                                    {diffPct !== null && (
                                        <span className={`compare-delta-badge ${diffPct >= 0 ? 'delta-up' : 'delta-down'}`}>
                                            {diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`} ធៀបមុន
                                        </span>
                                    )}
                                </div>
                                <div className="compare-tooltip-stats">
                                    <span><i className="legend-dot dot-blue" /> សរុប: <strong>{formatCount(hoveredPoint.total)} · {money(hoveredPoint.disbursedAmount)}</strong></span>
                                    <span><i className="legend-dot dot-green" /> ថ្មី: <strong>{formatCount(hoveredPoint.new)} · {money(hoveredPoint.newDisbursedAmount)}</strong></span>
                                    <span><i className="legend-dot dot-purple" /> ដាក់ឡើងវិញ: <strong>{formatCount(hoveredPoint.renewed)} · {money(hoveredPoint.renewedDisbursedAmount)}</strong></span>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}

function CashflowBarChart({ series, onGranularityChange, animationKey }) {
    const { granularity, points, cashTotals, spanDays = 0 } = series;
    const [hoverIndex, setHoverIndex] = useState(null);
    const categories = [
        {
            id: 'received',
            label: 'ទទួលបាន',
            pointKey: 'receivedAmount',
            total: cashTotals.received,
            gradient: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 100%)',
            shadow: 'rgba(37, 99, 235, 0.25)',
            dot: 'dot-blue',
        },
        {
            id: 'principal',
            label: 'បង់ដើម',
            pointKey: 'principalPaidAmount',
            total: cashTotals.principal,
            gradient: 'linear-gradient(180deg, #34d399 0%, #059669 100%)',
            shadow: 'rgba(5, 150, 105, 0.25)',
            dot: 'dot-green',
        },
        {
            id: 'redeem',
            label: 'លោះ',
            pointKey: 'redeemPrincipalAmount',
            total: cashTotals.redeem,
            gradient: 'linear-gradient(180deg, #a78bfa 0%, #7c3aed 100%)',
            shadow: 'rgba(124, 58, 237, 0.25)',
            dot: 'dot-purple',
        },
        {
            id: 'renewal',
            label: 'ដាក់ឡើងវិញ',
            pointKey: 'renewedDisbursedAmount',
            total: cashTotals.renewal,
            gradient: 'linear-gradient(180deg, #fbbf24 0%, #d97706 100%)',
            shadow: 'rgba(217, 119, 6, 0.25)',
            dot: 'dot-orange',
        },
        {
            id: 'nonCompliance',
            label: 'ខុសលក្ខខណ្ឌ',
            pointKey: 'nonComplianceAmount',
            total: cashTotals.nonCompliance,
            gradient: 'linear-gradient(180deg, #fb7185 0%, #e11d48 100%)',
            shadow: 'rgba(225, 29, 72, 0.25)',
            dot: 'dot-red',
        },
    ];
    const rawMax = Math.max(1, ...points.flatMap((point) => (
        categories.map(({ pointKey }) => Number(point[pointKey]) || 0)
    )));
    const yTicks = [rawMax, Math.ceil(rawMax / 2), 0];
    const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
    const previousPoint = hoverIndex !== null && hoverIndex > 0 ? points[hoverIndex - 1] : null;
    const previousReceived = Number(previousPoint?.receivedAmount) || 0;
    const received = Number(hoveredPoint?.receivedAmount) || 0;
    const receivedChange = previousReceived > 0
        ? Math.round(((received - previousReceived) / previousReceived) * 100)
        : null;

    useEffect(() => {
        setHoverIndex(null);
    }, [points, granularity]);

    return (
        <section className="chart-card dashboard-panel dashboard-enter compare-chart-card dashboard-cashflow-chart">
            <ChartHeading
                icon={FaCoins}
                title="ប្រៀបធៀបទឹកប្រាក់ទទួលបាន និងប្រភេទបង់ប្រាក់តាមរយៈពេល"
                subtitle="ទឹកប្រាក់សរុប បង់ដើម លោះ ដាក់ឡើងវិញ និងខុសលក្ខខណ្ឌ"
                iconClass="green-icon"
                rightSlot={(
                    <div className="compare-header-controls">
                        <div className="custom-legend">
                            {categories.map((category) => (
                                <span key={category.id} className="legend-badge">
                                    <i className={`legend-dot ${category.dot}`} />
                                    <span>{category.label} ({compactMoney(category.total)})</span>
                                </span>
                            ))}
                        </div>
                        <div className="timeframe-switch" role="group" aria-label="Cashflow chart period grouping">
                            {[
                                { id: 'day', label: 'តាមថ្ងៃ' },
                                { id: 'month', label: 'តាមខែ' },
                                { id: 'year', label: 'តាមឆ្នាំ' },
                            ].map((option) => (
                                <button
                                    key={option.id}
                                    type="button"
                                    aria-pressed={granularity === option.id}
                                    className={`btn-timeframe ${granularity === option.id ? 'active' : ''}`}
                                    disabled={spanDays > 730 && option.id !== 'year'}
                                    onClick={() => onGranularityChange(option.id)}
                                >
                                    {option.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            />
            <div className="compare-bars-shell">
                {points.length === 0 ? (
                    <div className="chart-empty">មិនមានទិន្នន័យទឹកប្រាក់ក្នុងចន្លោះថ្ងៃនេះទេ</div>
                ) : (
                    <>
                        <div className="compare-y-axis" aria-hidden="true">
                            {yTicks.map((tick, index) => (
                                <span key={`${tick}-${index}`}>{compactMoney(tick)}</span>
                            ))}
                        </div>
                        <div className="compare-bars-scroll">
                            <div
                                key={`${animationKey}-${granularity}-cashflow`}
                                className="compare-bars-plot"
                                style={{ '--period-count': points.length }}
                                role="img"
                                aria-label="Cashflow amounts by period"
                            >
                                <div className="compare-grid-lines" aria-hidden="true">
                                    <span />
                                    <span />
                                    <span />
                                </div>
                                {points.map((point, index) => (
                                    <div
                                        key={point.date}
                                        className={`compare-period-col ${hoverIndex === index ? 'is-active' : ''}`}
                                        onMouseEnter={() => setHoverIndex(index)}
                                        onMouseLeave={() => setHoverIndex(null)}
                                    >
                                        <div className="compare-group-bars compare-group-bars-financial">
                                            {categories.map((category, categoryIndex) => {
                                                const value = Number(point[category.pointKey]) || 0;
                                                const heightPct = value > 0 ? Math.max(6, (value / rawMax) * 100) : 0;
                                                return (
                                                    <div className="compare-bar-slot" key={category.id}>
                                                        <div className="compare-bar-track">
                                                            <div
                                                                className="compare-bar-fill"
                                                                title={`${category.label}: ${money(value)}`}
                                                                style={{
                                                                    height: `${heightPct}%`,
                                                                    background: category.gradient,
                                                                    boxShadow: value > 0 ? `0 4px 10px -3px ${category.shadow}` : 'none',
                                                                    animationDelay: `${Math.min(index * 35 + categoryIndex * 25, 420)}ms`,
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <span className="compare-period-label">
                                            {formatBarPeriodLabel(point.date, granularity)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                        {hoveredPoint && (
                            <div className="compare-floating-summary" role="status">
                                <div className="compare-tooltip-head">
                                    <strong>{formatBarPeriodFull(hoveredPoint.date, granularity)}</strong>
                                    {receivedChange !== null && (
                                        <span className={`compare-delta-badge ${receivedChange >= 0 ? 'delta-up' : 'delta-down'}`}>
                                            {receivedChange >= 0 ? `+${receivedChange}%` : `${receivedChange}%`} ទទួលបានធៀបមុន
                                        </span>
                                    )}
                                </div>
                                <div className="compare-tooltip-stats compare-cashflow-tooltip-stats">
                                    {categories.map((category) => (
                                        <span key={category.id}>
                                            <i className={`legend-dot ${category.dot}`} />
                                            {category.label}: <strong>{money(hoveredPoint[category.pointKey])}</strong>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </section>
    );
}

function Dashboard({ targetProgressPermissionRoute = Route.target } = {}) {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const canPerformTargetAction = usePageActionPermissions(targetProgressPermissionRoute);
    const canReadTargets = canPerformTargetAction('read');
    const [contracts, setContracts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [dashboardTransactions, setDashboardTransactions] = useState([]);
    const [dashboardTransactionsLoading, setDashboardTransactionsLoading] = useState(true);
    const [dashboardTransactionsError, setDashboardTransactionsError] = useState('');
    const [dashboardTargets, setDashboardTargets] = useState([]);
    const [dashboardTargetsLoading, setDashboardTargetsLoading] = useState(true);
    const [dashboardTargetsError, setDashboardTargetsError] = useState('');
    const [refreshVersion, setRefreshVersion] = useState(0);
    const [range, setRange] = useState(() => getRangeFromSearchParams(searchParams));
    const [barGranularity, setBarGranularity] = useState('auto');
    const [barMetricMode, setBarMetricMode] = useState('count');
    const [moneyFlowGranularity, setMoneyFlowGranularity] = useState('month');
    const [moneyFlowChartMode, setMoneyFlowChartMode] = useState('both');
    const [deviceModelStatusFilter, setDeviceModelStatusFilter] = useState('activated');
    const [refreshing, setRefreshing] = useState(false);
    const today = getCambodiaDate();

    useEffect(() => {
        const handleBrandChange = () => setRefreshVersion((version) => version + 1);
        window.addEventListener('active-brand-changed', handleBrandChange);
        return () => window.removeEventListener('active-brand-changed', handleBrandChange);
    }, []);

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
                    setError(requestError.message || 'Could not load dashboard data');
                }
            })
            .finally(() => {
                if (isCurrent) {
                    setLoading(false);
                    setRefreshing(false);
                }
            });
        return () => {
            isCurrent = false;
            controller.abort();
        };
    }, [refreshVersion]);

    useEffect(() => {
        const controller = new AbortController();
        let isCurrent = true;
        setDashboardTransactionsLoading(true);
        setDashboardTransactionsError('');
        listAccountingTransactions({
            ...(range.isAll ? {} : { fromDate: range.start, toDate: range.end }),
            signal: controller.signal,
        })
            .then((entries) => {
                if (isCurrent) setDashboardTransactions(entries);
            })
            .catch((requestError) => {
                if (isCurrent && !controller.signal.aborted) {
                    setDashboardTransactions([]);
                    setDashboardTransactionsError(requestError.message || 'Could not load transactions');
                }
            })
            .finally(() => {
                if (isCurrent) setDashboardTransactionsLoading(false);
            });
        return () => {
            isCurrent = false;
            controller.abort();
        };
    }, [refreshVersion, range]);

    useEffect(() => {
        if (!canReadTargets) {
            setDashboardTargets([]);
            setDashboardTargetsError('');
            setDashboardTargetsLoading(false);
            return undefined;
        }

        const controller = new AbortController();
        let isCurrent = true;
        setDashboardTargetsLoading(true);
        setDashboardTargetsError('');
        listTargets({ signal: controller.signal, includePeriods: true })
            .then(({ targets }) => {
                if (isCurrent) setDashboardTargets(targets);
            })
            .catch((requestError) => {
                if (isCurrent && !controller.signal.aborted) {
                    setDashboardTargets([]);
                    setDashboardTargetsError(requestError.message || 'Could not load Target progress');
                }
            })
            .finally(() => {
                if (isCurrent) setDashboardTargetsLoading(false);
            });
        return () => {
            isCurrent = false;
            controller.abort();
        };
    }, [canReadTargets, refreshVersion]);

    const metrics = useMemo(
        () => buildDashboardMetrics(contracts, range, today, moneyFlowGranularity),
        [contracts, range, today, moneyFlowGranularity],
    );

    const contractBarSeries = useMemo(
        () => buildContractBarSeries(contracts, range, barGranularity, today, metrics.dailyFinancialTotals),
        [contracts, range, barGranularity, today, metrics.dailyFinancialTotals],
    );

    const deviceModelGroups = useMemo(
        () => buildDeviceModelGroups(contracts, deviceModelStatusFilter),
        [contracts, deviceModelStatusFilter],
    );

    const handleDateFilter = ({ start, end }) => {
        if (!start) {
            setBarGranularity('auto');
            setRange({ isAll: true });
            setSearchParams({}, { replace: true });
            return;
        }
        const startKey = toLocalDateKey(start);
        const endKey = toLocalDateKey(end || start);
        setBarGranularity('auto');
        setRange({ isAll: false, start: startKey, end: endKey });
        setSearchParams({ start: startKey, end: endKey }, { replace: true });
    };

    const refreshData = () => {
        setRefreshing(true);
        setRefreshVersion((version) => version + 1);
    };

    const timeframeLabel = range.isAll ? 'គ្រប់ពេលវេលា · All time' : `${range.start} — ${range.end}`;
    const dateFilterRange = range.isAll
        ? undefined
        : {
            start: new Date(`${range.start}T00:00:00`),
            end: new Date(`${range.end}T00:00:00`),
        };
    const collectionRatio = metrics.summary.principalDisbursed > 0
        ? Math.min(100, Math.round((metrics.summary.collected / metrics.summary.principalDisbursed) * 100))
        : 0;
    const animationKey = `${range.isAll ? 'all' : `${range.start}-${range.end}`}-${refreshVersion}`;
    const openMetricDetail = (card) => {
        const searchParams = range.isAll
            ? ''
            : `?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`;
        navigate(`${Route.dashboardDetail.replace(':metric', card.key)}${searchParams}`);
    };

    return (
        <main className="dashboard-root">
            <div className="dashboard-ambient-glow glow-left" aria-hidden="true" />
            <div className="dashboard-ambient-glow glow-right" aria-hidden="true" />

            <div className="dashboard-content">
                <header className="executive-header dashboard-enter">
                    <div className="top-ticker-row">
                        <div className="brand-title">
                            <span className="brand-badge-icon"><FaChartLine aria-hidden="true" /></span>
                            <h1>888 MDM · BUSINESS OVERVIEW</h1>
                        </div>
                        <div className="system-status-chip">
                            <span className="status-live-indicator">
                                <i className="live-status-dot" />
                                <span className="status-text">LIVE DATA</span>
                            </span>
                            <span className="status-divider">|</span>
                            <span className="sync-time-box"><FaCalendarAlt aria-hidden="true" /> {today}</span>
                        </div>
                    </div>

                    <div className="header-main-bar">
                        <div className="header-info-col">
                            <div className="title-with-badge">
                                <span className="header-icon-box"><FaWallet aria-hidden="true" /></span>
                                <div className="title-text-group">
                                    <h2>ផ្ទាំងគ្រប់គ្រងសរុប</h2>
                                    <span className="live-badge"><i className="pulse-dot" /> BUSINESS DASHBOARD</span>
                                </div>
                            </div>
                            <div className="header-desc-row">
                                <p className="header-desc">ទិន្នន័យហិរញ្ញវត្ថុ កិច្ចសន្យា និងឧបករណ៍ទាំងអស់</p>
                                <span className="desc-timeframe-tag">{timeframeLabel}</span>
                            </div>
                        </div>
                        <div className="dashboard-filters dashboard-no-print">
                            <DateFilterDropdown
                                key={range.isAll ? 'all' : `${range.start}-${range.end}`}
                                align="left"
                                initialRange={dateFilterRange}
                                onFilter={handleDateFilter}
                            />
                            <button
                                type="button"
                                className="btn-action"
                                onClick={() => {
                                    setBarGranularity('auto');
                                    setRange({ isAll: true });
                                    setSearchParams({}, { replace: true });
                                }}
                                aria-pressed={range.isAll}
                            >
                                <FaRedoAlt aria-hidden="true" /> បង្ហាញទាំងអស់
                            </button>
                            <button
                                type="button"
                                className={`btn-action btn-reload ${refreshing ? 'reloading' : ''}`}
                                onClick={refreshData}
                                disabled={loading || refreshing}
                                aria-label="Refresh dashboard data"
                            >
                                <FaSyncAlt aria-hidden="true" /> Refresh
                            </button>
                        </div>
                    </div>
                </header>

                {error && <p role="alert" className="dashboard-alert">មិនអាចទាញយកទិន្នន័យ Dashboard បាន៖ {error}</p>}
                {loading && (
                    <div className="dashboard-loading-banner" role="status" aria-live="polite">
                        <span className="loading-spinner-dot" aria-hidden="true" />
                        <span>កំពុងទាញយក និងធ្វើបច្ចុប្បន្នភាពទិន្នន័យ Dashboard…</span>
                    </div>
                )}

                <section className="executive-kpi-grid" aria-label="Financial overview">
                    {cards.map((card, index) => (
                        <MetricCard
                            key={card.key}
                            card={card}
                            index={index}
                            value={metrics.summary[card.key]}
                            loading={loading && contracts.length === 0}
                            onOpen={openMetricDetail}
                        />
                    ))}
                </section>

                <div className="middle-dashboard-row">
                    <MoneyFlowChart
                        points={metrics.chart}
                        granularity={metrics.granularity}
                        onGranularityChange={setMoneyFlowGranularity}
                        chartMode={moneyFlowChartMode}
                        onChartModeChange={setMoneyFlowChartMode}
                        animationKey={animationKey}
                    />
                    <StatusDonut groups={metrics.statusGroups} />
                </div>

                <div className="compare-dashboard-row">
                    <ContractBarChart
                        series={contractBarSeries}
                        counts={metrics.contractCounts}
                        metricMode={barMetricMode}
                        onMetricModeChange={setBarMetricMode}
                        onGranularityChange={setBarGranularity}
                        animationKey={animationKey}
                    />
                    <CashflowBarChart
                        series={contractBarSeries}
                        onGranularityChange={setBarGranularity}
                        animationKey={animationKey}
                    />
                </div>

                <div className="dashboard-bottom-grid">
                    <DeviceGauge groups={metrics.deviceGroups} />
                    <DeviceModelPie
                        groups={deviceModelGroups}
                        statusFilter={deviceModelStatusFilter}
                        onStatusFilterChange={setDeviceModelStatusFilter}
                    />
                    <aside className="detail-card dashboard-summary-card dashboard-enter" style={{ animationDelay: '400ms' }}>
                        <div className="summary-card-heading">
                            <span className="mini-icon green-icon"><FaCoins aria-hidden="true" /></span>
                            <div>
                                <h3>សង្ខេបលំហូរប្រាក់</h3>
                                <p>FINANCIAL SNAPSHOT</p>
                            </div>
                        </div>

                        <div className="snapshot-progress-box">
                            <div className="snapshot-progress-header">
                                <span>អត្រាប្រមូលប្រាក់ (Collection Ratio)</span>
                                <strong>{collectionRatio}%</strong>
                            </div>
                            <div className="snapshot-progress-track">
                                <div className="snapshot-progress-fill" style={{ width: `${collectionRatio}%` }} />
                            </div>
                        </div>

                        <div className="summary-line">
                            <span className="summary-line-label">
                                <i className="summary-pill-icon pill-blue"><FaArrowUp aria-hidden="true" /></i>
                                ប្រាក់ចេញសរុប
                            </span>
                            <strong><AnimatedNumber value={metrics.summary.principalDisbursed} /></strong>
                        </div>
                        <div className="summary-line">
                            <span className="summary-line-label">
                                <i className="summary-pill-icon pill-green"><FaArrowDown aria-hidden="true" /></i>
                                ប្រាក់ចូលសរុប
                            </span>
                            <strong className="color-green"><AnimatedNumber value={metrics.summary.collected} /></strong>
                        </div>
                        <div className="summary-line">
                            <span className="summary-line-label">
                                <i className="summary-pill-icon pill-amber"><FaWallet aria-hidden="true" /></i>
                                ប្រាក់នៅសល់សរុប
                            </span>
                            <strong className="color-orange"><AnimatedNumber value={metrics.summary.outstanding} /></strong>
                        </div>
                        <div className="summary-line">
                            <span className="summary-line-label">
                                <i className="summary-pill-icon pill-purple"><FaUsers aria-hidden="true" /></i>
                                កិច្ចសន្យាក្នុងរយៈពេល
                            </span>
                            <strong><AnimatedNumber value={metrics.contractCounts.total} numeric /></strong>
                        </div>
                        <p className="dashboard-note">Outstanding និង Lost Mode គិតតាមស្ថានភាពបច្ចុប្បន្ន។</p>
                    </aside>
                </div>

                <DashboardTransactionsList
                    entries={dashboardTransactions}
                    loading={dashboardTransactionsLoading}
                    error={dashboardTransactionsError}
                    filterLabel={range.isAll
                        ? 'All transactions · All time'
                        : `Transactions · ${range.start} — ${range.end}`}
                />

                {canReadTargets && (
                    <TargetProgressCard
                        targets={dashboardTargets}
                        loading={dashboardTargetsLoading}
                        error={dashboardTargetsError}
                    />
                )}
            </div>
        </main>
    );
}

export default Dashboard;
