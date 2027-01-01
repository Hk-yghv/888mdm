import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  FaArrowRight,
  FaArrowUp,
  FaCalendarAlt,
  FaChartLine,
  FaChevronRight,
  FaCoins,
  FaExclamationTriangle,
  FaHandHoldingUsd,
  FaMobileAlt,
  FaRedoAlt,
  FaShieldAlt,
  FaSyncAlt,
  FaUsers,
  FaWallet,
} from "react-icons/fa";
import DateFilterDropdown from "../components/DateFilterDropdown";
import { getDashboardContracts } from "../../services/dashboard";
import { listTargets } from "../../services/targets";
import Route from "../../routes/Routes.json";
import {
  buildContractBarSeries,
  buildDashboardMetrics,
  buildDeviceModelGroups,
  buildDeviceModelPawnPriceGroups,
  getCambodiaDate,
  getCollectionRatio,
} from "../../utils/dashboardMetrics";
import { usePageActionPermissions } from "../../utils/pageTabPermissions";
import TargetProgressCard from "./TargetProgressCard";
import "./Dashboard.css";
import "./DashboardCockpit.css";

const toLocalDateKey = (date) => {
  if (!(date instanceof Date) || !Number.isFinite(date.getTime())) return "";
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const money = (value) =>
  `$${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

const compactMoney = (value) => {
  const num = Number(value || 0);
  if (num >= 1000000) return `$${(num / 1000000).toFixed(1)}m`;
  if (num >= 1000) return `$${(num / 1000).toFixed(1)}k`;
  return `$${num.toFixed(0)}`;
};

const formatCount = (value) =>
  Math.round(Number(value || 0)).toLocaleString("en-US");

const getRangeFromSearchParams = (searchParams) => {
  const start = searchParams.get("start");
  const end = searchParams.get("end");
  if (
    !start ||
    !end ||
    toLocalDateKey(new Date(`${start}T00:00:00`)) !== start ||
    toLocalDateKey(new Date(`${end}T00:00:00`)) !== end
  ) {
    return { isAll: true };
  }
  return { isAll: false, start, end };
};

const COLLECTED_LEDGER_ITEMS = [
  {
    key: "principalCollected",
    label: "ប្រាក់ដើមទទួលបាន",
    sublabel: "Principal collected",
    icon: FaCoins,
    tone: "green",
    fill: "#10b981",
  },
  {
    key: "interestCollected",
    label: "ការប្រាក់ទទួលបាន",
    sublabel: "Interest collected",
    icon: FaChartLine,
    tone: "teal",
    fill: "#0d9488",
  },
  {
    key: "latePenaltyCollected",
    label: "ពិន័យយឺតទទួលបាន",
    sublabel: "Late penalties",
    icon: FaExclamationTriangle,
    tone: "orange",
    fill: "#f59e0b",
  },
  {
    key: "nonCompliancePenaltyCollected",
    label: "ពិន័យខុសលក្ខខណ្ឌ",
    sublabel: "Non-compliance",
    icon: FaExclamationTriangle,
    tone: "red",
    fill: "#f43f5e",
  },
];

const OUTSTANDING_LEDGER_ITEMS = [
  {
    key: "principalOutstanding",
    label: "ប្រាក់ដើមនៅសល់",
    sublabel: "Principal outstanding",
    icon: FaWallet,
    tone: "indigo",
    fill: "#6366f1",
  },
  {
    key: "interestOutstanding",
    label: "ការប្រាក់នៅសល់",
    sublabel: "Interest outstanding",
    icon: FaChartLine,
    tone: "orange",
    fill: "#f59e0b",
  },
  {
    key: "penaltyOutstanding",
    label: "ពិន័យនៅសល់",
    sublabel: "Penalties outstanding",
    icon: FaExclamationTriangle,
    tone: "red",
    fill: "#e11d48",
  },
  {
    key: "lateCustomerCount",
    label: "អតិថិជនយឺតបង់ប្រាក់",
    sublabel: "Overdue customers",
    icon: FaUsers,
    tone: "red",
    fill: "#e11d48",
    numeric: true,
  },
];

function AnimatedNumber({ value, numeric = false, duration = 600 }) {
  const target = Number(value || 0);
  const [displayValue, setDisplayValue] = useState(target);
  const previousRef = useRef(target);

  useEffect(() => {
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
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

function SegmentedSwitch({
  options,
  value,
  onChange,
  ariaLabel,
  disabledPredicate,
}) {
  return (
    <div className="cockpit-seg" role="group" aria-label={ariaLabel}>
      {options.map((option) => {
        const disabled = disabledPredicate ? disabledPredicate(option) : false;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            disabled={disabled}
            className={`cockpit-seg-btn ${value === option.value ? "is-active" : ""}`}
            onClick={() => onChange(option.value)}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

function getPointX(index, count, left, width) {
  return count < 2 ? left + width / 2 : left + (index / (count - 1)) * width;
}

function getPointCoords(points, key, maxValue, bounds) {
  return points.map((point, index) => ({
    x: getPointX(index, points.length, bounds.left, bounds.width),
    y:
      bounds.top +
      bounds.height -
      ((point[key] || 0) / maxValue) * bounds.height,
    value: point[key] || 0,
    date: point.date,
  }));
}

function buildSmoothPath(coords) {
  if (!coords.length) return "";
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  if (coords.length === 2)
    return `M ${coords[0].x} ${coords[0].y} L ${coords[1].x} ${coords[1].y}`;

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
  if (coords.length < 2) return "";
  const linePath = buildSmoothPath(coords);
  const last = coords[coords.length - 1];
  const first = coords[0];
  return `${linePath} L ${last.x} ${baselineY} L ${first.x} ${baselineY} Z`;
}

function formatChartDate(value, granularity) {
  if (granularity === "year") return value;
  if (granularity === "month") {
    const [year, month] = value.split("-");
    return `${month}/${year.slice(2)}`;
  }
  return value.slice(5);
}

const MONEY_FLOW_BOUNDS = { left: 56, top: 20, width: 726, height: 170 };

function AccessReportBarChart({
  points,
  seriesList,
  formatValue,
  formatTooltipValue = formatValue,
  granularity,
  animationKey,
  ariaLabel,
  renderHudContent,
}) {
  const [hoverIndex, setHoverIndex] = useState(null);
  useEffect(() => {
    setHoverIndex(null);
  }, [points, granularity, seriesList]);

  const rawMax = Math.max(
    1,
    ...points.flatMap((point) =>
      seriesList.map((series) => Number(point[series.key]) || 0),
    ),
  );
  const yTicks = [rawMax, rawMax * 0.75, rawMax * 0.5, rawMax * 0.25, 0];
  const hoveredPoint = hoverIndex !== null ? points[hoverIndex] : null;
  const prevPoint =
    hoverIndex !== null && hoverIndex > 0 ? points[hoverIndex - 1] : null;

  return (
    <div className="access-report-sheet">
      {/* Classic Access Report Top Legend Strip */}
      <div className="access-report-legend">
        {seriesList.map((series) => (
          <span key={series.id} className="access-legend-item">
            <i
              className="access-legend-swatch"
              style={{ background: series.color }}
            />
            <span className="access-legend-text">{series.label}</span>
            {series.summaryText !== undefined && (
              <strong>{series.summaryText}</strong>
            )}
          </span>
        ))}
      </div>

      {points.length === 0 ? (
        <div className="chart-empty">មិនមានទិន្នន័យក្នុងចន្លោះថ្ងៃនេះទេ</div>
      ) : (
        <div className="access-chart-frame">
          <div className="access-y-axis" aria-hidden="true">
            {yTicks.map((tick, idx) => (
              <span key={`${tick}-${idx}`} className="access-y-tick">
                <em>{formatValue(tick)}</em>
                <i className="access-y-notch" />
              </span>
            ))}
          </div>

          <div className="access-plot-scroll">
            <div
              key={animationKey}
              className="access-plot-area"
              style={{
                "--access-period-count": points.length,
                "--access-series-count": seriesList.length,
              }}
              role="img"
              aria-label={ariaLabel}
            >
              <div className="access-grid-overlay" aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>

              {points.map((point, index) => {
                const isActive = hoverIndex === index;
                return (
                  <div
                    key={point.date}
                    className={`access-period-col ${index % 2 === 1 ? "is-alt" : ""} ${isActive ? "is-active" : ""}`}
                    onMouseEnter={() => setHoverIndex(index)}
                    onMouseLeave={() => setHoverIndex(null)}
                  >
                    <div className="access-bars-stage">
                      {seriesList.map((series, sIdx) => {
                        const val = Number(point[series.key]) || 0;
                        const heightPct =
                          val > 0 ? Math.max(4, (val / rawMax) * 100) : 0;
                        return (
                          <div className="access-bar-lane" key={series.id}>
                            <div className="access-bar-wrap">
                              <div
                                className="access-bar-column"
                                title={`${point.date} · ${series.label}: ${formatTooltipValue(val)}`}
                                style={{
                                  height: `${heightPct}%`,
                                  background: series.gradient || series.color,
                                  borderColor:
                                    series.borderColor || "transparent",
                                  animationDelay: `${Math.min(index * 28 + sIdx * 24, 380)}ms`,
                                }}
                              />
                              {val > 0 && (
                                <span
                                  className="access-bar-val"
                                  style={{
                                    bottom: `calc(${heightPct}% + 4px)`,
                                  }}
                                >
                                  {formatValue(val)}
                                </span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <div className="access-x-cell">
                      {formatBarPeriodLabel(point.date, granularity)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {hoveredPoint && renderHudContent && (
            <div
              className="cockpit-hud cockpit-hud-compare access-hud-smooth"
              role="status"
            >
              {renderHudContent(hoveredPoint, prevPoint)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AccessReportHorizontalBarChart({
  rows,
  legendItems = [],
  maxValue: explicitMaxValue,
  formatTick,
  ariaLabel,
  compact = false,
  animationKey = "",
  hoveredId = null,
  onHoverIdChange,
}) {
  const computedMax = Math.max(
    1,
    explicitMaxValue || 0,
    ...rows.flatMap((row) => row.values.map((item) => Number(item.value) || 0)),
  );
  const xTicks = compact
    ? [0, computedMax * 0.5, computedMax]
    : [
        0,
        computedMax * 0.25,
        computedMax * 0.5,
        computedMax * 0.75,
        computedMax,
      ];

  return (
    <div className={`access-report-sheet ${compact ? "is-compact" : ""}`}>
      {legendItems.length > 0 && (
        <div className="access-report-legend">
          {legendItems.map((item) => (
            <span key={item.id} className="access-legend-item">
              <i
                className="access-legend-swatch"
                style={{ background: item.color }}
              />
              <span className="access-legend-text">{item.label}</span>
              {item.summaryText !== undefined && (
                <strong>{item.summaryText}</strong>
              )}
            </span>
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <div className="chart-empty">មិនមានទិន្នន័យទេ</div>
      ) : (
        <div
          className="access-hchart-wrap"
          key={animationKey}
          role="img"
          aria-label={ariaLabel}
        >
          <div className="access-hchart-scroll">
            <div className="access-hchart-rows">
              {rows.map((row, rowIndex) => {
                const isHovered = hoveredId !== null && hoveredId === row.id;
                return (
                  <div
                    key={row.id}
                    className={`access-hrow ${rowIndex % 2 === 1 ? "is-alt" : ""} ${isHovered ? "is-active" : ""}`}
                    onMouseEnter={() => onHoverIdChange?.(row.id)}
                    onMouseLeave={() => onHoverIdChange?.(null)}
                  >
                    <div className="access-hy-cell" title={row.label}>
                      {row.rank !== undefined && (
                        <span className="access-hy-rank">#{row.rank}</span>
                      )}
                      <span className="access-hy-label">{row.label}</span>
                    </div>
                    <div className="access-hplot-cell">
                      <div className="access-hgrid-overlay" aria-hidden="true">
                        {xTicks.map((_, idx) => (
                          <span key={idx} />
                        ))}
                      </div>
                      <div className="access-hbars-stack">
                        {row.values.map((bar, barIdx) => {
                          const val = Number(bar.value) || 0;
                          const widthPct =
                            val > 0
                              ? Math.max(2, (val / computedMax) * 100)
                              : 0;
                          const insideLabel = widthPct > 76;
                          return (
                            <div className="access-hbar-lane" key={bar.id}>
                              <div
                                className="access-hbar-col"
                                title={
                                  bar.title ||
                                  `${row.label} · ${bar.label || ""}: ${bar.displayValue}`
                                }
                                style={{
                                  width: `${widthPct}%`,
                                  background: bar.gradient || bar.color,
                                  borderColor: bar.borderColor || "transparent",
                                  animationDelay: `${Math.min(rowIndex * 32 + barIdx * 28, 360)}ms`,
                                }}
                              />
                              {bar.displayValue && (
                                <span
                                  className={`access-hbar-val ${insideLabel ? "is-inside" : ""}`}
                                  style={
                                    insideLabel
                                      ? {
                                          left: `calc(${widthPct}% - 6px)`,
                                          transform: "translateX(-100%)",
                                        }
                                      : { left: `calc(${widthPct}% + 6px)` }
                                  }
                                >
                                  {bar.displayValue}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="access-hx-axis" aria-hidden="true">
              <div className="access-hx-corner" />
              <div className="access-hx-scale">
                {xTicks.map((tick, idx) => (
                  <span key={`${tick}-${idx}`} className="access-hx-tick">
                    <i className="access-hx-notch" />
                    <em>{formatTick(tick)}</em>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function CockpitMoneyFlow({
  points,
  granularity,
  onGranularityChange,
  chartMode,
  onChartModeChange,
  animationKey,
}) {
  const bounds = MONEY_FLOW_BOUNDS;
  const baselineY = bounds.top + bounds.height;
  const maxValue = Math.max(
    1,
    ...points.flatMap(({ disbursed, collected }) => [disbursed, collected]),
  );
  const barGroupWidth = Math.max(
    6,
    Math.min(28, (bounds.width / Math.max(points.length, 1)) * 0.68),
  );
  const barGap = Math.min(3, barGroupWidth * 0.14);
  const barWidth = Math.max(2, (barGroupWidth - barGap) / 2);
  const labelIndexes =
    points.length <= 6
      ? points.map((_, index) => index)
      : [
          ...new Set([
            0,
            Math.round((points.length - 1) / 3),
            Math.round(((points.length - 1) * 2) / 3),
            points.length - 1,
          ]),
        ];
  const hasData = points.some((point) => point.disbursed || point.collected);

  const disbursedCoords = useMemo(
    () => getPointCoords(points, "disbursed", maxValue, bounds),
    [points, maxValue, bounds],
  );
  const collectedCoords = useMemo(
    () => getPointCoords(points, "collected", maxValue, bounds),
    [points, maxValue, bounds],
  );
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
  const hoveredDisbursed =
    hoverIndex !== null ? disbursedCoords[hoverIndex] : null;
  const hoveredCollected =
    hoverIndex !== null ? collectedCoords[hoverIndex] : null;
  const tooltipAlignRight = hoveredDisbursed && hoveredDisbursed.x > 510;
  const netFlow = hoveredPoint
    ? (Number(hoveredPoint.collected) || 0) -
      (Number(hoveredPoint.disbursed) || 0)
    : 0;

  const totalOut = points.reduce(
    (sum, point) => sum + (Number(point.disbursed) || 0),
    0,
  );
  const totalIn = points.reduce(
    (sum, point) => sum + (Number(point.collected) || 0),
    0,
  );
  const showAccessFrame = chartMode !== "line";

  const moneyFlowSeries = useMemo(
    () => [
      {
        id: "disbursed",
        key: "disbursed",
        label: "ប្រាក់ចេញ",
        color: "#4472c4",
        gradient: "linear-gradient(180deg, #5b87d6 0%, #3b67b8 100%)",
        borderColor: "#2f5597",
        summaryText: money(totalOut),
      },
      {
        id: "collected",
        key: "collected",
        label: "ប្រាក់ចូល",
        color: "#70ad47",
        gradient: "linear-gradient(180deg, #82be59 0%, #5e9738 100%)",
        borderColor: "#4a7a2b",
        summaryText: money(totalIn),
      },
    ],
    [totalOut, totalIn],
  );

  return (
    <section
      className="cockpit-panel cockpit-enter"
      style={{ animationDelay: "90ms" }}
    >
      <div className="cockpit-panel-head">
        <div className="cockpit-panel-id">
          <span className="cockpit-panel-badge icon-teal">
            <FaChartLine aria-hidden="true" />
          </span>
          <div>
            <h2>លំហូរប្រាក់ចេញ និងចូល</h2>
            <p>Disbursed principal compared with confirmed collections</p>
          </div>
        </div>
        <div className="cockpit-head-tools">
          <SegmentedSwitch
            value={granularity}
            onChange={onGranularityChange}
            ariaLabel="Group money flow by day, month, or year"
            options={[
              { value: "day", label: "តាមថ្ងៃ" },
              { value: "month", label: "តាមខែ" },
              { value: "year", label: "តាមឆ្នាំ" },
            ]}
          />
          <SegmentedSwitch
            value={chartMode}
            onChange={onChartModeChange}
            ariaLabel="Choose money flow chart display"
            options={[
              { value: "bar", label: "សសរ" },
              { value: "line", label: "ខ្សែ" },
              { value: "both", label: "ទាំង ២" },
            ]}
          />
        </div>
      </div>

      <div className="cockpit-stat-strip">
        <span className="cockpit-chip-metric">
          <i className="legend-dot dot-blue" /> ប្រាក់ចេញ:{" "}
          <strong>{money(totalOut)}</strong>
        </span>
        <span className="cockpit-chip-metric">
          <i className="legend-dot dot-green" /> ប្រាក់ចូល:{" "}
          <strong>{money(totalIn)}</strong>
        </span>
        <span className="cockpit-chip-metric">
          សុទ្ធ (Net):{" "}
          <strong
            className={
              totalIn - totalOut >= 0 ? "text-emerald-600" : "text-rose-600"
            }
          >
            {totalIn - totalOut >= 0 ? "+" : ""}
            {money(totalIn - totalOut)}
          </strong>
        </span>
      </div>

      {chartMode === "bar" ? (
        <AccessReportBarChart
          points={points}
          seriesList={moneyFlowSeries}
          formatValue={compactMoney}
          formatTooltipValue={money}
          granularity={granularity}
          animationKey={`${animationKey}-${granularity}-flowbar`}
          ariaLabel="Money out and money in bar chart"
          renderHudContent={(point, prev) => {
            const pointNet =
              (Number(point.collected) || 0) - (Number(point.disbursed) || 0);
            const prevNet = prev
              ? (Number(prev.collected) || 0) - (Number(prev.disbursed) || 0)
              : null;
            const prevBasis = prev ? Number(prev.collected) || 0 : 0;
            const pct =
              prev && prevBasis > 0
                ? Math.round(
                    (((Number(point.collected) || 0) - prevBasis) / prevBasis) *
                      100,
                  )
                : null;
            return (
              <>
                <div className="cockpit-hud-title">
                  <span>{formatBarPeriodFull(point.date, granularity)}</span>
                  <span
                    className={
                      pointNet >= 0 ? "text-emerald-300" : "text-rose-300"
                    }
                  >
                    {pointNet >= 0 ? "+" : ""}
                    {money(pointNet)}
                  </span>
                </div>
                <div className="cockpit-hud-line">
                  <span>
                    <i className="legend-dot dot-blue" /> ប្រាក់ចេញ
                  </span>
                  <strong className="text-sky-300">
                    {money(point.disbursed)}
                  </strong>
                </div>
                <div className="cockpit-hud-line">
                  <span>
                    <i className="legend-dot dot-green" /> ប្រាក់ចូល
                  </span>
                  <strong className="text-emerald-300">
                    {money(point.collected)}
                  </strong>
                </div>
                {pct !== null && prevNet !== null && (
                  <div className="cockpit-hud-line">
                    <span>ធៀបមុន (ចូល)</span>
                    <strong
                      className={
                        pct >= 0 ? "text-emerald-300" : "text-rose-300"
                      }
                    >
                      {pct >= 0 ? `+${pct}%` : `${pct}%`}
                    </strong>
                  </div>
                )}
              </>
            );
          }}
        />
      ) : (
        <div className="access-report-sheet">
          <div className="access-report-legend">
            <span className="access-legend-item">
              <i
                className="access-legend-line-marker is-square"
                style={{ color: "#4472c4" }}
              />
              <span className="access-legend-text">ប្រាក់ចេញ</span>
              <strong>{money(totalOut)}</strong>
            </span>
            <span className="access-legend-item">
              <i
                className="access-legend-line-marker is-diamond"
                style={{ color: "#70ad47" }}
              />
              <span className="access-legend-text">ប្រាក់ចូល</span>
              <strong>{money(totalIn)}</strong>
            </span>
          </div>

          <div className="cockpit-flow-box is-access-framed">
            {points.length === 0 ? (
              <div className="chart-empty">
                មិនមានទិន្នន័យក្នុងចន្លោះថ្ងៃនេះទេ
              </div>
            ) : (
              <>
                <svg
                  key={animationKey}
                  viewBox="0 0 800 228"
                  preserveAspectRatio="none"
                  role="img"
                  aria-label="Money out and money in over time"
                  onMouseMove={handleMouseMove}
                  onMouseLeave={() => setHoverIndex(null)}
                  className="interactive-flow-svg"
                >
                  <defs>
                    <linearGradient id="ckOutArea" x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#4472c4"
                        stopOpacity="0.18"
                      />
                      <stop
                        offset="100%"
                        stopColor="#4472c4"
                        stopOpacity="0.01"
                      />
                    </linearGradient>
                    <linearGradient id="ckInArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#70ad47" stopOpacity="0.2" />
                      <stop
                        offset="100%"
                        stopColor="#70ad47"
                        stopOpacity="0.01"
                      />
                    </linearGradient>
                    <linearGradient
                      id="ckAccessOutBar"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#5b87d6" />
                      <stop offset="100%" stopColor="#3b67b8" />
                    </linearGradient>
                    <linearGradient
                      id="ckAccessInBar"
                      x1="0"
                      y1="0"
                      x2="0"
                      y2="1"
                    >
                      <stop offset="0%" stopColor="#82be59" />
                      <stop offset="100%" stopColor="#5e9738" />
                    </linearGradient>
                  </defs>

                  {points.map((point, index) => {
                    const slotW =
                      points.length > 1
                        ? bounds.width / (points.length - 1)
                        : bounds.width;
                    const cx = getPointX(
                      index,
                      points.length,
                      bounds.left,
                      bounds.width,
                    );
                    const x = Math.max(bounds.left, cx - slotW / 2);
                    const w =
                      Math.min(bounds.left + bounds.width, cx + slotW / 2) - x;
                    const isBandActive = hoverIndex === index;
                    return (
                      <g key={`band-${point.date}`}>
                        {(isBandActive || index % 2 === 1) && (
                          <rect
                            x={x}
                            y={bounds.top}
                            width={Math.max(0, w)}
                            height={bounds.height}
                            className={
                              isBandActive
                                ? "access-svg-hover-band"
                                : "access-svg-alt-band"
                            }
                          />
                        )}
                        {index > 0 && (
                          <line
                            x1={x}
                            x2={x}
                            y1={bounds.top}
                            y2={baselineY + 26}
                            className="access-svg-col-divider"
                          />
                        )}
                      </g>
                    );
                  })}

                  {[0, 1, 2, 3, 4].map((step) => {
                    const y = bounds.top + (bounds.height / 4) * step;
                    const value = maxValue * (1 - step / 4);
                    return (
                      <g key={step}>
                        <line
                          x1={bounds.left}
                          x2="790"
                          y1={y}
                          y2={y}
                          className="chart-grid-line"
                        />
                        <line
                          x1={bounds.left - 4}
                          x2={bounds.left}
                          y1={y}
                          y2={y}
                          className="access-svg-tick-notch"
                        />
                        <text
                          x="48"
                          y={y + 4}
                          textAnchor="end"
                          className="chart-axis-label"
                        >
                          {compactMoney(value)}
                        </text>
                      </g>
                    );
                  })}

                  <rect
                    x={bounds.left}
                    y={baselineY}
                    width={790 - bounds.left}
                    height={26}
                    className="access-svg-x-strip"
                  />

                  <g className="access-svg-axes" aria-hidden="true">
                    <line
                      x1={bounds.left}
                      x2={bounds.left}
                      y1={bounds.top}
                      y2={baselineY}
                    />
                    <line
                      x1={bounds.left}
                      x2="790"
                      y1={baselineY}
                      y2={baselineY}
                    />
                  </g>

                  {chartMode === "line" && hasData && points.length > 1 && (
                    <>
                      <path
                        d={buildSmoothAreaPath(disbursedCoords, baselineY)}
                        fill="url(#ckOutArea)"
                        className="chart-area-fade"
                      />
                      <path
                        d={buildSmoothAreaPath(collectedCoords, baselineY)}
                        fill="url(#ckInArea)"
                        className="chart-area-fade"
                      />
                    </>
                  )}

                  {chartMode !== "line" &&
                    hasData &&
                    points.map((point, index) => {
                      const dCoord = disbursedCoords[index];
                      const cCoord = collectedCoords[index];
                      return (
                        <g
                          key={`flow-bars-${point.date}`}
                          className="flow-chart-bars access-svg-bars"
                        >
                          <rect
                            x={dCoord.x - barGap / 2 - barWidth}
                            y={dCoord.y}
                            width={barWidth}
                            height={baselineY - dCoord.y}
                            rx="2"
                            fill="url(#ckAccessOutBar)"
                            stroke="#2f5597"
                            strokeWidth="0.75"
                            className="flow-chart-bar access-svg-bar"
                          >
                            <title>{`${point.date}: ប្រាក់ចេញ ${money(point.disbursed)}`}</title>
                          </rect>
                          <rect
                            x={dCoord.x + barGap / 2}
                            y={cCoord.y}
                            width={barWidth}
                            height={baselineY - cCoord.y}
                            rx="2"
                            fill="url(#ckAccessInBar)"
                            stroke="#4a7a2b"
                            strokeWidth="0.75"
                            className="flow-chart-bar access-svg-bar"
                          >
                            <title>{`${point.date}: ប្រាក់ចូល ${money(point.collected)}`}</title>
                          </rect>
                        </g>
                      );
                    })}

                  {hasData && (
                    <>
                      <path
                        d={buildSmoothPath(disbursedCoords)}
                        className="chart-line access-line-out"
                      />
                      <path
                        d={buildSmoothPath(collectedCoords)}
                        className="chart-line access-line-in"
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
                    const markerSize = isActive ? 6.5 : 5;
                    return (
                      <g key={point.date}>
                        {hasData && (
                          <>
                            <rect
                              x={dCoord.x - markerSize / 2}
                              y={dCoord.y - markerSize / 2}
                              width={markerSize}
                              height={markerSize}
                              rx="1"
                              className="access-marker access-marker-out"
                            >
                              <title>{`${point.date}: Disbursed ${money(point.disbursed)}`}</title>
                            </rect>
                            <rect
                              x={cCoord.x - markerSize / 2}
                              y={cCoord.y - markerSize / 2}
                              width={markerSize}
                              height={markerSize}
                              rx="1"
                              transform={`rotate(45 ${cCoord.x} ${cCoord.y})`}
                              className="access-marker access-marker-in"
                            >
                              <title>{`${point.date}: Collected ${money(point.collected)}`}</title>
                            </rect>
                          </>
                        )}
                        {labelIndexes.includes(index) && (
                          <text
                            x={dCoord.x}
                            y={baselineY + 17}
                            textAnchor="middle"
                            className={`chart-axis-label ${isActive ? "chart-axis-active" : ""}`}
                          >
                            {formatChartDate(point.date, granularity)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>

                {hoveredPoint && (
                  <div
                    className="cockpit-hud cockpit-hud-compare access-hud-smooth"
                    role="status"
                  >
                    <div className="cockpit-hud-title">
                      <span>{hoveredPoint.date}</span>
                      <span
                        className={
                          netFlow >= 0 ? "text-emerald-300" : "text-rose-300"
                        }
                      >
                        {netFlow >= 0 ? "+" : ""}
                        {money(netFlow)}
                      </span>
                    </div>
                    <div className="cockpit-hud-line">
                      <span>
                        <i
                          className="access-legend-swatch"
                          style={{ background: "#4472c4" }}
                        />{" "}
                        ប្រាក់ចេញ
                      </span>
                      <strong className="text-sky-300">
                        {money(hoveredPoint.disbursed)}
                      </strong>
                    </div>
                    <div className="cockpit-hud-line">
                      <span>
                        <i
                          className="access-legend-swatch"
                          style={{ background: "#70ad47" }}
                        />{" "}
                        ប្រាក់ចូល
                      </span>
                      <strong className="text-emerald-300">
                        {money(hoveredPoint.collected)}
                      </strong>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function formatBarPeriodLabel(value, granularity) {
  if (granularity === "year") return value;
  if (granularity === "month") {
    const [year, month] = value.split("-");
    return `${month}/${year}`;
  }
  const [, month, day] = value.split("-");
  return `${day}/${month}`;
}

function formatBarPeriodFull(value, granularity) {
  if (granularity === "year") return `ឆ្នាំ ${value}`;
  if (granularity === "month") {
    const [year, month] = value.split("-");
    return `ខែ ${month}/${year}`;
  }
  return `ថ្ងៃ ${value}`;
}

function ContractBarsBlock({
  series,
  counts,
  metricMode,
  orientation = "vertical",
  animationKey,
}) {
  const {
    granularity,
    points,
    amounts = { total: 0, new: 0, renewed: 0 },
  } = series;
  const isMoney = metricMode === "money";
  const summaryValues = isMoney ? amounts : counts;
  const formatBarValue = isMoney ? compactMoney : formatCount;
  const getComparisonValue = (point) =>
    isMoney ? point.disbursedAmount : point.total;

  const seriesList = useMemo(
    () => [
      {
        id: "total",
        key: isMoney ? "disbursedAmount" : "total",
        label: "សរុប",
        color: "#4472c4",
        gradient:
          orientation === "horizontal"
            ? "linear-gradient(90deg, #5b87d6 0%, #3b67b8 100%)"
            : "linear-gradient(180deg, #5b87d6 0%, #3b67b8 100%)",
        borderColor: "#2f5597",
        summaryText: formatBarValue(summaryValues.total),
      },
      {
        id: "new",
        key: isMoney ? "newDisbursedAmount" : "new",
        label: "ថ្មី",
        color: "#70ad47",
        gradient:
          orientation === "horizontal"
            ? "linear-gradient(90deg, #82be59 0%, #5e9738 100%)"
            : "linear-gradient(180deg, #82be59 0%, #5e9738 100%)",
        borderColor: "#4a7a2b",
        summaryText: formatBarValue(summaryValues.new),
      },
      {
        id: "renewed",
        key: isMoney ? "renewedDisbursedAmount" : "renewed",
        label: "ដាក់ឡើងវិញ",
        color: "#7030a0",
        gradient:
          orientation === "horizontal"
            ? "linear-gradient(90deg, #8c4ebf 0%, #632890 100%)"
            : "linear-gradient(180deg, #8c4ebf 0%, #632890 100%)",
        borderColor: "#4c1e6e",
        summaryText: formatBarValue(summaryValues.renewed),
      },
    ],
    [
      isMoney,
      orientation,
      summaryValues.total,
      summaryValues.new,
      summaryValues.renewed,
    ],
  );

  if (orientation === "horizontal") {
    const rows = points.map((point) => ({
      id: point.date,
      label: formatBarPeriodLabel(point.date, granularity),
      values: seriesList.map((seriesItem) => {
        const value = Number(point[seriesItem.key]) || 0;
        return {
          id: seriesItem.id,
          label: seriesItem.label,
          value,
          color: seriesItem.color,
          gradient: seriesItem.gradient,
          borderColor: seriesItem.borderColor,
          displayValue: value > 0 ? formatBarValue(value) : "",
          title: `${formatBarPeriodFull(point.date, granularity)} · ${seriesItem.label}: ${isMoney ? money(value) : formatCount(value)}`,
        };
      }),
    }));
    return (
      <AccessReportHorizontalBarChart
        rows={rows}
        legendItems={seriesList}
        formatTick={formatBarValue}
        animationKey={`${animationKey}-${granularity}-${metricMode}-hbar`}
        ariaLabel={`${isMoney ? "Contract disbursement amounts" : "Contract counts"} horizontal bar chart`}
      />
    );
  }

  return (
    <AccessReportBarChart
      points={points}
      seriesList={seriesList}
      formatValue={formatBarValue}
      formatTooltipValue={isMoney ? money : formatCount}
      granularity={granularity}
      animationKey={`${animationKey}-${granularity}-${metricMode}`}
      ariaLabel={`${isMoney ? "Contract disbursement amounts" : "Contract counts"} bar chart`}
      renderHudContent={(hoveredPoint, prevPoint) => {
        let diffPct = null;
        if (prevPoint && getComparisonValue(prevPoint) > 0) {
          diffPct = Math.round(
            ((getComparisonValue(hoveredPoint) -
              getComparisonValue(prevPoint)) /
              getComparisonValue(prevPoint)) *
              100,
          );
        }
        return (
          <>
            <div className="cockpit-hud-title">
              <span>{formatBarPeriodFull(hoveredPoint.date, granularity)}</span>
              {diffPct !== null && (
                <span
                  className={`compare-delta-badge ${diffPct >= 0 ? "delta-up" : "delta-down"}`}
                >
                  {diffPct >= 0 ? `+${diffPct}%` : `${diffPct}%`} ធៀបមុន
                </span>
              )}
            </div>
            <div className="cockpit-hud-line">
              <span>
                <i className="legend-dot dot-blue" /> សរុប
              </span>
              <strong>
                {formatCount(hoveredPoint.total)} ·{" "}
                {money(hoveredPoint.disbursedAmount)}
              </strong>
            </div>
            <div className="cockpit-hud-line">
              <span>
                <i className="legend-dot dot-green" /> ថ្មី
              </span>
              <strong>
                {formatCount(hoveredPoint.new)} ·{" "}
                {money(hoveredPoint.newDisbursedAmount)}
              </strong>
            </div>
            <div className="cockpit-hud-line">
              <span>
                <i className="legend-dot dot-purple" /> ដាក់ឡើងវិញ
              </span>
              <strong>
                {formatCount(hoveredPoint.renewed)} ·{" "}
                {money(hoveredPoint.renewedDisbursedAmount)}
              </strong>
            </div>
          </>
        );
      }}
    />
  );
}

function CashflowBarsBlock({ series, orientation = "vertical", animationKey }) {
  const { granularity, points, cashTotals } = series;
  const isH = orientation === "horizontal";
  const seriesList = useMemo(
    () => [
      {
        id: "received",
        key: "receivedAmount",
        label: "ទទួលបាន",
        color: "#4472c4",
        gradient: isH
          ? "linear-gradient(90deg, #5b87d6 0%, #3b67b8 100%)"
          : "linear-gradient(180deg, #5b87d6 0%, #3b67b8 100%)",
        borderColor: "#2f5597",
        summaryText: compactMoney(cashTotals.received),
      },
      {
        id: "principal",
        key: "principalPaidAmount",
        label: "បង់ដើម",
        color: "#70ad47",
        gradient: isH
          ? "linear-gradient(90deg, #82be59 0%, #5e9738 100%)"
          : "linear-gradient(180deg, #82be59 0%, #5e9738 100%)",
        borderColor: "#4a7a2b",
        summaryText: compactMoney(cashTotals.principal),
      },
      {
        id: "redeem",
        key: "redeemPrincipalAmount",
        label: "លោះ",
        color: "#7030a0",
        gradient: isH
          ? "linear-gradient(90deg, #8c4ebf 0%, #632890 100%)"
          : "linear-gradient(180deg, #8c4ebf 0%, #632890 100%)",
        borderColor: "#4c1e6e",
        summaryText: compactMoney(cashTotals.redeem),
      },
      {
        id: "renewal",
        key: "renewedDisbursedAmount",
        label: "ដាក់ឡើងវិញ",
        color: "#ed7d31",
        gradient: isH
          ? "linear-gradient(90deg, #f39552 0%, #d96b1f 100%)"
          : "linear-gradient(180deg, #f39552 0%, #d96b1f 100%)",
        borderColor: "#ae5214",
        summaryText: compactMoney(cashTotals.renewal),
      },
      {
        id: "nonCompliance",
        key: "nonComplianceAmount",
        label: "ខុសលក្ខខណ្ឌ",
        color: "#c00000",
        gradient: isH
          ? "linear-gradient(90deg, #df3f3f 0%, #b51818 100%)"
          : "linear-gradient(180deg, #df3f3f 0%, #b51818 100%)",
        borderColor: "#8d1111",
        summaryText: compactMoney(cashTotals.nonCompliance),
      },
    ],
    [
      isH,
      cashTotals.received,
      cashTotals.principal,
      cashTotals.redeem,
      cashTotals.renewal,
      cashTotals.nonCompliance,
    ],
  );

  if (isH) {
    const rows = points.map((point) => ({
      id: point.date,
      label: formatBarPeriodLabel(point.date, granularity),
      values: seriesList.map((category) => {
        const value = Number(point[category.key]) || 0;
        return {
          id: category.id,
          label: category.label,
          value,
          color: category.color,
          gradient: category.gradient,
          borderColor: category.borderColor,
          displayValue: value > 0 ? compactMoney(value) : "",
          title: `${formatBarPeriodFull(point.date, granularity)} · ${category.label}: ${money(value)}`,
        };
      }),
    }));
    return (
      <AccessReportHorizontalBarChart
        rows={rows}
        legendItems={seriesList}
        formatTick={compactMoney}
        animationKey={`${animationKey}-${granularity}-cashflow-hbar`}
        ariaLabel="Cashflow amounts horizontal bar chart"
      />
    );
  }

  return (
    <AccessReportBarChart
      points={points}
      seriesList={seriesList}
      formatValue={compactMoney}
      formatTooltipValue={money}
      granularity={granularity}
      animationKey={`${animationKey}-${granularity}-cashflow`}
      ariaLabel="Cashflow amounts by period"
      renderHudContent={(hoveredPoint, previousPoint) => {
        const previousReceived = Number(previousPoint?.receivedAmount) || 0;
        const received = Number(hoveredPoint?.receivedAmount) || 0;
        const receivedChange =
          previousReceived > 0
            ? Math.round(
                ((received - previousReceived) / previousReceived) * 100,
              )
            : null;
        return (
          <>
            <div className="cockpit-hud-title">
              <span>{formatBarPeriodFull(hoveredPoint.date, granularity)}</span>
              {receivedChange !== null && (
                <span
                  className={`compare-delta-badge ${receivedChange >= 0 ? "delta-up" : "delta-down"}`}
                >
                  {receivedChange >= 0
                    ? `+${receivedChange}%`
                    : `${receivedChange}%`}{" "}
                  ធៀបមុន
                </span>
              )}
            </div>
            {seriesList.map((category) => (
              <div key={category.id} className="cockpit-hud-line">
                <span>
                  <i
                    className="access-legend-swatch"
                    style={{ background: category.color }}
                  />{" "}
                  {category.label}
                </span>
                <strong>{money(hoveredPoint[category.key])}</strong>
              </div>
            ))}
          </>
        );
      }}
    />
  );
}

function CockpitComparisonDeck({
  series,
  counts,
  metricMode,
  onMetricModeChange,
  onGranularityChange,
  animationKey,
}) {
  const [activeLens, setActiveLens] = useState("contracts");
  const [orientation, setOrientation] = useState("vertical");
  const { granularity, spanDays = 0 } = series;

  return (
    <section
      className="cockpit-panel cockpit-enter"
      style={{ animationDelay: "150ms" }}
    >
      <div className="cockpit-panel-head">
        <div className="cockpit-panel-id">
          <span className="cockpit-panel-badge icon-blue">
            <FaUsers aria-hidden="true" />
          </span>
          <div>
            <h2>
              {activeLens === "contracts"
                ? "ប្រៀបធៀបចំនួនកិច្ចសន្យាអតិថិជន"
                : activeLens === "cashflow"
                  ? "ប្រៀបធៀបទឹកប្រាក់ទទួលបាន និងប្រភេទបង់ប្រាក់"
                  : "ប្រៀបធៀបកិច្ចសន្យា និងសាច់ប្រាក់ (Split)"}
            </h2>
            <p>ប្រៀបធៀបទិន្នន័យតាមថ្ងៃ ខែ និងឆ្នាំ</p>
          </div>
        </div>

        <div className="cockpit-head-tools">
          <div
            className="cockpit-deck-tabs"
            role="tablist"
            aria-label="Comparison analytics view"
          >
            {[
              { id: "contracts", label: "កិច្ចសន្យា" },
              { id: "cashflow", label: "ប្រភេទបង់ប្រាក់" },
              { id: "both", label: "បង្ហាញទាំង ២" },
            ].map((lens) => (
              <button
                key={lens.id}
                type="button"
                role="tab"
                aria-selected={activeLens === lens.id}
                onClick={() => setActiveLens(lens.id)}
                className={`cockpit-deck-tab ${activeLens === lens.id ? "is-active" : ""}`}
              >
                {lens.label}
              </button>
            ))}
          </div>

          <SegmentedSwitch
            value={orientation}
            onChange={setOrientation}
            ariaLabel="Choose bar chart orientation"
            options={[
              { value: "vertical", label: "ឈរ" },
              { value: "horizontal", label: "ផ្តេក" },
            ]}
          />

          {activeLens !== "cashflow" && (
            <SegmentedSwitch
              value={metricMode}
              onChange={onMetricModeChange}
              ariaLabel="Contract chart value type"
              options={[
                { value: "count", label: "ចំនួន" },
                { value: "money", label: "ទឹកប្រាក់" },
              ]}
            />
          )}

          <SegmentedSwitch
            value={granularity}
            onChange={onGranularityChange}
            ariaLabel="Bar chart period grouping"
            disabledPredicate={(option) =>
              spanDays > 730 && option.value !== "year"
            }
            options={[
              { value: "day", label: "តាមថ្ងៃ" },
              { value: "month", label: "តាមខែ" },
              { value: "year", label: "តាមឆ្នាំ" },
            ]}
          />
        </div>
      </div>

      {activeLens === "contracts" && (
        <ContractBarsBlock
          series={series}
          counts={counts}
          metricMode={metricMode}
          orientation={orientation}
          animationKey={animationKey}
        />
      )}

      {activeLens === "cashflow" && (
        <CashflowBarsBlock
          series={series}
          orientation={orientation}
          animationKey={animationKey}
        />
      )}

      {activeLens === "both" && (
        <div className="cockpit-split-stack">
          <ContractBarsBlock
            series={series}
            counts={counts}
            metricMode={metricMode}
            orientation={orientation}
            animationKey={animationKey}
          />
          <CashflowBarsBlock
            series={series}
            orientation={orientation}
            animationKey={animationKey}
          />
        </div>
      )}
    </section>
  );
}

function buildDonutArcPath(cx, cy, radius, startAngle, endAngle) {
  const pointAt = (angle) => {
    const radians = (angle * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(radians),
      y: cy + radius * Math.sin(radians),
    };
  };
  const start = pointAt(startAngle);
  const end = pointAt(endAngle);
  const span = endAngle - startAngle;
  if (span >= 359.999) {
    const middle = pointAt(startAngle + 180);
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 1 1 ${middle.x} ${middle.y} A ${radius} ${radius} 0 1 1 ${end.x} ${end.y}`;
  }
  return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${span > 180 ? 1 : 0} 1 ${end.x} ${end.y}`;
}

function CockpitDeviceDuo({
  pawnPriceGroups,
  modelCountGroups,
  statusFilter,
  onStatusFilterChange,
  loading,
  error,
}) {
  const [hoveredModelId, setHoveredModelId] = useState(null);
  const [deviceChartMode, setDeviceChartMode] = useState("horizontal");
  useEffect(() => {
    setHoveredModelId(null);
  }, [modelCountGroups]);

  const totalRequests = pawnPriceGroups.reduce(
    (sum, group) => sum + group.count,
    0,
  );
  const pricedGroups = pawnPriceGroups.filter((group) => group.priceCount > 0);
  const highestPawnPrice = pricedGroups.length
    ? Math.max(...pricedGroups.map((group) => group.maxPrice))
    : null;
  const lowestPawnPrice = pricedGroups.length
    ? Math.min(...pricedGroups.map((group) => group.minPrice))
    : null;
  const highestPriceModels = pricedGroups.filter(
    (group) => group.maxPrice === highestPawnPrice,
  );
  const lowestPriceModels = pricedGroups.filter(
    (group) => group.minPrice === lowestPawnPrice,
  );
  const describeModels = (models) =>
    models.length > 1
      ? `${models[0].label} +${models.length - 1}`
      : models[0]?.label || "—";

  const pawnRows = pawnPriceGroups.map((group, index) => ({
    id: group.id,
    rank: index + 1,
    label: group.label,
    values:
      group.priceCount > 0
        ? [
            {
              id: "min",
              label: "ទាប",
              value: group.minPrice,
              color: "#4472c4",
              gradient: "linear-gradient(90deg, #5b87d6 0%, #3b67b8 100%)",
              borderColor: "#2f5597",
              displayValue: money(group.minPrice),
              title: `${group.label} · ទាប: ${money(group.minPrice)}`,
            },
            {
              id: "max",
              label: "ខ្ពស់",
              value: group.maxPrice,
              color: "#70ad47",
              gradient: "linear-gradient(90deg, #82be59 0%, #5e9738 100%)",
              borderColor: "#4a7a2b",
              displayValue: money(group.maxPrice),
              title: `${group.label} · ខ្ពស់: ${money(group.maxPrice)}`,
            },
          ]
        : [
            {
              id: "empty",
              label: "គ្មានតម្លៃ",
              value: 0,
              color: "#94a3b8",
              displayValue: "—",
            },
          ],
  }));

  const totalDevices = modelCountGroups.reduce(
    (sum, group) => sum + group.count,
    0,
  );
  const deviceCountRows = modelCountGroups.map((group, index) => {
    const pct = totalDevices > 0 ? (group.count / totalDevices) * 100 : 0;
    return {
      id: group.id,
      rank: index + 1,
      label: group.label,
      values: [
        {
          id: "count",
          label: group.label,
          value: group.count,
          color: group.color,
          gradient: group.color,
          borderColor: "rgba(15, 23, 42, 0.25)",
          displayValue: `${formatCount(group.count)} (${pct.toFixed(1)}%)`,
          title: `${group.label}: ${formatCount(group.count)} (${pct.toFixed(1)}%)`,
        },
      ],
    };
  });

  let startAngle = -90;
  const slices = modelCountGroups
    .filter(({ count }) => count > 0)
    .map((group) => {
      const span = totalDevices > 0 ? (group.count / totalDevices) * 360 : 0;
      const slice = {
        ...group,
        path: buildDonutArcPath(84, 84, 60, startAngle, startAngle + span),
        percentage: totalDevices > 0 ? (group.count / totalDevices) * 100 : 0,
      };
      startAngle += span;
      return slice;
    });
  const hoveredSlice =
    slices.find((slice) => slice.id === hoveredModelId) || null;

  return (
    <div className="cockpit-device-duo">
      {/* Left: Access Horizontal Bar Chart for Pawn Price */}
      <section
        className="cockpit-panel cockpit-enter"
        style={{ animationDelay: "210ms" }}
      >
        <div className="cockpit-panel-head">
          <div className="cockpit-panel-id">
            <span className="cockpit-panel-badge icon-orange">
              <FaMobileAlt aria-hidden="true" />
            </span>
            <div>
              <h2>Pawn Price តាម Model Device</h2>
              <p>
                ជួរតម្លៃទាបបំផុត និងខ្ពស់បំផុត · {formatCount(totalRequests)}{" "}
                សំណើ
              </p>
            </div>
          </div>
        </div>

        {error ? (
          <p role="alert" className="dashboard-alert">
            មិនអាចទាញយកទិន្នន័យ Model Device បាន៖ {error}
          </p>
        ) : loading ? (
          <p role="status" className="device-request-message">
            កំពុងផ្ទុកទិន្នន័យ Model Device...
          </p>
        ) : pawnPriceGroups.length === 0 ? (
          <p className="chart-empty">មិនមានទិន្នន័យ Model Device ទេ។</p>
        ) : (
          <>
            <div className="cockpit-extremes">
              <div className="cockpit-extreme-box is-max">
                <span>Pawn Price ខ្ពស់បំផុត</span>
                <strong
                  title={highestPriceModels
                    .map((group) => group.label)
                    .join(", ")}
                >
                  {describeModels(highestPriceModels)}
                </strong>
                <b>
                  {highestPawnPrice === null ? "—" : money(highestPawnPrice)}
                </b>
              </div>
              <div className="cockpit-extreme-box is-min">
                <span>Pawn Price ទាបបំផុត</span>
                <strong
                  title={lowestPriceModels
                    .map((group) => group.label)
                    .join(", ")}
                >
                  {describeModels(lowestPriceModels)}
                </strong>
                <b>{lowestPawnPrice === null ? "—" : money(lowestPawnPrice)}</b>
              </div>
            </div>

            <AccessReportHorizontalBarChart
              rows={pawnRows}
              legendItems={[
                {
                  id: "min",
                  label: "ទាប (Min)",
                  color: "#4472c4",
                  summaryText:
                    lowestPawnPrice === null ? "—" : money(lowestPawnPrice),
                },
                {
                  id: "max",
                  label: "ខ្ពស់ (Max)",
                  color: "#70ad47",
                  summaryText:
                    highestPawnPrice === null ? "—" : money(highestPawnPrice),
                },
              ]}
              maxValue={highestPawnPrice || 1}
              formatTick={compactMoney}
              animationKey={`pawn-hbar-${pawnPriceGroups.length}`}
              ariaLabel="Pawn price horizontal bar chart by device model"
            />
          </>
        )}
      </section>

      {/* Right: Device Count Horizontal Access Bar Chart / Ring */}
      <section
        className="cockpit-panel cockpit-enter"
        style={{ animationDelay: "250ms" }}
      >
        <div className="cockpit-panel-head">
          <div className="cockpit-panel-id">
            <span className="cockpit-panel-badge icon-indigo">
              <FaMobileAlt aria-hidden="true" />
            </span>
            <div>
              <h2>ចំនួន Device តាម Model</h2>
              <p>{formatCount(totalDevices)} Devices</p>
            </div>
          </div>
          <div className="cockpit-head-tools">
            <SegmentedSwitch
              value={deviceChartMode}
              onChange={setDeviceChartMode}
              ariaLabel="Choose device count chart style"
              options={[
                { value: "horizontal", label: "ផ្តេក" },
                { value: "ring", label: "រង្វង់" },
              ]}
            />
            <SegmentedSwitch
              value={statusFilter}
              onChange={onStatusFilterChange}
              ariaLabel="Filter device count by contract status"
              options={[
                { value: "all", label: "ទាំងអស់" },
                { value: "activated", label: "Activated" },
                { value: "redeem", label: "Redeem" },
              ]}
            />
          </div>
        </div>

        {error ? (
          <p role="alert" className="dashboard-alert">
            មិនអាចទាញយកចំនួន Device បាន៖ {error}
          </p>
        ) : loading ? (
          <p role="status" className="device-request-message">
            កំពុងផ្ទុកចំនួន Device...
          </p>
        ) : modelCountGroups.length === 0 ? (
          <p className="chart-empty">
            មិនមានទិន្នន័យ Device ក្នុងស្ថានភាពនេះទេ។
          </p>
        ) : deviceChartMode === "horizontal" ? (
          <AccessReportHorizontalBarChart
            rows={deviceCountRows}
            legendItems={[
              {
                id: "total",
                label: "ចំនួន Device សរុប",
                color: "#4472c4",
                summaryText: formatCount(totalDevices),
              },
            ]}
            formatTick={formatCount}
            animationKey={`device-hbar-${statusFilter}-${modelCountGroups.length}`}
            ariaLabel="Device count horizontal bar chart by model"
            hoveredId={hoveredModelId}
            onHoverIdChange={setHoveredModelId}
          />
        ) : (
          <div className="access-report-sheet">
            <div className="access-report-legend">
              <span className="access-legend-item">
                <i
                  className="access-legend-swatch"
                  style={{ background: "#4472c4" }}
                />
                <span className="access-legend-text">ចំនួន Device សរុប</span>
                <strong>{formatCount(totalDevices)}</strong>
              </span>
            </div>
            <div className="cockpit-device-matrix access-ring-pad">
              <svg
                className="cockpit-ring-svg"
                viewBox="0 0 168 168"
                role="img"
                aria-label="Device count distribution by model"
              >
                <circle cx="84" cy="84" r="60" className="cockpit-ring-track" />
                {slices.map((slice) => (
                  <path
                    key={slice.id}
                    d={slice.path}
                    fill="none"
                    stroke={slice.color}
                    strokeWidth={hoveredModelId === slice.id ? 22 : 18}
                    className={`cockpit-ring-arc ${hoveredModelId !== null && hoveredModelId !== slice.id ? "is-dimmed" : ""}`}
                    onMouseEnter={() => setHoveredModelId(slice.id)}
                    onMouseLeave={() => setHoveredModelId(null)}
                  >
                    <title>{`${slice.label}: ${formatCount(slice.count)} (${slice.percentage.toFixed(1)}%)`}</title>
                  </path>
                ))}
                <text x="84" y="80" textAnchor="middle" className="donut-total">
                  {formatCount(
                    hoveredSlice ? hoveredSlice.count : totalDevices,
                  )}
                </text>
                <text
                  x="84"
                  y="99"
                  textAnchor="middle"
                  className="donut-caption"
                >
                  {hoveredSlice
                    ? `${hoveredSlice.percentage.toFixed(1)}%`
                    : "Devices"}
                </text>
              </svg>

              <div
                className="cockpit-device-rows"
                role="list"
                aria-label="Device counts by model"
              >
                {modelCountGroups.map((group) => {
                  const percentage =
                    totalDevices > 0 ? (group.count / totalDevices) * 100 : 0;
                  return (
                    <div
                      key={group.id}
                      role="listitem"
                      className={`cockpit-device-row ${hoveredModelId === group.id ? "is-active" : ""}`}
                      onMouseEnter={() => setHoveredModelId(group.id)}
                      onMouseLeave={() => setHoveredModelId(null)}
                    >
                      <div className="cockpit-device-row-meta">
                        <span className="cockpit-device-row-label">
                          <i
                            className="access-legend-swatch"
                            style={{ backgroundColor: group.color }}
                          />
                          <span title={group.label}>{group.label}</span>
                        </span>
                        <strong>
                          {formatCount(group.count)} ({percentage.toFixed(0)}%)
                        </strong>
                      </div>
                      <div className="cockpit-device-bar-bg">
                        <span
                          className="cockpit-device-bar-fill"
                          style={{
                            width: `${percentage}%`,
                            backgroundColor: group.color,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function Dashboard({ targetProgressPermissionRoute = Route.target } = {}) {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const canPerformTargetAction = usePageActionPermissions(
    targetProgressPermissionRoute,
  );
  const canReadTargets = canPerformTargetAction("read");
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dashboardTargets, setDashboardTargets] = useState([]);
  const [dashboardTargetsLoading, setDashboardTargetsLoading] = useState(true);
  const [dashboardTargetsError, setDashboardTargetsError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [range, setRange] = useState(() =>
    getRangeFromSearchParams(searchParams),
  );
  const [barGranularity, setBarGranularity] = useState("auto");
  const [barMetricMode, setBarMetricMode] = useState("count");
  const [moneyFlowGranularity, setMoneyFlowGranularity] = useState("month");
  const [moneyFlowChartMode, setMoneyFlowChartMode] = useState("bar");
  const [deviceCountStatusFilter, setDeviceCountStatusFilter] = useState("all");
  const [hoveredStatusId, setHoveredStatusId] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const rootRef = useRef(null);
  const today = getCambodiaDate();

  useEffect(() => {
    const handleBrandChange = () => setRefreshVersion((version) => version + 1);
    window.addEventListener("active-brand-changed", handleBrandChange);
    return () =>
      window.removeEventListener("active-brand-changed", handleBrandChange);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    let isCurrent = true;
    setLoading(true);
    setError("");
    getDashboardContracts({ signal: controller.signal })
      .then((result) => {
        if (isCurrent) setContracts(result);
      })
      .catch((requestError) => {
        if (isCurrent && !controller.signal.aborted) {
          setError(requestError.message || "Could not load dashboard data");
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
    if (!canReadTargets) {
      setDashboardTargets([]);
      setDashboardTargetsError("");
      setDashboardTargetsLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    let isCurrent = true;
    setDashboardTargetsLoading(true);
    setDashboardTargetsError("");
    listTargets({ signal: controller.signal, includePeriods: true })
      .then(({ targets }) => {
        if (isCurrent) setDashboardTargets(targets);
      })
      .catch((requestError) => {
        if (isCurrent && !controller.signal.aborted) {
          setDashboardTargets([]);
          setDashboardTargetsError(
            requestError.message || "Could not load Target progress",
          );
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

  const currentMetrics = useMemo(
    () => buildDashboardMetrics(contracts, { isAll: true }, today),
    [contracts, today],
  );

  const contractBarSeries = useMemo(
    () =>
      buildContractBarSeries(
        contracts,
        range,
        barGranularity,
        today,
        metrics.dailyFinancialTotals,
      ),
    [contracts, range, barGranularity, today, metrics.dailyFinancialTotals],
  );

  const deviceModelPawnPriceGroups = useMemo(
    () => buildDeviceModelPawnPriceGroups(contracts),
    [contracts],
  );

  const deviceModelCountGroups = useMemo(
    () => buildDeviceModelGroups(contracts, deviceCountStatusFilter),
    [contracts, deviceCountStatusFilter],
  );

  const handleDateFilter = ({ start, end }) => {
    if (!start) {
      setBarGranularity("auto");
      setRange({ isAll: true });
      setSearchParams({}, { replace: true });
      return;
    }
    const startKey = toLocalDateKey(start);
    const endKey = toLocalDateKey(end || start);
    setBarGranularity("auto");
    setRange({ isAll: false, start: startKey, end: endKey });
    setSearchParams({ start: startKey, end: endKey }, { replace: true });
  };

  const refreshData = () => {
    setRefreshing(true);
    setRefreshVersion((version) => version + 1);
  };

  const timeframeLabel = range.isAll
    ? "គ្រប់ពេលវេលា · All time"
    : `${range.start} — ${range.end}`;
  const dateFilterRange = range.isAll
    ? undefined
    : {
        start: new Date(`${range.start}T00:00:00`),
        end: new Date(`${range.end}T00:00:00`),
      };
  const collectionRatio = getCollectionRatio(
    currentMetrics.summary.principalCollected,
    currentMetrics.summary.principalDisbursed,
  );
  const gaugeRadius = 35;
  const gaugeCircumference = 2 * Math.PI * gaugeRadius;
  const gaugeOffset =
    gaugeCircumference *
    (1 - Math.min(100, Math.max(0, collectionRatio)) / 100);
  const animationKey = `${range.isAll ? "all" : `${range.start}-${range.end}`}-${refreshVersion}`;

  const openMetricDetail = (metricKey) => {
    if (loading && contracts.length === 0) return;
    const nextQuery = range.isAll
      ? ""
      : `?start=${encodeURIComponent(range.start)}&end=${encodeURIComponent(range.end)}`;
    navigate(
      `${Route.dashboardDetail.replace(":metric", metricKey)}${nextQuery}`,
    );
  };

  const totalCollectedInPeriod = COLLECTED_LEDGER_ITEMS.reduce(
    (sum, item) => sum + (Number(metrics.summary[item.key]) || 0),
    0,
  );
  const totalOutstandingMoneyInPeriod = OUTSTANDING_LEDGER_ITEMS.filter(
    (item) => !item.numeric,
  ).reduce((sum, item) => sum + (Number(metrics.summary[item.key]) || 0), 0);
  const totalStatusCount = metrics.statusGroups.reduce(
    (sum, group) => sum + group.count,
    0,
  );

  const handleScroll = (event) => {
    const shouldShow = event.currentTarget.scrollTop > 220;
    setShowScrollTop((current) =>
      current === shouldShow ? current : shouldShow,
    );
  };

  return (
    <main
      ref={rootRef}
      onScroll={handleScroll}
      className="dashboard-root cockpit-root"
    >
      <div className="cockpit-inner">
        {/* ── Floating Top Navigation Command Strip ── */}
        <header className="cockpit-topbar cockpit-enter">
          <div className="cockpit-brand-cluster">
            <span className="cockpit-emblem">
              <FaChartLine aria-hidden="true" />
            </span>
            <div className="cockpit-title-wrap">
              <h1>Dashboard</h1>
              <div className="cockpit-meta-pills">
                <span className="cockpit-pill is-date">
                  <FaCalendarAlt aria-hidden="true" /> {today}
                </span>
              </div>
            </div>
          </div>

          <div className="cockpit-toolbar-right dashboard-no-print">
            {/* <DateFilterDropdown
              key={range.isAll ? "all" : `${range.start}-${range.end}`}
              align="left"
              initialRange={dateFilterRange}
              onFilter={handleDateFilter}
            />
            <button
              type="button"
              className={`cockpit-btn ${range.isAll ? "is-active" : ""}`}
              onClick={() => {
                setBarGranularity("auto");
                setRange({ isAll: true });
                setSearchParams({}, { replace: true });
              }}
              aria-pressed={range.isAll}
            >
              <FaRedoAlt aria-hidden="true" /> បង្ហាញទាំងអស់
            </button> */}
            <button
              type="button"
              className={`cockpit-btn is-primary ${refreshing ? "is-spinning" : ""}`}
              onClick={refreshData}
              disabled={loading || refreshing}
              aria-label="Refresh dashboard data"
            >
              <FaSyncAlt aria-hidden="true" /> Refresh
            </button>
          </div>
        </header>

        {error && (
          <p role="alert" className="dashboard-alert">
            មិនអាចទាញយកទិន្នន័យ Dashboard បាន៖ {error}
          </p>
        )}
        {loading && (
          <div
            className="dashboard-loading-banner"
            role="status"
            aria-live="polite"
          >
            <span className="loading-spinner-dot" aria-hidden="true" />
            <span>កំពុងទាញយក និងធ្វើបច្ចុប្បន្នភាពទិន្នន័យ Dashboard…</span>
          </div>
        )}

        {/* ── Asymmetric 2-Column Cockpit ── */}
        <div className="cockpit-shell">
          {/* Left Main Interactive Analytics Stage */}
          <div className="cockpit-stage">
            {/* 3 Highlight Statement Cards */}
            <section
              className="cockpit-spotlight-row"
              aria-label="Primary metrics"
            >
              <article
                className="cockpit-spot-card is-hero-dark cockpit-enter"
                style={{ animationDelay: "30ms" }}
                role="button"
                tabIndex={0}
                aria-label="Open Total money disbursed details"
                onClick={() => openMetricDetail("principalDisbursed")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openMetricDetail("principalDisbursed");
                  }
                }}
              >
                <svg
                  className="cockpit-spot-wave"
                  viewBox="0 0 200 80"
                  aria-hidden="true"
                >
                  <path
                    d="M0 64 Q 35 28, 72 48 T 145 24 T 200 10 L 200 80 L 0 80 Z"
                    fill="rgba(56, 189, 248, 0.25)"
                  />
                </svg>
                <div className="cockpit-spot-head">
                  <div className="cockpit-spot-title">
                    <span>ប្រាក់ចេញសរុប</span>
                    <small>Total money disbursed</small>
                  </div>
                  <span className="cockpit-spot-icon">
                    <FaHandHoldingUsd aria-hidden="true" />
                  </span>
                </div>
                <div className="cockpit-spot-value">
                  {loading && contracts.length === 0 ? (
                    <span className="skeleton-value" aria-hidden="true" />
                  ) : (
                    <AnimatedNumber
                      value={metrics.summary.principalDisbursed}
                    />
                  )}
                </div>
                <div className="cockpit-spot-footer">
                  <div className="cockpit-spot-ratio">
                    <span>ប្រមូលបាន {collectionRatio}%</span>
                    <div className="cockpit-ratio-track">
                      <span
                        className="cockpit-ratio-fill"
                        style={{ width: `${collectionRatio}%` }}
                      />
                    </div>
                  </div>
                  <span className="cockpit-go-badge" aria-hidden="true">
                    <FaArrowRight />
                  </span>
                </div>
              </article>

              <article
                className="cockpit-spot-card cockpit-enter"
                style={{ animationDelay: "60ms" }}
                role="button"
                tabIndex={0}
                aria-label="Open Currently activated contracts details"
                onClick={() => openMetricDetail("activatedContractCount")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openMetricDetail("activatedContractCount");
                  }
                }}
              >
                <div className="cockpit-spot-head">
                  <div className="cockpit-spot-title">
                    <span>កុងត្រា Activated</span>
                    <small>Currently activated contracts</small>
                  </div>
                  <span className="cockpit-spot-icon icon-indigo">
                    <FaShieldAlt aria-hidden="true" />
                  </span>
                </div>
                <div className="cockpit-spot-value text-indigo-700">
                  {loading && contracts.length === 0 ? (
                    <span className="skeleton-value" aria-hidden="true" />
                  ) : (
                    <AnimatedNumber
                      value={metrics.summary.activatedContractCount}
                      numeric
                    />
                  )}
                </div>
                <div className="cockpit-spot-footer">
                  <span className="cockpit-spot-subval">
                    <span>ប្រាក់ដើម:</span>
                    <strong>
                      {loading
                        ? "…"
                        : money(metrics.summary.activatedPrincipalTotal)}
                    </strong>
                  </span>
                  <span className="cockpit-go-badge" aria-hidden="true">
                    <FaArrowRight />
                  </span>
                </div>
              </article>

              <article
                className="cockpit-spot-card cockpit-enter"
                style={{ animationDelay: "90ms" }}
                role="button"
                tabIndex={0}
                aria-label="Open All contract customers details"
                onClick={() => openMetricDetail("customerCount")}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    openMetricDetail("customerCount");
                  }
                }}
              >
                <div className="cockpit-spot-head">
                  <div className="cockpit-spot-title">
                    <span>អតិថិជនសរុប</span>
                    <small>All contract customers</small>
                  </div>
                  <span className="cockpit-spot-icon icon-purple">
                    <FaUsers aria-hidden="true" />
                  </span>
                </div>
                <div className="cockpit-spot-value text-violet-700">
                  {loading && contracts.length === 0 ? (
                    <span className="skeleton-value" aria-hidden="true" />
                  ) : (
                    <AnimatedNumber
                      value={metrics.summary.customerCount}
                      numeric
                    />
                  )}
                </div>
                <div className="cockpit-spot-footer">
                  <span className="cockpit-spot-subval">
                    <span>កិច្ចសន្យាក្នុងរយៈពេល:</span>
                    <strong>{formatCount(metrics.contractCounts.total)}</strong>
                  </span>
                  <span className="cockpit-go-badge" aria-hidden="true">
                    <FaArrowRight />
                  </span>
                </div>
              </article>
            </section>

            <CockpitMoneyFlow
              points={metrics.chart}
              granularity={metrics.granularity}
              onGranularityChange={setMoneyFlowGranularity}
              chartMode={moneyFlowChartMode}
              onChartModeChange={setMoneyFlowChartMode}
              animationKey={animationKey}
            />

            <CockpitComparisonDeck
              series={contractBarSeries}
              counts={metrics.contractCounts}
              metricMode={barMetricMode}
              onMetricModeChange={setBarMetricMode}
              onGranularityChange={setBarGranularity}
              animationKey={animationKey}
            />

            <CockpitDeviceDuo
              pawnPriceGroups={deviceModelPawnPriceGroups}
              modelCountGroups={deviceModelCountGroups}
              statusFilter={deviceCountStatusFilter}
              onStatusFilterChange={setDeviceCountStatusFilter}
              loading={loading}
              error={error}
            />

            {canReadTargets && (
              <div className="cockpit-target-wrap">
                <TargetProgressCard
                  targets={dashboardTargets}
                  loading={dashboardTargetsLoading}
                  error={dashboardTargetsError}
                />
              </div>
            )}
          </div>

          {/* Right Sticky Financial Statement & Risk Ledger Rail */}
          <aside className="cockpit-rail" aria-label="Financial ledger summary">
            {/* 1. All-Time Portfolio Snapshot */}
            <section
              className="cockpit-rail-card cockpit-rail-snapshot cockpit-enter"
              style={{ animationDelay: "70ms" }}
            >
              <div className="cockpit-rail-head">
                <h3>សង្ខេបលំហូរប្រាក់សរុប</h3>
                <span>គិតត្រឹមថ្ងៃនេះ</span>
              </div>

              <div className="cockpit-gauge-row">
                <div className="cockpit-mini-gauge">
                  <svg
                    viewBox="0 0 86 86"
                    role="img"
                    aria-label={`Collection ratio ${collectionRatio}%`}
                  >
                    <defs>
                      <linearGradient
                        id="ckGaugeGrad"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop offset="0%" stopColor="#10b981" />
                        <stop offset="100%" stopColor="#4f46e5" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="43"
                      cy="43"
                      r={gaugeRadius}
                      className="cockpit-mini-gauge-track"
                    />
                    <circle
                      cx="43"
                      cy="43"
                      r={gaugeRadius}
                      stroke="url(#ckGaugeGrad)"
                      strokeDasharray={gaugeCircumference}
                      strokeDashoffset={gaugeOffset}
                      className="cockpit-mini-gauge-fill"
                    />
                  </svg>
                  <div className="cockpit-mini-gauge-center">
                    <strong>{collectionRatio}%</strong>
                    <span>ប្រមូលបាន</span>
                  </div>
                </div>

                <div className="cockpit-snapshot-kpis">
                  <div className="cockpit-snap-cell">
                    <span>ចេញសរុប</span>
                    <strong className="text-indigo-600">
                      <AnimatedNumber
                        value={currentMetrics.summary.principalDisbursed}
                      />
                    </strong>
                  </div>
                  <div className="cockpit-snap-cell">
                    <span>ចូលសរុប</span>
                    <strong className="text-emerald-600">
                      <AnimatedNumber
                        value={currentMetrics.summary.collected}
                      />
                    </strong>
                  </div>
                  <div className="cockpit-snap-cell">
                    <span>នៅសល់សរុប</span>
                    <strong className="text-amber-600">
                      <AnimatedNumber
                        value={currentMetrics.summary.outstanding}
                      />
                    </strong>
                  </div>
                  <div className="cockpit-snap-cell">
                    <span>កិច្ចសន្យាសរុប</span>
                    <strong>
                      <AnimatedNumber
                        value={currentMetrics.contractCounts.total}
                        numeric
                      />
                    </strong>
                  </div>
                </div>
              </div>
              <p className="cockpit-rail-note">
                សង្ខេបគិតត្រឹមថ្ងៃនេះមិនរាប់តាម Filter;
                បញ្ជីខាងក្រោមគិតតាមកាលបរិច្ឆេទដែលបានជ្រើស។
              </p>
            </section>

            {/* 2. Contract Lifecycle Access Horizontal Bar Chart */}
            <section
              className="cockpit-rail-card cockpit-enter"
              style={{ animationDelay: "110ms" }}
            >
              <div className="cockpit-rail-head">
                <h3>ស្ថានភាពកិច្ចសន្យា</h3>
                <span>{formatCount(totalStatusCount)} Contracts</span>
              </div>
              <AccessReportHorizontalBarChart
                compact
                rows={metrics.statusGroups.map((group) => ({
                  id: group.id,
                  label: group.label,
                  values: [
                    {
                      id: group.id,
                      label: group.label,
                      value: group.count,
                      color: group.color,
                      gradient: group.color,
                      borderColor: "rgba(15, 23, 42, 0.2)",
                      displayValue: `${formatCount(group.count)} (${group.percent.toFixed(0)}%)`,
                      title: `${group.label}: ${formatCount(group.count)} (${group.percent.toFixed(1)}%)`,
                    },
                  ],
                }))}
                maxValue={Math.max(
                  1,
                  ...metrics.statusGroups.map((g) => g.count),
                )}
                formatTick={formatCount}
                animationKey={`status-hbar-${totalStatusCount}`}
                ariaLabel="Contract status horizontal bar chart"
                hoveredId={hoveredStatusId}
                onHoverIdChange={setHoveredStatusId}
              />
            </section>

            {/* 3. Collections Ledger */}
            <section
              className="cockpit-rail-card cockpit-enter"
              style={{ animationDelay: "150ms" }}
            >
              <div className="cockpit-rail-head">
                <h3>ចំណូលប្រមូលបាន</h3>
                <span>{money(totalCollectedInPeriod)}</span>
              </div>
              <div className="cockpit-ledger-list">
                {COLLECTED_LEDGER_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const val = Number(metrics.summary[item.key] || 0);
                  const share =
                    totalCollectedInPeriod > 0
                      ? (val / totalCollectedInPeriod) * 100
                      : 0;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className="cockpit-ledger-row"
                      onClick={() => openMetricDetail(item.key)}
                      aria-label={`Open ${item.sublabel} details`}
                    >
                      <div className="cockpit-ledger-top">
                        <div className="cockpit-ledger-left">
                          <span
                            className={`cockpit-ledger-icon icon-${item.tone}`}
                          >
                            <Icon aria-hidden="true" />
                          </span>
                          <div className="cockpit-ledger-name">
                            <span>{item.label}</span>
                            <small>{item.sublabel}</small>
                          </div>
                        </div>
                        <div className="cockpit-ledger-val">
                          <span>
                            {loading && contracts.length === 0
                              ? "…"
                              : money(val)}
                          </span>
                          <FaChevronRight
                            className="cockpit-ledger-chevron"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                      <div className="cockpit-ledger-bar">
                        <span
                          className="cockpit-ledger-fill"
                          style={{
                            width: `${share}%`,
                            backgroundColor: item.fill,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* 4. Outstanding & Overdue Ledger */}
            <section
              className="cockpit-rail-card cockpit-enter"
              style={{ animationDelay: "190ms" }}
            >
              <div className="cockpit-rail-head">
                <h3>នៅសល់ & អតិថិជនយឺត</h3>
                <span>{money(totalOutstandingMoneyInPeriod)}</span>
              </div>
              <div className="cockpit-ledger-list">
                {OUTSTANDING_LEDGER_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const val = Number(metrics.summary[item.key] || 0);
                  const share = item.numeric
                    ? metrics.contractCounts.total > 0
                      ? Math.min(
                          100,
                          (val / metrics.contractCounts.total) * 100,
                        )
                      : 0
                    : totalOutstandingMoneyInPeriod > 0
                      ? (val / totalOutstandingMoneyInPeriod) * 100
                      : 0;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      className="cockpit-ledger-row"
                      onClick={() => openMetricDetail(item.key)}
                      aria-label={`Open ${item.sublabel} details`}
                    >
                      <div className="cockpit-ledger-top">
                        <div className="cockpit-ledger-left">
                          <span
                            className={`cockpit-ledger-icon icon-${item.tone}`}
                          >
                            <Icon aria-hidden="true" />
                          </span>
                          <div className="cockpit-ledger-name">
                            <span>{item.label}</span>
                            <small>{item.sublabel}</small>
                          </div>
                        </div>
                        <div
                          className={`cockpit-ledger-val ${item.numeric && val > 0 ? "text-rose-600" : ""}`}
                        >
                          <span>
                            {loading && contracts.length === 0
                              ? "…"
                              : item.numeric
                                ? `${formatCount(val)} នាក់`
                                : money(val)}
                          </span>
                          <FaChevronRight
                            className="cockpit-ledger-chevron"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                      <div className="cockpit-ledger-bar">
                        <span
                          className="cockpit-ledger-fill"
                          style={{
                            width: `${share}%`,
                            backgroundColor: item.fill,
                          }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </aside>
        </div>
      </div>

      {showScrollTop && (
        <button
          type="button"
          onClick={() =>
            rootRef.current?.scrollTo({ top: 0, behavior: "smooth" })
          }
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

export default Dashboard;
