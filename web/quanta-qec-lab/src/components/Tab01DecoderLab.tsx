import React, { Suspense, lazy } from "react";
import { SUPPORTED_DISTANCES, type CodeDistance, type DecodeLatticeResult } from "../engine/qecEngine";
import type { Dictionary } from "../i18n/translations";
import type { CameraMode } from "./SurfaceCode3DCanvas";

const SurfaceCode3DCanvas = lazy(() => import("./SurfaceCode3DCanvas"));

interface Props {
  distance: CodeDistance;
  onDistanceChange: (d: CodeDistance) => void;
  physicalErrorRate: number;
  onPhysicalErrorRateChange: (p: number) => void;
  seed: number;
  onStepSeed: () => void;
  result: DecodeLatticeResult;
  decoderActive: boolean;
  cameraMode: CameraMode;
  onCameraModeChange: (m: CameraMode) => void;
  clickErrorType: "X" | "Z";
  onClickErrorTypeChange: (t: "X" | "Z") => void;
  onToggleQubit: (qid: number) => void;
  onInjectNoise: () => void;
  onRunDecoder: () => void;
  onClearLattice: () => void;
  motionPaused: boolean;
  onToggleMotionPaused: () => void;
  cameraResetToken: number;
  dict: Dictionary["tab01"];
  loadingLabel: string;
}

const Tab01DecoderLab: React.FC<Props> = ({
  distance,
  onDistanceChange,
  physicalErrorRate,
  onPhysicalErrorRateChange,
  seed,
  onStepSeed,
  result,
  decoderActive,
  cameraMode,
  onCameraModeChange,
  clickErrorType,
  onClickErrorTypeChange,
  onToggleQubit,
  onInjectNoise,
  onRunDecoder,
  onClearLattice,
  motionPaused,
  onToggleMotionPaused,
  cameraResetToken,
  dict,
  loadingLabel,
}) => {
  const hasErrors = result.counts.injectedXCount + result.counts.injectedZCount > 0;
  const hasDefects = result.counts.syndromeDefectCount > 0;
  const pPctLabel = `${(physicalErrorRate * 100).toFixed(physicalErrorRate < 0.001 ? 2 : 1)}%`;

  let verdictClass = "verdict-clean";
  let verdictText = dict.verdictClean;
  if (hasDefects && !decoderActive) {
    verdictClass = "verdict-awaiting";
    verdictText = dict.verdictAwaiting;
  } else if (hasErrors && decoderActive) {
    verdictClass = result.logicalSuccess ? "verdict-success" : "verdict-failure";
    verdictText = result.logicalSuccess ? dict.verdictSuccess : dict.verdictFailure;
  }

  return (
    <div className="decoder-grid">
      {/* Left: 3D Surface Code Canvas + Command Deck */}
      <section className="panel">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">{dict.viewportTitle}</h2>
            <p className="panel-subtitle">{dict.viewportHint}</p>
          </div>
          <span className="pill pill-indigo">
            [[{result.counts.dataQubits}, 1, {distance}]]
          </span>
        </div>

        <Suspense fallback={<div className="skeleton-panel">{loadingLabel}</div>}>
          <SurfaceCode3DCanvas
            result={result}
            decoderActive={decoderActive}
            cameraMode={cameraMode}
            onCameraModeChange={onCameraModeChange}
            clickErrorType={clickErrorType}
            onClickErrorTypeChange={onClickErrorTypeChange}
            onToggleQubit={onToggleQubit}
            motionPaused={motionPaused}
            onToggleMotionPaused={onToggleMotionPaused}
            cameraResetToken={cameraResetToken}
            dict={dict}
          />
        </Suspense>

        {/* Primary Action Command Bar */}
        <div className="action-bar">
          <button type="button" className="btn btn-magenta" onClick={onInjectNoise}>
            {dict.injectBtnPrefix} {pPctLabel} {dict.injectBtnSuffix}
          </button>
          <button type="button" className="btn btn-emerald" onClick={onRunDecoder}>
            {dict.decodeBtn}
          </button>
          <button type="button" className="btn btn-ghost" onClick={onClearLattice}>
            {dict.clearBtn}
          </button>
        </div>

        {/* Lattice Parameters */}
        <div className="controls-grid">
          <div className="control-box">
            <div className="control-label">
              <span>{dict.distanceLabel}</span>
              <span className="control-val">d = {distance}</span>
            </div>
            <div className="segmented">
              {SUPPORTED_DISTANCES.map((dVal) => (
                <button
                  key={dVal}
                  type="button"
                  className={`seg-btn ${distance === dVal ? "active" : ""}`}
                  onClick={() => onDistanceChange(dVal)}
                >
                  {dVal}
                </button>
              ))}
            </div>
          </div>

          <div className="control-box">
            <div className="control-label">
              <span>{dict.noiseRateLabel}</span>
              <span className="control-val">{(physicalErrorRate * 100).toFixed(2)}%</span>
            </div>
            <input
              type="range"
              className="range-slider"
              min={0.0005}
              max={0.02}
              step={0.0005}
              value={physicalErrorRate}
              onChange={(e) => onPhysicalErrorRateChange(Number(e.target.value))}
              aria-label={dict.noiseRateLabel}
            />
          </div>

          <div className="control-box">
            <div className="control-label">
              <span>{dict.seedLabel}</span>
              <span className="control-val">#{seed}</span>
            </div>
            <div className="segmented">
              <button type="button" className="seg-btn active-indigo" onClick={onStepSeed}>
                {dict.nextSeed} (+1)
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Syndrome Telemetry & MWPM Matching Ledger */}
      <aside className="panel">
        <div className={`verdict-banner ${verdictClass}`}>
          <span>{verdictText}</span>
          <span className="mono">
            {result.injectionMode.toUpperCase()}
          </span>
        </div>

        <div className="metric-grid-2">
          <div className="metric-card">
            <div className="metric-label">{dict.dataQubits}</div>
            <div className="metric-value text-cyan">{result.counts.dataQubits}</div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.ancillas}</div>
            <div className="metric-value text-indigo">
              {result.counts.totalStabilizers} ({result.counts.xStabilizers}X / {result.counts.zStabilizers}Z)
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.syndromeDefects}</div>
            <div className={`metric-value ${hasDefects && !decoderActive ? "text-magenta" : "text-emerald"}`}>
              {result.counts.syndromeDefectCount}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.matchingChains}</div>
            <div className="metric-value text-emerald">
              {decoderActive ? result.counts.matchingChainCount : 0}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.residualDefects}</div>
            <div className={`metric-value ${decoderActive ? "text-emerald" : "text-amber"}`}>
              {decoderActive ? result.counts.residualDefectCount : result.counts.syndromeDefectCount}
            </div>
          </div>
          <div className="metric-card">
            <div className="metric-label">{dict.logicalErrors}</div>
            <div className={`metric-value ${decoderActive && !result.logicalSuccess ? "text-magenta" : "text-emerald"}`}>
              {decoderActive
                ? `${result.logicalXError ? "X-ERR" : "X-OK"} / ${result.logicalZError ? "Z-ERR" : "Z-OK"}`
                : "PENDING"}
            </div>
          </div>
        </div>

        <div className="panel-header" style={{ marginTop: 8 }}>
          <h3 className="panel-title">{dict.ledgerTitle}</h3>
          <span className="pill pill-emerald">
            LAMBDA = {result.lambdaFactor.toFixed(2)}x
          </span>
        </div>

        {!decoderActive || result.matchingChains.length === 0 ? (
          <div className="control-box" style={{ color: "var(--text-secondary)", fontSize: "0.78rem" }}>
            {dict.ledgerEmpty}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{dict.colType}</th>
                  <th>{dict.colPair}</th>
                  <th>{dict.colWeight}</th>
                  <th>{dict.colQubits}</th>
                </tr>
              </thead>
              <tbody>
                {result.matchingChains.map((c, idx) => (
                  <tr key={`${c.sourceId}-${c.targetId}-${idx}`}>
                    <td>
                      <span
                        className={`pill ${c.correctionType === "X" ? "pill-magenta" : "pill-indigo"}`}
                      >
                        {c.correctionType}
                      </span>
                    </td>
                    <td>
                      {c.sourceId} -&gt; {c.targetId}
                    </td>
                    <td className="text-cyan">{c.weight}</td>
                    <td className="text-emerald">
                      {c.dataQubitIds.map((q) => `Q${q}`).join(", ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </aside>
    </div>
  );
};

export default Tab01DecoderLab;
