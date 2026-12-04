import React, { useMemo } from "react";
import {
  computeCryoThermalBudget,
  type CryoArchitecture,
  type StageStatus,
} from "../engine/cryoEngine";
import { SUPPORTED_DISTANCES, type CodeDistance } from "../engine/qecEngine";
import type { Dictionary } from "../i18n/translations";

interface Props {
  physicalQubits: number;
  onPhysicalQubitsChange: (n: number) => void;
  codeDistance: CodeDistance;
  onCodeDistanceChange: (d: CodeDistance) => void;
  readoutMux: 4 | 8 | 16;
  onReadoutMuxChange: (m: 4 | 8 | 16) => void;
  cryoArchitecture: CryoArchitecture;
  onCryoArchitectureChange: (a: CryoArchitecture) => void;
  dict: Dictionary["tab03"];
}

const QUBIT_PRESETS = [100, 500, 1000, 2500, 5000, 10000];

const Tab03CryostatLab: React.FC<Props> = ({
  physicalQubits,
  onPhysicalQubitsChange,
  codeDistance,
  onCodeDistanceChange,
  readoutMux,
  onReadoutMuxChange,
  cryoArchitecture,
  onCryoArchitectureChange,
  dict,
}) => {
  const budget = useMemo(
    () =>
      computeCryoThermalBudget({
        physicalQubits,
        codeDistance,
        readoutMux,
        cryoArchitecture,
      }),
    [physicalQubits, codeDistance, readoutMux, cryoArchitecture]
  );

  const statusMeta = (status: StageStatus) => {
    if (status === "NOMINAL") {
      return { label: dict.statusNominal, pill: "pill-emerald", bar: "#10B981" };
    }
    if (status === "WARNING") {
      return { label: dict.statusWarning, pill: "pill-amber", bar: "#F59E0B" };
    }
    return { label: dict.statusOverload, pill: "pill-magenta", bar: "#EC4899" };
  };

  // SVG Scaling Chart (100 -> 10,000 physical qubits vs 15mK MXC heat load in uW)
  const W = 1220;
  const H = 220;
  const padL = 68;
  const padR = 28;
  const padT = 18;
  const padB = 42;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxLoad = Math.max(
    35,
    ...budget.scalingCurve.map((pt) => pt.load15mkUw)
  );
  const yMax = Math.ceil(maxLoad / 10) * 10;

  const mapX = (n: number) => padL + ((n - 100) / (10000 - 100)) * plotW;
  const mapY = (uw: number) => padT + (1 - Math.min(uw, yMax) / yMax) * plotH;

  const ceilingY = mapY(budget.mxcCapacityUw);
  const currentLoad15 = budget.stages[2].heatLoadUw;
  const polyPts = budget.scalingCurve
    .map((pt) => `${mapX(pt.physicalQubits).toFixed(1)},${mapY(pt.load15mkUw).toFixed(1)}`)
    .join(" ");

  const xTicks = [100, 2000, 4000, 6000, 8000, 10000];
  const yTickCount = 4;
  const yTicks = Array.from({ length: yTickCount + 1 }, (_, i) => (yMax * i) / yTickCount);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {/* Top Control & Summary Panel */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{dict.title}</h2>
            <p className="panel-subtitle">{dict.subtitle}</p>
          </div>
          <span
            className={`pill ${budget.cryostatModulesRequired > 1 ? "pill-magenta" : "pill-emerald"}`}
          >
            {budget.cryostatModulesRequired}x CRYOSTAT MODULES
          </span>
        </div>

        {/* Control Deck */}
        <div className="controls-grid" style={{ marginTop: 0, marginBottom: 14 }}>
          <div className="control-box">
            <div className="control-label">
              <span>{dict.qubitsLabel}</span>
              <span className="control-val">{physicalQubits.toLocaleString()} Q</span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={100}
              max={10000}
              step={50}
              value={physicalQubits}
              onChange={(e) => onPhysicalQubitsChange(Number(e.target.value))}
              aria-label={dict.qubitsLabel}
            />
            <div className="segmented" style={{ marginTop: 6 }}>
              {QUBIT_PRESETS.map((n) => (
                <button
                  key={n}
                  type="button"
                  className={`seg-btn ${physicalQubits === n ? "active" : ""}`}
                  onClick={() => onPhysicalQubitsChange(n)}
                >
                  {n >= 1000 ? `${n / 1000}k` : n}
                </button>
              ))}
            </div>
          </div>

          <div className="control-box">
            <div className="control-label">
              <span>{dict.archLabel}</span>
              <span className="control-val">{readoutMux}:1 MUX</span>
            </div>
            <div className="segmented" style={{ marginBottom: 8 }}>
              {(
                [
                  ["standard_coax", dict.archCoax],
                  ["cryo_cmos_mux", dict.archCmos],
                  ["photonic_link", dict.archPhotonic],
                ] as Array<[CryoArchitecture, string]>
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`seg-btn ${cryoArchitecture === key ? "active-emerald" : ""}`}
                  onClick={() => onCryoArchitectureChange(key)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="segmented">
              {([4, 8, 16] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  className={`seg-btn ${readoutMux === m ? "active" : ""}`}
                  onClick={() => onReadoutMuxChange(m)}
                >
                  MUX {m}:1
                </button>
              ))}
            </div>
          </div>

          <div className="control-box">
            <div className="control-label">
              <span>{dict.distanceLabel}</span>
              <span className="control-val">
                {budget.qubitsPerLogical} phys / logical
              </span>
            </div>
            <div className="segmented">
              {SUPPORTED_DISTANCES.map((dVal) => (
                <button
                  key={dVal}
                  type="button"
                  className={`seg-btn ${codeDistance === dVal ? "active-indigo" : ""}`}
                  onClick={() => onCodeDistanceChange(dVal)}
                >
                  d={dVal}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* 5 KPI Cards */}
        <div className="metric-grid-5">
          <div className="metric-card">
            <div className="metric-label">{dict.mxcTemp}</div>
            <div
              className={`metric-value ${budget.equilibriumMxcTempMk > 15.0 ? "text-magenta" : "text-cyan"}`}
            >
              {budget.equilibriumMxcTempMk.toFixed(2)} mK
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.photonOcc}</div>
            <div className="metric-value text-indigo">
              {budget.thermalPhotonOccupation.toExponential(2)}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.logicalCap}</div>
            <div className="metric-value text-emerald">
              {budget.logicalQubitCapacity.toLocaleString()} L-Qubits
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.cryoModules}</div>
            <div
              className={`metric-value ${budget.cryostatModulesRequired > 1 ? "text-amber" : "text-emerald"}`}
            >
              {budget.cryostatModulesRequired}x XLD
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.maxSingleCryo}</div>
            <div className="metric-value text-cyan">
              {budget.maxSingleCryostatQubits.toLocaleString()} Q
            </div>
          </div>
        </div>

        {/* 3 Stage Cascade Cards (4K -> 800mK -> 15mK) */}
        <div className="stage-grid">
          {budget.stages.map((st) => {
            const meta = statusMeta(st.status);
            const barWidth = Math.min(100, st.utilizationPct);
            return (
              <div key={st.stage} className="stage-card">
                <div className="panel-header" style={{ marginBottom: 6 }}>
                  <span className="mono" style={{ fontWeight: 700, fontSize: "0.86rem" }}>
                    {st.label}
                  </span>
                  <span className={`pill ${meta.pill}`}>{meta.label}</span>
                </div>

                <div className="progress-track">
                  <div
                    className="progress-fill"
                    style={{ width: `${barWidth}%`, background: meta.bar }}
                  />
                </div>

                <div
                  className="mono"
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 6,
                    fontSize: "0.72rem",
                    marginTop: 8,
                  }}
                >
                  <div>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.62rem" }}>
                      {dict.heatLoad}
                    </div>
                    <div className="text-cyan" style={{ fontWeight: 700 }}>
                      {st.heatLoadUw.toLocaleString()} uW
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.62rem" }}>
                      {dict.capacity}
                    </div>
                    <div>{st.coolingCapacityUw.toLocaleString()} uW</div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.62rem" }}>
                      {dict.headroom}
                    </div>
                    <div className={st.headroomUw >= 0 ? "text-emerald" : "text-magenta"}>
                      {st.headroomUw.toLocaleString()} uW
                    </div>
                  </div>
                  <div>
                    <div style={{ color: "var(--text-muted)", fontSize: "0.62rem" }}>
                      {dict.utilization}
                    </div>
                    <div style={{ fontWeight: 700 }}>{st.utilizationPct.toFixed(1)}%</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* SVG Scaling Curve */}
        <div className="chart-box">
          <div className="panel-header" style={{ marginBottom: 8 }}>
            <span className="mono" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
              {dict.chartTitle}
            </span>
            <span className="pill pill-amber">{dict.chartCeiling}</span>
          </div>

          <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label={dict.chartTitle}>
            {/* Overload zone above 25 uW */}
            <rect
              x={padL}
              y={padT}
              width={plotW}
              height={Math.max(0, ceilingY - padT)}
              fill="rgba(236, 72, 153, 0.08)"
            />
            {/* Safe zone below 25 uW */}
            <rect
              x={padL}
              y={ceilingY}
              width={plotW}
              height={Math.max(0, padT + plotH - ceilingY)}
              fill="rgba(16, 185, 129, 0.06)"
            />

            {yTicks.map((val) => {
              const y = mapY(val);
              return (
                <g key={`cy-${val}`}>
                  <line x1={padL} x2={padL + plotW} y1={y} y2={y} stroke="#16233f" strokeWidth={1} />
                  <text
                    x={padL - 8}
                    y={y + 4}
                    textAnchor="end"
                    fill="#94A3B8"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {val.toFixed(0)}
                  </text>
                </g>
              );
            })}

            {xTicks.map((n) => {
              const x = mapX(n);
              return (
                <g key={`cx-${n}`}>
                  <line x1={x} x2={x} y1={padT} y2={padT + plotH} stroke="#16233f" strokeWidth={1} />
                  <text
                    x={x}
                    y={padT + plotH + 17}
                    textAnchor="middle"
                    fill="#94A3B8"
                    fontSize={10}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {n.toLocaleString()}
                  </text>
                </g>
              );
            })}

            {/* 25 uW MXC Thermal Wall */}
            <line
              x1={padL}
              x2={padL + plotW}
              y1={ceilingY}
              y2={ceilingY}
              stroke="#F59E0B"
              strokeWidth={1.6}
              strokeDasharray="6 4"
            />
            <text
              x={padL + plotW - 6}
              y={ceilingY - 6}
              textAnchor="end"
              fill="#FBBF24"
              fontSize={10}
              fontWeight="700"
              fontFamily="JetBrains Mono, monospace"
            >
              15mK LIMIT: 25.0 uW
            </text>

            {/* Scaling polyline */}
            <polyline
              points={polyPts}
              fill="none"
              stroke="#06B6D4"
              strokeWidth={2.6}
              strokeLinecap="round"
            />

            {/* Active operating point */}
            <circle
              cx={mapX(physicalQubits)}
              cy={mapY(currentLoad15)}
              r={5.5}
              fill={currentLoad15 > budget.mxcCapacityUw ? "#EC4899" : "#10B981"}
              stroke="#040711"
              strokeWidth={2}
            />

            <text
              x={padL + plotW / 2}
              y={H - 8}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize={11}
              fontWeight="600"
              fontFamily="Space Grotesk, sans-serif"
            >
              {dict.chartXAxis}
            </text>
            <text
              x={16}
              y={padT + plotH / 2}
              textAnchor="middle"
              fill="#CBD5E1"
              fontSize={11}
              fontWeight="600"
              fontFamily="Space Grotesk, sans-serif"
              transform={`rotate(-90 16 ${padT + plotH / 2})`}
            >
              {dict.chartYAxis}
            </text>
          </svg>
        </div>
      </section>
    </div>
  );
};

export default Tab03CryostatLab;
