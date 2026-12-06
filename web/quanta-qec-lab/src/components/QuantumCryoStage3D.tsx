import React, { useEffect, useRef, useState } from 'react';
import {
  CryoChandelierSceneController,
  type CryoCameraMode,
  type CryoCutawayMode,
  type CryoLightingMode,
} from '../engine/cryoChandelierScene';
import type { DecodeLatticeResult } from '../engine/qecEngine';
import type { QuantumActivityPhaseId } from '../engine/quantumActivityDirector';
import type { Dictionary } from '../i18n/translations';

export type PauliFaultMode = 'X' | 'Z' | 'Y';

interface Props {
  result: DecodeLatticeResult;
  decoderActive: boolean;
  cameraMode: CryoCameraMode;
  onCameraModeChange: (mode: CryoCameraMode) => void;
  lightingMode: CryoLightingMode;
  onLightingModeChange: (mode: CryoLightingMode) => void;
  cutawayMode: CryoCutawayMode;
  onCutawayModeChange: (mode: CryoCutawayMode) => void;
  clickFaultMode: PauliFaultMode;
  onToggleQubit: (qubitId: number) => void;
  thermalUtilization: number;
  motionPaused: boolean;
  onToggleMotionPaused: () => void;
  cameraResetToken: number;
  activityPhase: QuantumActivityPhaseId;
  activityAutoCycle: boolean;
  onSelectActivityPhase: (phase: QuantumActivityPhaseId) => void;
  onToggleActivityAutoCycle: () => void;
  dict: Dictionary['stage'];
}

function formatQubitStatus(
  result: DecodeLatticeResult,
  decoderActive: boolean,
  qubitId: number,
  clickFaultMode: PauliFaultMode,
): string {
  const q = result.dataQubits[qubitId];
  if (!q) return `Click transmon to inject Pauli-${clickFaultMode}`;
  const hasRec = decoderActive && (q.hasXRecovery || q.hasZRecovery);
  let stateTag = 'GROUND';
  if (hasRec) {
    stateTag = 'MWPM RECOVERED';
  } else if (q.hasXError && q.hasZError) {
    stateTag = 'PAULI-Y FAULT';
  } else if (q.hasXError) {
    stateTag = 'PAULI-X FAULT';
  } else if (q.hasZError) {
    stateTag = 'PAULI-Z FAULT';
  }
  return `Q${q.id} (r${q.row},c${q.col}) | ${stateTag} | Click: ${clickFaultMode}`;
}

const QuantumCryoStage3D: React.FC<Props> = ({
  result,
  decoderActive,
  cameraMode,
  onCameraModeChange,
  lightingMode,
  onLightingModeChange,
  cutawayMode,
  onCutawayModeChange,
  clickFaultMode,
  onToggleQubit,
  thermalUtilization,
  motionPaused,
  onToggleMotionPaused,
  cameraResetToken,
  activityPhase,
  activityAutoCycle,
  onSelectActivityPhase,
  onToggleActivityAutoCycle,
  dict,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fpsPillRef = useRef<HTMLSpanElement | null>(null);
  const hoverPillRef = useRef<HTMLSpanElement | null>(null);
  const ctrlRef = useRef<CryoChandelierSceneController | null>(null);
  const hoveredIdRef = useRef<number | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const toggleCbRef = useRef(onToggleQubit);
  toggleCbRef.current = onToggleQubit;
  const latestResultRef = useRef(result);
  latestResultRef.current = result;
  const latestDecoderRef = useRef(decoderActive);
  latestDecoderRef.current = decoderActive;
  const latestFaultModeRef = useRef(clickFaultMode);
  latestFaultModeRef.current = clickFaultMode;
  const latestDictRef = useRef(dict);
  latestDictRef.current = dict;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let ctrl: CryoChandelierSceneController;
    try {
      ctrl = new CryoChandelierSceneController(container, {
        onQubitHover: (info) => {
          hoveredIdRef.current = info ? info.id : null;
          if (!hoverPillRef.current) return;
          if (info) {
            hoverPillRef.current.textContent = formatQubitStatus(
              latestResultRef.current,
              latestDecoderRef.current,
              info.id,
              latestFaultModeRef.current,
            );
          } else {
            const res = latestResultRef.current;
            const d = latestDictRef.current;
            hoverPillRef.current.textContent = `[[${res.counts.dataQubits},1,${res.distance}]] | ${res.counts.syndromeDefectCount} ${d.defectsUnit} | ${d.clickPrompt}: Pauli-${latestFaultModeRef.current}`;
          }
        },
        onQubitClick: (qid) => {
          toggleCbRef.current(qid);
        },
        onTelemetry: (metrics, cpuMs) => {
          if (!fpsPillRef.current) return;
          const clampedFps = Math.min(60, Math.max(1, Math.round(metrics.fpsRolling)));
          const tierTag = metrics.renderTier === 'balanced-swiftshader' ? 'SW' : 'GPU';
          fpsPillRef.current.textContent = `${clampedFps} FPS · ${cpuMs.toFixed(1)}ms | ${tierTag}`;
        },
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    ctrlRef.current = ctrl;
    return () => {
      ctrl.dispose();
      ctrlRef.current = null;
    };
  }, []);

  // Sync physics, lighting, cutaway, and dynamic callout subtitle on discrete state mutations (Rule 7 & 9)
  useEffect(() => {
    const ctrl = ctrlRef.current;
    if (!ctrl) return;
    ctrl.syncState({
      decodeResult: result,
      decoderActive,
      cameraMode,
      lightingMode,
      cutawayMode,
      thermalUtilization,
      motionPaused,
      activityPhase,
      activityAutoCycle,
    });

    if (hoverPillRef.current) {
      if (hoveredIdRef.current !== null && hoveredIdRef.current < result.dataQubits.length) {
        hoverPillRef.current.textContent = formatQubitStatus(
          result,
          decoderActive,
          hoveredIdRef.current,
          clickFaultMode,
        );
      } else {
        hoverPillRef.current.textContent = `[[${result.counts.dataQubits},1,${result.distance}]] | ${result.counts.syndromeDefectCount} ${dict.defectsUnit} | ${dict.clickPrompt}: Pauli-${clickFaultMode}`;
      }
    }
  }, [
    result,
    decoderActive,
    lightingMode,
    cutawayMode,
    thermalUtilization,
    motionPaused,
    clickFaultMode,
    cameraMode,
    activityPhase,
    activityAutoCycle,
    dict,
  ]);

  // Camera preset transition on discrete selection or reset
  useEffect(() => {
    ctrlRef.current?.setCameraPreset(cameraMode, result.distance);
  }, [cameraMode, result.distance, cameraResetToken]);

  const camLabels: Record<CryoCameraMode, string> = {
    hero: dict.camHero,
    macro: dict.camMacro,
    chandelier: dict.camChandelier,
    mxc: dict.camMxc,
  };

  const lightLabel = lightingMode === 'cryo-gold' ? dict.lightGold : dict.lightViolet;
  const cutLabel =
    cutawayMode === 'open'
      ? dict.cutOpen
      : cutawayMode === 'slice'
        ? dict.cutSlice
        : dict.cutShield;

  return (
    <div className="stage-viewport" data-testid="quantum-cryo-stage">
      {!webglFailed ? (
        <div
          ref={mountRef}
          className="stage-canvas-mount"
          role="img"
          aria-label="5-Stage Gold Dilution Refrigerator Chandelier and 15mK Sapphire Surface-Code Transmon Processor"
        />
      ) : (
        <div className="stage-fallback">
          <p className="mono">{dict.webglFallback}</p>
        </div>
      )}

      {/* Top HUD Bar (ZERO per Rule 11!) */}
      <div className="stage-hud-top">
        <div className="stage-hud-group" role="group" aria-label="Camera Presets">
          {(['hero', 'macro', 'chandelier', 'mxc'] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`hud-btn ${cameraMode === m ? 'active' : ''}`}
              onClick={() => onCameraModeChange(m)}
            >
              {camLabels[m]}
            </button>
          ))}
        </div>

        <div className="stage-hud-group" role="group" aria-label="Lighting, Cutaway & Zoom">
          <button
            type="button"
            className={`hud-btn ${lightingMode === 'quantum-violet' ? 'active-violet' : 'active-gold'}`}
            onClick={() =>
              onLightingModeChange(lightingMode === 'cryo-gold' ? 'quantum-violet' : 'cryo-gold')
            }
            aria-label="Toggle Lighting Preset"
          >
            {lightingMode === 'cryo-gold' ? dict.lightSwitchToViolet : dict.lightSwitchToGold}
          </button>

          <button
            type="button"
            className={`hud-btn ${cutawayMode !== 'shielded' ? 'active' : ''}`}
            onClick={() => {
              const next: CryoCutawayMode =
                cutawayMode === 'open' ? 'slice' : cutawayMode === 'slice' ? 'shielded' : 'open';
              onCutawayModeChange(next);
            }}
            aria-label="Cycle Cryostat Cutaway Mode"
          >
            {dict.cutawayPrefix}: {cutLabel}
          </button>

          <button
            type="button"
            className="hud-btn"
            onClick={() => ctrlRef.current?.adjustZoom(0.86)}
            aria-label="Zoom In"
            title="Zoom In (Ctrl+Scroll)"
          >
            +
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => ctrlRef.current?.adjustZoom(1.16)}
            aria-label="Zoom Out"
            title="Zoom Out (Ctrl+Scroll)"
          >
            -
          </button>
          <button
            type="button"
            className="hud-btn"
            onClick={() => ctrlRef.current?.resetCamera(cameraMode)}
            aria-label="Reset Camera"
          >
            {dict.resetCam}
          </button>
          <button
            type="button"
            className={`hud-btn ${motionPaused ? 'active-amber' : ''}`}
            onClick={onToggleMotionPaused}
            aria-pressed={motionPaused}
          >
            {motionPaused ? dict.motionPlay : dict.motionPause}
          </button>
        </div>
      </div>

      {/* Bottom HUD Dock: Compact Living Experiment Director Bar + Legend & FPS Strip */}
      <div className="stage-hud-bottom-dock">
        <div
          className="living-director-bar"
          role="group"
          aria-label="Quantum Lab Living Experiment Director"
        >
          <span className="living-badge">
            <span className="living-live-dot" aria-hidden="true" />
            {dict.livingBadge}
          </span>

          <div className="living-phase-list">
            {(
              [
                ['cryo-cool', dict.phaseCool, '#38bdf8', 'active-cyan'],
                ['microwave-pulse', dict.phasePulse, '#8b7cf6', 'active-violet'],
                ['mwpm-decode', dict.phaseDecode, '#f59e0b', 'active-amber'],
                ['logical-lock', dict.phaseLock, '#10b981', 'active-emerald'],
              ] as const
            ).map(([phaseId, label, dotColor, activeCls]) => (
              <button
                key={phaseId}
                type="button"
                className={`living-phase-btn ${activityPhase === phaseId ? activeCls : ''}`}
                onClick={() => onSelectActivityPhase(phaseId)}
                aria-pressed={activityPhase === phaseId}
              >
                <span className="living-dot" style={{ background: dotColor }} aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className={`living-auto-btn ${activityAutoCycle ? 'active' : ''}`}
            onClick={onToggleActivityAutoCycle}
            aria-pressed={activityAutoCycle}
          >
            {activityAutoCycle ? dict.autoCycleOn : dict.autoCycleOff}
          </button>

          <span className="living-caption" data-testid="living-phase-caption">
            {activityPhase === 'cryo-cool'
              ? dict.captionCool
              : activityPhase === 'microwave-pulse'
                ? dict.captionPulse
                : activityPhase === 'mwpm-decode'
                  ? dict.captionDecode
                  : dict.captionLock}
          </span>
        </div>

        <div className="stage-hud-bottom">
          <div className="stage-legend-bar">
            <span className="legend-chip">
              <span className="swatch" style={{ background: '#38bdf8' }} />
              {dict.legendData}
            </span>
            <span className="legend-chip">
              <span className="swatch" style={{ background: '#7c6df6' }} />
              {dict.legendXStab}
            </span>
            <span className="legend-chip">
              <span className="swatch" style={{ background: '#14b8a6' }} />
              {dict.legendZStab}
            </span>
            <span className="legend-chip">
              <span className="swatch" style={{ background: '#f43f5e' }} />
              {dict.legendFault}
            </span>
            <span className="legend-chip">
              <span className="swatch" style={{ background: '#10b981' }} />
              {dict.legendMwpm}
            </span>
          </div>

          <div className="stage-status-group">
            <span className="hud-status-pill" data-testid="stage-mode-status">
              {camLabels[cameraMode]} | {lightLabel} | {cutLabel}
            </span>
            <span ref={hoverPillRef} className="hud-callout-pill">
              [[{result.counts.dataQubits},1,{result.distance}]] | {result.counts.syndromeDefectCount} {dict.defectsUnit} | {dict.clickPrompt}: Pauli-{clickFaultMode}
            </span>
            <span ref={fpsPillRef} className="hud-fps-pill">
              60 FPS · 2.0ms | WEBGL2
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default QuantumCryoStage3D;
