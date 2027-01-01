import { useState } from 'react';
import { FaBullseye } from 'react-icons/fa';
import { getTargetProgressSummary } from '../../utils/targetProgress';

const METRIC_LABELS = {
    money: 'ប្រាក់ (USD)',
    device: 'ឧបករណ៍',
    customer: 'អតិថិជន',
};
const PERIOD_LABELS = {
    day: 'ថ្ងៃ',
    month: 'ខែ',
    year: 'ឆ្នាំ',
};
const MAX_VISIBLE_PERIODS = 36;

function formatMetricValue(metric, value) {
    const number = Number(value) || 0;
    return metric === 'money'
        ? `$${number.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
        : Math.round(number).toLocaleString('en-US');
}

function formatAxisValue(metric, value) {
    const number = Number(value) || 0;
    if (metric !== 'money') return Math.round(number).toLocaleString('en-US');
    if (number >= 1000000) return `$${(number / 1000000).toFixed(1)}m`;
    if (number >= 1000) return `$${(number / 1000).toFixed(1)}k`;
    return `$${number.toFixed(0)}`;
}

function formatPeriod(value, periodType) {
    if (periodType === 'year') return value;
    if (periodType === 'month') return `${value.slice(5, 7)}/${value.slice(0, 4)}`;
    return `${value.slice(8, 10)}/${value.slice(5, 7)}`;
}

function formatDate(value) {
    if (!value) return '—';
    const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[3]}-${match[2]}-${match[1]}` : String(value);
}

function TargetBarChart({ target }) {
    const [hoveredPeriodKey, setHoveredPeriodKey] = useState('');
    const periods = Array.isArray(target.periods) ? target.periods : [];
    const visiblePeriods = periods.slice(-MAX_VISIBLE_PERIODS);
    if (visiblePeriods.length === 0) {
        return <p className="dashboard-target-empty">មិនទាន់មានទិន្នន័យតាមរយៈពេលនេះទេ។</p>;
    }

    const goal = Number(target.goal) || 0;
    const maxValue = Math.max(goal, ...visiblePeriods.map(({ actual }) => Number(actual) || 0), 1) * 1.15;
    const chartHeight = 262;
    const left = 66;
    const right = 24;
    const top = 26;
    const bottom = 204;
    const plotHeight = bottom - top;
    const width = Math.max(640, left + right + visiblePeriods.length * 64);
    const plotWidth = width - left - right;
    const slotWidth = plotWidth / visiblePeriods.length;
    const targetY = bottom - (goal / maxValue) * plotHeight;
    const activePeriod = visiblePeriods.find((item) => item.period === hoveredPeriodKey)
        || periods[periods.length - 1];
    const summary = getTargetProgressSummary(activePeriod);
    const deltaPercent = Math.abs(summary.percentage - 100);
    const progressWidth = Math.min(summary.percentage, 100);

    return (
        <>
            <div className="dashboard-target-summary">
                <div>
                    <span className="dashboard-target-period-label">វឌ្ឍនភាពរយៈពេល {formatPeriod(activePeriod.period, target.period)}</span>
                    <strong className="dashboard-target-value">
                        {formatMetricValue(target.metric, summary.actual)}
                        <span> / {formatMetricValue(target.metric, summary.goal)}</span>
                    </strong>
                </div>
                <div className="dashboard-target-result">
                    <strong className={summary.achieved ? 'is-achieved' : 'is-below'}>
                        {summary.percentage.toLocaleString('en-US', { maximumFractionDigits: 1 })}%
                    </strong>
                    <span>
                        {summary.achieved
                            ? `លើសគោលដៅ ${deltaPercent.toLocaleString('en-US', { maximumFractionDigits: 1 })}% · ${formatMetricValue(target.metric, summary.excess)}`
                            : `ខ្វះ ${deltaPercent.toLocaleString('en-US', { maximumFractionDigits: 1 })}% · ${formatMetricValue(target.metric, summary.remaining)}`}
                    </span>
                </div>
            </div>
            <div className="dashboard-target-progress-track" aria-label={`Target achievement ${summary.percentage.toFixed(1)} percent`}>
                <div
                    className={summary.achieved ? 'dashboard-target-progress-fill is-achieved' : 'dashboard-target-progress-fill'}
                    style={{ width: `${progressWidth}%` }}
                />
            </div>

            <div className="access-report-sheet">
                <div className="access-report-legend">
                    <span className="access-legend-item">
                        <i className="access-legend-swatch" style={{ background: '#4472c4' }} />
                        <span>លទ្ធផលពិត</span>
                    </span>
                    <span className="access-legend-item">
                        <i className="access-legend-swatch" style={{ background: '#70ad47' }} />
                        <span>ដល់គោលដៅ</span>
                    </span>
                    <span className="access-legend-item">
                        <i className="access-legend-line" style={{ borderColor: '#c00000' }} />
                        <span>គោលដៅ {formatMetricValue(target.metric, goal)}</span>
                    </span>
                    {Number(target.periodsCount) > visiblePeriods.length && (
                        <span className="access-legend-item" style={{ marginLeft: 'auto' }}>
                            បង្ហាញ {visiblePeriods.length} រយៈពេលថ្មីៗបំផុត
                        </span>
                    )}
                </div>

                <div className="dashboard-target-chart-scroll access-target-scroll">
                    <svg
                        className="dashboard-target-chart"
                        width={width}
                        height={chartHeight}
                        viewBox={`0 0 ${width} ${chartHeight}`}
                        role="img"
                        aria-label={`${target.metric} target actuals grouped by ${target.period}`}
                    >
                        <defs>
                            <linearGradient id="target-actual-gradient" x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0%" stopColor="#5b87d6" />
                                <stop offset="100%" stopColor="#3b67b8" />
                            </linearGradient>
                            <linearGradient id="target-achieved-gradient" x1="0" x2="0" y1="0" y2="1">
                                <stop offset="0%" stopColor="#82be59" />
                                <stop offset="100%" stopColor="#5e9738" />
                            </linearGradient>
                        </defs>

                        {/* Alternating zebra columns & vertical dividers */}
                        {visiblePeriods.map((period, index) => {
                            const colX = left + index * slotWidth;
                            const isHovered = hoveredPeriodKey === period.period;
                            return (
                                <g key={`bg-${period.period}`}>
                                    <rect
                                        x={colX}
                                        y={top}
                                        width={slotWidth}
                                        height={plotHeight}
                                        className={
                                            isHovered
                                                ? 'access-svg-hover-band'
                                                : index % 2 === 1
                                                    ? 'access-svg-alt-band'
                                                    : 'access-svg-clear-band'
                                        }
                                    />
                                    {index > 0 && (
                                        <line
                                            x1={colX}
                                            x2={colX}
                                            y1={top}
                                            y2={bottom + 32}
                                            className="access-svg-col-divider"
                                        />
                                    )}
                                </g>
                            );
                        })}

                        {[0, 0.25, 0.5, 0.75, 1].map((fraction) => {
                            const y = bottom - fraction * plotHeight;
                            const value = fraction * maxValue;
                            return (
                                <g key={fraction}>
                                    <line x1={left} x2={width - right} y1={y} y2={y} className="dashboard-target-grid-line" />
                                    <line x1={left - 4} x2={left} y1={y} y2={y} className="access-svg-tick-notch" />
                                    <text x={left - 8} y={y + 3.5} textAnchor="end" className="dashboard-target-axis-label">
                                        {formatAxisValue(target.metric, value)}
                                    </text>
                                </g>
                            );
                        })}

                        {/* Y & X axis borders + X cell footer band */}
                        <rect
                            x={left}
                            y={bottom}
                            width={plotWidth}
                            height={32}
                            className="access-svg-x-strip"
                        />
                        <line x1={left} x2={left} y1={top} y2={bottom} className="access-svg-axis-line" />
                        <line x1={left} x2={width - right} y1={bottom} y2={bottom} className="access-svg-axis-line" />

                        <line
                            x1={left}
                            x2={width - right}
                            y1={targetY}
                            y2={targetY}
                            className="dashboard-target-goal-line"
                        />
                        <text x={width - right - 4} y={targetY - 6} textAnchor="end" className="dashboard-target-goal-label">
                            គោលដៅ {formatMetricValue(target.metric, goal)}
                        </text>

                        {visiblePeriods.map((period, index) => {
                            const actual = Number(period.actual) || 0;
                            const barHeight = actual > 0 ? Math.max(4, (actual / maxValue) * plotHeight) : 0;
                            const barWidth = Math.min(34, slotWidth * 0.56);
                            const x = left + index * slotWidth + (slotWidth - barWidth) / 2;
                            const y = bottom - barHeight;
                            const pointSummary = getTargetProgressSummary(period);
                            const isHovered = hoveredPeriodKey === period.period;
                            return (
                                <g
                                    key={period.period}
                                    className={`dashboard-target-bar-group ${isHovered ? 'is-hovered' : ''}`}
                                    onMouseEnter={() => setHoveredPeriodKey(period.period)}
                                    onMouseLeave={() => setHoveredPeriodKey('')}
                                >
                                    <title>
                                        {formatPeriod(period.period, target.period)}: {formatMetricValue(target.metric, actual)}
                                        {' / '}{formatMetricValue(target.metric, goal)} ({pointSummary.percentage.toFixed(1)}%)
                                    </title>
                                    <rect
                                        x={left + index * slotWidth}
                                        y={top}
                                        width={slotWidth}
                                        height={plotHeight + 32}
                                        fill="transparent"
                                    />
                                    {actual > 0 && (
                                        <rect
                                            x={x}
                                            y={y}
                                            width={barWidth}
                                            height={barHeight}
                                            rx="2"
                                            fill={pointSummary.achieved ? 'url(#target-achieved-gradient)' : 'url(#target-actual-gradient)'}
                                            stroke={pointSummary.achieved ? '#4a7a2b' : '#2f5597'}
                                            strokeWidth="1"
                                            className="dashboard-target-bar"
                                            style={{ animationDelay: `${Math.min(index * 28, 360)}ms` }}
                                        />
                                    )}
                                    {actual > 0 && (
                                        <text
                                            x={x + barWidth / 2}
                                            y={Math.max(top - 6, y - 5)}
                                            textAnchor="middle"
                                            className="access-svg-bar-val"
                                        >
                                            {formatAxisValue(target.metric, actual)}
                                        </text>
                                    )}
                                    <text
                                        x={x + barWidth / 2}
                                        y={bottom + 20}
                                        textAnchor="middle"
                                        className={`dashboard-target-axis-label ${isHovered ? 'is-active' : ''}`}
                                    >
                                        {formatPeriod(period.period, target.period)}
                                    </text>
                                </g>
                            );
                        })}
                    </svg>
                </div>
            </div>
        </>
    );
}

export default function TargetProgressCard({ targets, loading, error }) {
    const [selectedTargetId, setSelectedTargetId] = useState('');
    const selectedTarget = targets.find((target) => String(target._id) === selectedTargetId) || targets[0];

    return (
        <section className="chart-card dashboard-panel dashboard-enter dashboard-target-card" aria-labelledby="dashboard-target-title">
            <div className="c-head-row">
                <div className="c-title-box">
                    <div className="title-icon-line">
                        <span className="mini-icon orange-icon"><FaBullseye aria-hidden="true" /></span>
                        <h3 id="dashboard-target-title">Target Progress</h3>
                    </div>
                    <span className="c-subtitle">លទ្ធផលប្រៀបធៀបនឹងគោលដៅតាមថ្ងៃ ខែ ឬឆ្នាំ</span>
                </div>
                {!loading && !error && targets.length > 0 && (
                    <span className="dashboard-target-count">{targets.length} Targets</span>
                )}
            </div>

            {error ? (
                <p role="alert" className="dashboard-alert">មិនអាចទាញយក Target បាន៖ {error}</p>
            ) : loading ? (
                <p role="status" className="dashboard-target-empty">កំពុងផ្ទុក Target...</p>
            ) : targets.length === 0 ? (
                <p className="dashboard-target-empty">មិនទាន់មាន Target សម្រាប់ Brand នេះទេ។</p>
            ) : (
                <>
                    <div className="dashboard-target-tabs" role="tablist" aria-label="Select a Target">
                        {targets.map((target, index) => {
                            const targetId = String(target._id);
                            const isSelected = String(selectedTarget?._id) === targetId;
                            return (
                                <button
                                    key={targetId}
                                    type="button"
                                    role="tab"
                                    aria-selected={isSelected}
                                    aria-controls="dashboard-target-panel"
                                    onClick={() => setSelectedTargetId(targetId)}
                                    className={`dashboard-target-tab ${isSelected ? 'is-active' : ''}`}
                                >
                                    <span>Target {index + 1}</span>
                                    <small>{METRIC_LABELS[target.metric] || target.metric} · 1{PERIOD_LABELS[target.period] || target.period}</small>
                                </button>
                            );
                        })}
                    </div>
                    {selectedTarget && (
                        <div key={String(selectedTarget._id)} id="dashboard-target-panel" role="tabpanel" className="dashboard-target-panel">
                            <div className="dashboard-target-detail">
                                <strong>{METRIC_LABELS[selectedTarget.metric] || selectedTarget.metric} · រៀងរាល់ {PERIOD_LABELS[selectedTarget.period] || selectedTarget.period}</strong>
                                <span>
                                    ចាប់ពី {formatDate(selectedTarget.startDate)}
                                    {selectedTarget.expiredDate ? ` · ផុតកំណត់ ${formatDate(selectedTarget.expiredDate)}` : ' · មិនកំណត់ថ្ងៃបញ្ចប់'}
                                </span>
                            </div>
                            <TargetBarChart target={selectedTarget} />
                        </div>
                    )}
                </>
            )}
        </section>
    );
}
