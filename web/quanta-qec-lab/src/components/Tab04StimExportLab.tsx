import React, { useMemo, useState } from "react";
import { SUPPORTED_DISTANCES, type CodeDistance, type DecodeLatticeResult } from "../engine/qecEngine";
import type { CryoThermalBudgetResult } from "../engine/cryoEngine";
import { exportStimCircuit, type MemoryBasis } from "../engine/stimExporter";
import type { Dictionary } from "../i18n/translations";

interface Props {
  distance: CodeDistance;
  onDistanceChange: (d: CodeDistance) => void;
  physicalErrorRate: number;
  onPhysicalErrorRateChange: (p: number) => void;
  decodeResult: DecodeLatticeResult;
  cryoBudget: CryoThermalBudgetResult;
  dict: Dictionary["tab04"];
}

function classifyStimLine(line: string): string {
  if (line.startsWith("#")) return "stim-comment";
  if (line.startsWith("OBSERVABLE_INCLUDE")) return "stim-obs";
  if (line.startsWith("DETECTOR")) return "stim-detector";
  if (
    line.startsWith("DEPOLARIZE") ||
    line.startsWith("X_ERROR") ||
    line.startsWith("Z_ERROR")
  ) {
    return "stim-noise";
  }
  return "stim-keyword";
}

function triggerFileDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const Tab04StimExportLab: React.FC<Props> = ({
  distance,
  onDistanceChange,
  physicalErrorRate,
  onPhysicalErrorRateChange,
  decodeResult,
  cryoBudget,
  dict,
}) => {
  const [rounds, setRounds] = useState<number>(3);
  const [basis, setBasis] = useState<MemoryBasis>("Z");
  const [copied, setCopied] = useState(false);

  const stimData = useMemo(
    () =>
      exportStimCircuit({
        distance,
        rounds,
        physicalErrorRate,
        basis,
      }),
    [distance, rounds, physicalErrorRate, basis]
  );

  const stimLines = useMemo(
    () => stimData.stimCircuit.trimEnd().split("\n"),
    [stimData.stimCircuit]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(stimData.stimCircuit);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownloadStim = () => {
    triggerFileDownload(
      `quanta_surface_d${distance}_r${rounds}_${basis.toLowerCase()}.stim`,
      stimData.stimCircuit,
      "text/plain;charset=utf-8"
    );
  };

  const handleDownloadJsonReport = () => {
    const report = {
      schema: "quanta-qec-surface-report/v3.0",
      generatedAt: new Date().toISOString(),
      surfaceCode: {
        distance: decodeResult.distance,
        physicalErrorRate: decodeResult.physicalErrorRate,
        thresholdP: decodeResult.thresholdP,
        lambdaFactor: decodeResult.lambdaFactor,
        analyticLogicalErrorRate: decodeResult.analyticLogicalErrorRate,
        counts: decodeResult.counts,
        logicalSuccess: decodeResult.logicalSuccess,
        logicalXError: decodeResult.logicalXError,
        logicalZError: decodeResult.logicalZError,
        matchingChains: decodeResult.matchingChains,
      },
      cryostatBudget: {
        physicalQubits: cryoBudget.physicalQubits,
        cryoArchitecture: cryoBudget.cryoArchitecture,
        readoutMux: cryoBudget.readoutMux,
        equilibriumMxcTempMk: cryoBudget.equilibriumMxcTempMk,
        cryostatModulesRequired: cryoBudget.cryostatModulesRequired,
        stages: cryoBudget.stages,
      },
      stimCircuitMetrics: stimData.metrics,
    };
    triggerFileDownload(
      `quanta_qec_audit_d${distance}.json`,
      JSON.stringify(report, null, 2),
      "application/json;charset=utf-8"
    );
  };

  return (
    <section className="panel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">{dict.title}</h2>
          <p className="panel-subtitle">{dict.subtitle}</p>
        </div>
        <span className="pill pill-cyan">STIM v1.13+ COMPATIBLE</span>
      </div>

      {/* Controls */}
      <div className="controls-grid" style={{ marginTop: 0, marginBottom: 14 }}>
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
            <span>{dict.roundsLabel}</span>
            <span className="control-val">{rounds} rounds</span>
          </div>
          <input
            type="range"
            className="range-slider"
            min={1}
            max={12}
            step={1}
            value={rounds}
            onChange={(e) => setRounds(Number(e.target.value))}
            aria-label={dict.roundsLabel}
          />
        </div>

        <div className="control-box">
          <div className="control-label">
            <span>{dict.basisLabel} / {dict.noiseLabel}</span>
            <span className="control-val">
              {basis} | {(physicalErrorRate * 100).toFixed(2)}%
            </span>
          </div>
          <div className="segmented" style={{ marginBottom: 6 }}>
            {(["Z", "X"] as const).map((b) => (
              <button
                key={b}
                type="button"
                className={`seg-btn ${basis === b ? "active-indigo" : ""}`}
                onClick={() => setBasis(b)}
              >
                MEMORY-{b}
              </button>
            ))}
          </div>
          <input
            type="range"
            className="range-slider"
            min={0.0005}
            max={0.02}
            step={0.0005}
            value={physicalErrorRate}
            onChange={(e) => onPhysicalErrorRateChange(Number(e.target.value))}
            aria-label={dict.noiseLabel}
          />
        </div>
      </div>

      {/* Circuit KPIs */}
      <div className="metric-grid-4">
        <div className="metric-card">
          <div className="metric-label">{dict.totalQubits}</div>
          <div className="metric-value text-cyan">{stimData.metrics.totalQubits}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">{dict.detectors}</div>
          <div className="metric-value text-emerald">{stimData.metrics.detectorCount}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">{dict.cxGates}</div>
          <div className="metric-value text-indigo">{stimData.metrics.cxGateCount}</div>
        </div>
        <div className="metric-card">
          <div className="metric-label">{dict.circuitLines}</div>
          <div className="metric-value text-amber">{stimData.metrics.lineCount}</div>
        </div>
      </div>

      {/* Export Buttons */}
      <div className="action-bar" style={{ marginTop: 0, marginBottom: 14 }}>
        <button type="button" className="btn btn-cyan" onClick={handleCopy}>
          {copied ? dict.copied : dict.copyStim}
        </button>
        <button type="button" className="btn btn-emerald" onClick={handleDownloadStim}>
          {dict.downloadStim}
        </button>
        <button type="button" className="btn btn-ghost" onClick={handleDownloadJsonReport}>
          {dict.downloadReport}
        </button>
      </div>

      {/* Safe React Stim Code Viewer */}
      <div className="panel-header" style={{ marginBottom: 8 }}>
        <span className="mono" style={{ fontSize: "0.72rem", color: "var(--text-secondary)" }}>
          {dict.previewHeader}
        </span>
        <span className="pill pill-emerald">
          LAMBDA = {stimData.lambdaFactor.toFixed(2)}x
        </span>
      </div>

      <div className="stim-viewer" role="region" aria-label={dict.previewHeader}>
        {stimLines.map((line, idx) => (
          <div key={idx} className="stim-line">
            <span className="stim-ln">{idx + 1}</span>
            <span className={classifyStimLine(line)}>{line}</span>
          </div>
        ))}
      </div>
    </section>
  );
};

export default Tab04StimExportLab;
