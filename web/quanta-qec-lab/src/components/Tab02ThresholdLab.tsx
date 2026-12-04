import React, { useMemo } from "react";
import { computeThresholdCurve, THRESHOLD_P } from "../engine/qecEngine";
import type { Dictionary } from "../i18n/translations";

interface Props {
  focusP: number;
  onFocusPChange: (p: number) => void;
  dict: Dictionary["tab02"];
}

const DISTANCE_COLORS: Record<number, string> = {
  3: "#94A3B8",
  5: "#06B6D4",
  7: "#6366F1",
  9: "#10B981",
  11: "#EC4899",
};

const PRESETS = [
  { label: "0.10%", p: 0.001 },
  { label: "0.40%", p: 0.004 },
  { label: "0.47% WILLOW", p: 0.00467 },
  { label: "1.00% p_th", p: 0.01 },
  { label: "1.50%", p: 0.015 },
];

function formatSci(val: number): string {
  if (val <= 0) return "0";
  if (val >= 0.01) return val.toFixed(4);
  return val.toExponential(2);
}

const Tab02ThresholdLab: React.FC<Props> = ({ focusP, onFocusPChange, dict }) => {
  const data = useMemo(
    () =>
      computeThresholdCurve({
        distances: [3, 5, 7, 9, 11],
        pMin: 0.0005,
        pMax: 0.02,
        points: 36,
        focusP,
      }),
    [focusP]
  );

  // SVG Log-Log Chart coordinates
  const W = 720;
  const H = 370;
  const padL = 70;
  const padR = 26;
  const padT = 24;
  const padB = 52;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const logXMin = Math.log10(0.0005);
  const logXMax = Math.log10(0.02);
  const logYMin = -9; // 10^-9
  const logYMax = 0; // 10^0

  const mapX = (p: number): number => {
    const clamped = Math.max(0.0005, Math.min(0.02, p));
    return padL + ((Math.log10(clamped) - logXMin) / (logXMax - logXMin)) * plotW;
  };

  const mapY = (pL: number): number => {
    const clamped = Math.max(1e-9, Math.min(1, pL));
    return padT + ((logYMax - Math.log10(clamped)) / (logYMax - logYMin)) * plotH;
  };

  const xTicks = [0.0005, 0.001, 0.002, 0.004, 0.01, 0.02];
  const yExps = [0, -1, -2, -3, -4, -5, -6, -7, -8, -9];

  const thX = mapX(THRESHOLD_P);
  const thY = mapY(0.1);
  const probeX = mapX(focusP);

  const regimeText =
    data.regime === "BELOW_THRESHOLD"
      ? dict.regimeBelow
      : data.regime === "AT_THRESHOLD"
        ? dict.regimeAt
        : dict.regimeAbove;

  const regimePillClass =
    data.regime === "BELOW_THRESHOLD"
      ? "pill-emerald"
      : data.regime === "AT_THRESHOLD"
        ? "pill-amber"
        : "pill-magenta";

  return (
    <div className="split-grid">
      {/* Left: Crisp SVG Log-Log Threshold Curve */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{dict.title}</h2>
            <p className="panel-subtitle">{dict.subtitle}</p>
          </div>
          <span className={`pill ${regimePillClass}`}>{regimeText}</span>
        </div>

        {/* Probe Controls */}
        <div className="control-box" style={{ marginBottom: 14 }}>
          <div className="control-label">
            <span>{dict.probeLabel}</span>
            <span className="control-val">p = {(focusP * 100).toFixed(2)}%</span>
          </div>
          <input
            type="range"
            className="range-slider"
            min={0.0005}
            max={0.02}
            step={0.0001}
            value={focusP}
            onChange={(e) => onFocusPChange(Number(e.target.value))}
            aria-label={dict.probeLabel}
          />
          <div className="segmented" style={{ marginTop: 8 }}>
            {PRESETS.map((pr) => (
              <button
                key={pr.label}
                type="button"
                className={`seg-btn ${Math.abs(focusP - pr.p) < 0.00015 ? "active" : ""}`}
                onClick={() => onFocusPChange(pr.p)}
              >
                {pr.label}
              </button>
            ))}
          </div>
        </div>

        {/* SVG Log-Log Threshold Plot */}
        <div className="chart-box">
          <div className="panel-header" style={{ marginBottom: 8 }}>
            <span className="mono" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
              {dict.chartTitle}
            </span>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {data.series.map((s) => (
                <span key={s.distance} className="legend-item">
                  <span className="dot" style={{ background: DISTANCE_COLORS[s.distance] }} />
                  d={s.distance}
                </span>
              ))}
            </div>
          </div>

          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="chart-svg"
            role="img"
            aria-label={dict.chartTitle}
          >
            {/* Sub-threshold vs above-threshold shading */}
            <rect
              x={padL}
              y={padT}
              width={thX - padL}
              height={plotH}
              fill="rgba(16, 185, 129, 0.05)"
            />
            <rect
              x={thX}
              y={padT}
              width={padL + plotW - thX}
              height={plotH}
              fill="rgba(236, 72, 153, 0.06)"
            />

            {/* Gridlines */}
            {yExps.map((exp) => {
              const y = mapY(Math.pow(10, exp));
              return (
                <g key={`y-${exp}`}>
                  <line
                    x1={padL}
                    x2={padL + plotW}
                    y1={y}
                    y2={y}
                    stroke="#16233f"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    10^{exp}
                  </text>
                </g>
              );
            })}

            {xTicks.map((tick) => {
              const x = mapX(tick);
              return (
                <g key={`x-${tick}`}>
                  <line
                    x1={x}
                    x2={x}
                    y1={padT}
                    y2={padT + plotH}
                    stroke="#16233f"
                    strokeWidth={1}
                  />
                  <text
                    x={x}
                    y={padT + plotH + 18}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {(tick * 100).toFixed(tick < 0.001 ? 2 : 1)}%
                  </text>
                </g>
              );
            })}

            {/* Threshold vertical line at p_th = 1.0% */}
            <line
              x1={thX}
              x2={thX}
              y1={padT}
              y2={padT + plotH}
              stroke="#F59E0B"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <text
              x={thX - 6}
              y={padT + 14}
              textAnchor="end"
              fill="#FBBF24"
              fontSize={10.5}
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              {dict.thresholdLabel}
            </text>

            {/* Live focus probe line */}
            <line
              x1={probeX}
              x2={probeX}
              y1={padT}
              y2={padT + plotH}
              stroke="#06B6D4"
              strokeWidth={1.4}
              strokeDasharray="3 3"
            />

            {/* Curves for d = 3, 5, 7, 9, 11 */}
            {data.series.map((s) => {
              const pts = s.points
                .filter((pt) => pt.pL >= 1e-9)
                .map((pt) => `${mapX(pt.p).toFixed(1)},${mapY(pt.pL).toFixed(1)}`)
                .join(" ");
              const color = DISTANCE_COLORS[s.distance];
              const focusVisible = s.focusLogicalErrorRate >= 1e-9;
              return (
                <g key={`series-${s.distance}`}>
                  <polyline
                    points={pts}
                    fill="none"
                    stroke={color}
                    strokeWidth={2.4}
                    strokeLinecap="round"
                  />
                  {focusVisible && (
                    <circle
                      cx={probeX}
                      cy={mapY(s.focusLogicalErrorRate)}
                      r={4.2}
                      fill={color}
                      stroke="#040711"
                      strokeWidth={1.5}
                    />
                  )}
                </g>
              );
            })}

            {/* Exact crossing node marker at (p_th=1%, p_L=0.1) */}
            <circle cx={thX} cy={thY} r={5.5} fill="#F59E0B" stroke="#040711" strokeWidth={1.8} />

            {/* Axis Titles */}
            <text
              x={padL + plotW / 2}
              y={H - 10}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize={11}
              fontFamily="Space Grotesk, sans-serif"
              fontWeight="600"
            >
              {dict.xAxisLabel}
            </text>
            <text
              x={16}
              y={padT + plotH / 2}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize={11}
              fontFamily="Space Grotesk, sans-serif"
              fontWeight="600"
              transform={`rotate(-90 16 ${padT + plotH / 2})`}
            >
              {dict.yAxisLabel}
            </text>
          </svg>
        </div>
      </section>

      {/* Right: Lambda Gauge + Distance Overhead + Target Fault-Tolerance Calculator */}
      <aside className="panel">
        <div className="metric-card" style={{ marginBottom: 14 }}>
          <div className="metric-label">{dict.lambdaCardTitle}</div>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10 }}>
            <span
              className={`mono ${data.lambdaFactor > 1 ? "text-emerald" : "text-magenta"}`}
              style={{ fontSize: "2rem", fontWeight: 700 }}
            >
              {data.lambdaFactor.toFixed(2)}x
            </span>
            <span className="pill pill-cyan">{dict.willowRef}</span>
          </div>
          <p className="panel-subtitle" style={{ marginTop: 6 }}>
            {dict.lambdaSubtext}
          </p>
        </div>

        <h3 className="panel-title" style={{ marginBottom: 8 }}>
          {dict.tableTitle}
        </h3>
        <div className="table-wrap" style={{ marginBottom: 16 }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>{dict.colDist}</th>
                <th>{dict.colPhys}</th>
                <th>{dict.colPL}</th>
                <th>{dict.colLifetime}</th>
              </tr>
            </thead>
            <tbody>
              {data.series.map((s) => (
                <tr key={s.distance}>
                  <td style={{ color: DISTANCE_COLORS[s.distance], fontWeight: 700 }}>
                    d = {s.distance}
                  </td>
                  <td>{s.physicalQubitsPerLogical}</td>
                  <td className="text-cyan">{formatSci(s.focusLogicalErrorRate)}</td>
                  <td className="text-emerald">
                    {s.logicalCyclesLifetime >= 1e6
                      ? s.logicalCyclesLifetime.toExponential(2)
                      : s.logicalCyclesLifetime.toLocaleString()}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="panel-title" style={{ marginBottom: 8 }}>
          {dict.targetsTitle}
        </h3>
        <div style={{ display: "grid", gap: 8 }}>
          {data.targetRecommendations.map((rec) => (
            <div
              key={rec.targetPL}
              className="control-box"
              style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}
            >
              <div>
                <div className="mono text-cyan" style={{ fontWeight: 700, fontSize: "0.84rem" }}>
                  Target p_L &lt;= {rec.targetPL.toExponential(0)}
                </div>
                <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>
                  {rec.achievable && rec.physicalQubitsPerLogical !== null
                    ? `${rec.physicalQubitsPerLogical.toLocaleString()} ${dict.targetQubits}`
                    : dict.targetUnachievable}
                </div>
              </div>
              <span className={`pill ${rec.achievable ? "pill-emerald" : "pill-magenta"}`}>
                {rec.achievable ? `d = ${rec.requiredDistance}` : "BLOCKED"}
              </span>
            </div>
          ))}
        </div>
      </aside>
    </div>
  );
};

export default Tab02ThresholdLab;
