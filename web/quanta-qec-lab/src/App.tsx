import React, {
  Suspense,
  lazy,
  startTransition,
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  SUPPORTED_DISTANCES,
  computeTransmonDecoherenceFidelity,
  decodeSurfaceCode,
  findNextNoisySeed,
  type CodeDistance,
} from './engine/qecEngine';
import { computeCryoThermalBudget, type CryoArchitecture } from './engine/cryoEngine';
import type {
  CryoCameraMode,
  CryoCutawayMode,
  CryoLightingMode,
} from './engine/cryoChandelierScene';
import {
  getNextQuantumPhase,
  getQuantumPhaseSpec,
  type QuantumActivityPhaseId,
} from './engine/quantumActivityDirector';
import {
  getGuidedTourStopSpec,
  type GuidedTourStopSpec,
} from './engine/quantumGuidedTour';
import { QuantumAudioFoley } from './engines/quantumAudioFoley';
import { resolveStudioShortcut } from './engine/wave9Runtime';
import { TRANSLATIONS, type Lang } from './i18n/translations';
import QuantumCryoStage3D, { type PauliFaultMode } from './components/QuantumCryoStage3D';
import type { WorkbenchModuleId } from './components/DeepWorkbench';

const DeepWorkbench = lazy(() => import('./components/DeepWorkbench'));
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>('en');
  const [activeModule, setActiveModule] = useState<WorkbenchModuleId>('threshold');

  // Surface Code State — initialized at showcase d=5, p=0.4%, seed=3366 (2 X + 1 Z errors, 5 defects, 3 MWPM chains)
  const [distance, setDistance] = useState<CodeDistance>(5);
  const [physicalErrorRate, setPhysicalErrorRate] = useState<number>(0.004);
  const [seed, setSeed] = useState<number>(3366);
  const [manualErrors, setManualErrors] = useState<{ x: number[]; z: number[] } | null>(null);
  const [decoderActive, setDecoderActive] = useState<boolean>(true);
  const [clickFaultMode, setClickFaultMode] = useState<PauliFaultMode>('X');

  // 3D Cryostat Stage State (persistent single <canvas>!)
  const [cameraMode, setCameraMode] = useState<CryoCameraMode>('hero');
  const [lightingMode, setLightingMode] = useState<CryoLightingMode>('cryo-gold');
  const [cutawayMode, setCutawayMode] = useState<CryoCutawayMode>('open');
  const [motionPaused, setMotionPaused] = useState<boolean>(false);
  const [cameraResetToken, setCameraResetToken] = useState<number>(0);
  const [activityPhase, setActivityPhase] = useState<QuantumActivityPhaseId>('cryo-cool');
  const [activityAutoCycle, setActivityAutoCycle] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);
  const [tourActive, setTourActive] = useState<boolean>(false);
  const [tourStopIndex, setTourStopIndex] = useState<number>(0);
  const [tourJumpToken, setTourJumpToken] = useState<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);
  const [workbenchMounted, setWorkbenchMounted] = useState<boolean>(false);
  const audioFoleyRef = useRef<QuantumAudioFoley | null>(null);

  // Cleanly dispose opt-in procedural Web Audio Foley on unmount
  useEffect(() => {
    return () => {
      audioFoleyRef.current?.dispose();
      audioFoleyRef.current = null;
    };
  }, []);

  // Auto-silence procedural Web Audio whenever Engineering Docs drawer is open
  useEffect(() => {
    audioFoleyRef.current?.setExternalPaused(docsOpen);
  }, [docsOpen]);

  // Trigger crystalline phase chimes when activity phase advances (no-op while muted)
  useEffect(() => {
    audioFoleyRef.current?.setActivePhase(activityPhase, true);
  }, [activityPhase]);

  // Wave 18 Living Quantum Lab Activity Auto-Cycle (discrete phase transition, ZERO per-frame React renders!)
  useEffect(() => {
    if (!activityAutoCycle || motionPaused || tourActive) return;
    const spec = getQuantumPhaseSpec(activityPhase);
    const timerId = window.setTimeout(() => {
      setActivityPhase((prev) => getNextQuantumPhase(prev, 1));
    }, Math.round(spec.durationSec * 1000));
    return () => window.clearTimeout(timerId);
  }, [activityAutoCycle, motionPaused, tourActive, activityPhase]);

  // Defer below-the-fold lazy workbench-deep chunk until after initial hero WebGL2 paint (<= 4 T=0 JS chunks)
  useEffect(() => {
    const timerId = window.setTimeout(() => {
      startTransition(() => setWorkbenchMounted(true));
    }, 220);
    return () => window.clearTimeout(timerId);
  }, []);

  // Cryostat & Transmon Decoherence State
  const [physicalQubits, setPhysicalQubits] = useState<number>(1000);
  const [readoutMux, setReadoutMux] = useState<4 | 8 | 16>(8);
  const [cryoArchitecture, setCryoArchitecture] = useState<CryoArchitecture>('standard_coax');
  const [t1Us, setT1Us] = useState<number>(120);
  const [t2Us, setT2Us] = useState<number>(95);
  const [cycleNs, setCycleNs] = useState<number>(1100);

  const dict = TRANSLATIONS[lang];

  useEffect(() => {
    const modList: readonly WorkbenchModuleId[] = ['threshold', 'cryo', 'montecarlo', 'stim'];
    const onKeyDown = (e: KeyboardEvent) => {
      if (docsOpen) {
        if (e.key === 'Escape') {
          setDocsOpen(false);
        }
        return;
      }
      const action = resolveStudioShortcut(e);
      if (!action) return;
      if (action.type === 'tab') {
        startTransition(() => setActiveModule(modList[action.index]));
      } else if (action.type === 'togglePause') {
        e.preventDefault();
        setMotionPaused((prev) => !prev);
      } else if (action.type === 'resetCamera') {
        setTourActive(false);
        setCameraMode('hero');
        setCameraResetToken((prev) => prev + 1);
      } else if (action.type === 'toggleLang') {
        setLang((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (action.type === 'toggleHelp') {
        setShortcutsOpen((prev) => !prev);
      } else if (action.type === 'closeHelp') {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [docsOpen]);

  // Wave 19A: Defer non-urgent physical error rate / distance / MWPM decoder recomputations (<16ms INP)
  const deferredDistance = useDeferredValue(distance);
  const deferredPhysicalErrorRate = useDeferredValue(physicalErrorRate);
  const deferredSeed = useDeferredValue(seed);
  const deferredManualErrors = useDeferredValue(manualErrors);
  const deferredPhysicalQubits = useDeferredValue(physicalQubits);

  const decodeResult = useMemo(() => {
    if (deferredManualErrors !== null) {
      return decodeSurfaceCode({
        distance: deferredDistance,
        physicalErrorRate: deferredPhysicalErrorRate,
        seed: deferredSeed,
        injectedXErrors: deferredManualErrors.x,
        injectedZErrors: deferredManualErrors.z,
      });
    }
    return decodeSurfaceCode({
      distance: deferredDistance,
      physicalErrorRate: deferredPhysicalErrorRate,
      seed: deferredSeed,
    });
  }, [deferredDistance, deferredPhysicalErrorRate, deferredSeed, deferredManualErrors]);

  const cryoBudget = useMemo(
    () =>
      computeCryoThermalBudget({
        physicalQubits: deferredPhysicalQubits,
        codeDistance: deferredDistance,
        readoutMux,
        cryoArchitecture,
      }),
    [deferredPhysicalQubits, deferredDistance, readoutMux, cryoArchitecture],
  );

  const decohSummary = useMemo(
    () =>
      computeTransmonDecoherenceFidelity({
        t1Us,
        t2Us,
        cycleNs,
        tempMk: cryoBudget.equilibriumMxcTempMk,
        freqGhz: 5.0,
      }),
    [t1Us, t2Us, cycleNs, cryoBudget.equilibriumMxcTempMk],
  );

  const handleDistanceChange = (nextD: CodeDistance) => {
    setDistance(nextD);
    startTransition(() => {
      setManualErrors(null);
      const nextSeed = findNextNoisySeed(nextD, physicalErrorRate, 1, 2);
      setSeed(nextSeed);
      setDecoderActive(true);
    });
    audioFoleyRef.current?.triggerChime('mwpm-correct', 0.72);
  };

  const handleNoiseRateChange = (nextP: number) => {
    setPhysicalErrorRate(nextP);
    if (manualErrors === null) {
      startTransition(() => {
        const nextSeed = findNextNoisySeed(distance, nextP, seed, 2);
        setSeed(nextSeed);
      });
    }
  };

  const handleToggleQubit = (qubitId: number) => {
    const baseX = manualErrors ? [...manualErrors.x] : [...decodeResult.injectedXErrors];
    const baseZ = manualErrors ? [...manualErrors.z] : [...decodeResult.injectedZErrors];
    const toggleList = (arr: number[], qid: number) => {
      const idx = arr.indexOf(qid);
      if (idx >= 0) arr.splice(idx, 1);
      else arr.push(qid);
    };
    if (clickFaultMode === 'X') {
      toggleList(baseX, qubitId);
    } else if (clickFaultMode === 'Z') {
      toggleList(baseZ, qubitId);
    } else {
      // Pauli Y = i X Z: toggles simultaneous X + Z fault on the clicked transmon!
      const hasBoth = baseX.includes(qubitId) && baseZ.includes(qubitId);
      if (hasBoth) {
        toggleList(baseX, qubitId);
        toggleList(baseZ, qubitId);
      } else {
        if (!baseX.includes(qubitId)) baseX.push(qubitId);
        if (!baseZ.includes(qubitId)) baseZ.push(qubitId);
      }
    }
    startTransition(() => {
      setManualErrors({ x: baseX, z: baseZ });
      setDecoderActive(false);
    });
    audioFoleyRef.current?.triggerChime('qubit-fault', 0.74);
  };

  const handleInjectNoise = () => {
    startTransition(() => {
      setManualErrors(null);
      const nextSeed = findNextNoisySeed(distance, physicalErrorRate, seed, 2);
      setSeed(nextSeed);
      setDecoderActive(false);
    });
    audioFoleyRef.current?.triggerChime('qubit-fault', 0.8);
  };

  const handleRunDecoder = () => {
    startTransition(() => {
      setDecoderActive(true);
    });
    audioFoleyRef.current?.triggerChime('mwpm-correct', 0.9);
  };

  const handleStepSeed = () => {
    startTransition(() => {
      setManualErrors(null);
      setSeed((prev) => prev + 1);
      setDecoderActive(false);
    });
  };

  const handleClearLattice = () => {
    startTransition(() => {
      setManualErrors({ x: [], z: [] });
      setDecoderActive(false);
    });
  };

  const handleSelectActivityPhase = (phase: QuantumActivityPhaseId) => {
    setActivityPhase(phase);
    setActivityAutoCycle(false);
    if (phase === 'mwpm-decode' || phase === 'logical-lock') {
      startTransition(() => setDecoderActive(true));
    }
  };

  const handleToggleActivityAutoCycle = () => {
    setActivityAutoCycle((prev) => !prev);
  };

  const handleCameraModeChange = (mode: CryoCameraMode) => {
    setTourActive(false);
    setCameraMode(mode);
  };

  const handleToggleSound = useCallback(() => {
    if (!audioFoleyRef.current) {
      audioFoleyRef.current = new QuantumAudioFoley();
      audioFoleyRef.current.setExternalPaused(docsOpen);
      audioFoleyRef.current.setActivePhase(activityPhase, false);
    }
    const nextEnabled = audioFoleyRef.current.toggle();
    setSoundEnabled(nextEnabled);
  }, [activityPhase, docsOpen]);

  const handleToggleTour = useCallback(() => {
    setTourActive((prev) => {
      const next = !prev;
      if (next) {
        const stop0 = getGuidedTourStopSpec(0);
        setTourStopIndex(0);
        setActivityAutoCycle(false);
        setActivityPhase(stop0.linkedPhase);
        audioFoleyRef.current?.triggerChime('tour-stop', 0.78);
      }
      return next;
    });
  }, []);

  const handleJumpTourStop = useCallback((idx: number) => {
    const spec = getGuidedTourStopSpec(idx);
    setTourActive(true);
    setTourStopIndex(idx);
    setTourJumpToken((n) => n + 1);
    setActivityAutoCycle(false);
    setActivityPhase(spec.linkedPhase);
    if (spec.linkedPhase === 'mwpm-decode' || spec.linkedPhase === 'logical-lock') {
      startTransition(() => setDecoderActive(true));
    }
    audioFoleyRef.current?.triggerChime('tour-stop', 0.78);
  }, []);

  const handleTourStopChange = useCallback((idx: number, stop: GuidedTourStopSpec) => {
    setTourStopIndex(idx);
    setActivityPhase(stop.linkedPhase);
    if (stop.linkedPhase === 'mwpm-decode' || stop.linkedPhase === 'logical-lock') {
      startTransition(() => setDecoderActive(true));
    }
    audioFoleyRef.current?.triggerChime('tour-stop', 0.74);
  }, []);

  const handleTourCancel = useCallback(() => {
    setTourActive(false);
  }, []);

  const handleLoadReplaySeed = (nextSeed: number, nextD: CodeDistance, nextP: number) => {
    setTourActive(false);
    setDistance(nextD);
    setPhysicalErrorRate(nextP);
    startTransition(() => {
      setManualErrors(null);
      setSeed(nextSeed);
      setDecoderActive(true);
    });
    setCameraMode('macro');
  };

  const mxcStage = cryoBudget.stages[2];
  const mxcLoad = mxcStage.heatLoadUw;
  const thermalUtilization = mxcStage.utilizationPct / 100.0;
  const hasErrors = decodeResult.counts.injectedXCount + decodeResult.counts.injectedZCount > 0;
  const hasDefects = decodeResult.counts.syndromeDefectCount > 0;

  let verdictClass = 'verdict-clean';
  let verdictText = dict.rail.verdictClean;
  if (hasDefects && !decoderActive) {
    verdictClass = 'verdict-awaiting';
    verdictText = dict.rail.verdictAwaiting;
  } else if (hasErrors && decoderActive) {
    verdictClass = decodeResult.logicalSuccess ? 'verdict-success' : 'verdict-failure';
    verdictText = decodeResult.logicalSuccess
      ? dict.rail.verdictSuccess
      : dict.rail.verdictFailure;
  }

  return (
    <div className="studio-shell">
      {/* Compact Oxford Cryo-Gold Header Bar (56px, ZERO!) */}
      <header className="studio-header">
        <div className="header-inner">
          <div className="brand-group">
            <div className="brand-emblem" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <polygon
                  points="12,2 21,7 21,17 12,22 3,17 3,7"
                  stroke="#E5B95C"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="12" r="3" fill="#8B7CF6" />
                <circle cx="7.5" cy="9.5" r="1.6" fill="#10B981" />
                <circle cx="16.5" cy="14.5" r="1.6" fill="#F43F5E" />
              </svg>
            </div>
            <div className="brand-titles">
              <div className="brand-row">
                <h1 className="brand-name">{dict.brandTitle}</h1>
                <span className="pill pill-gold">{dict.versionBadge}</span>
                <span className="pill pill-violet">{dict.twinModeBadge}</span>
              </div>
              <p className="brand-subtitle">{dict.brandSubtitle}</p>
            </div>
          </div>

          <div className="header-controls">
            <div className="kpi-strip-mini">
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiCodeLabel}</span>
                <span className="kpi-chip-val text-gold">
                  [[{distance * distance}, 1, {distance}]]
                </span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiLambdaLabel}</span>
                <span className="kpi-chip-val text-emerald">
                  {decodeResult.lambdaFactor.toFixed(2)}x
                </span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiMxcLabel}</span>
                <span
                  className={`kpi-chip-val ${mxcLoad > 25 ? 'text-magenta' : 'text-cyan'}`}
                >
                  {mxcLoad.toFixed(1)} uW
                </span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiFidelityLabel}</span>
                <span className="kpi-chip-val text-violet">
                  {(decohSummary.averageFidelity * 100).toFixed(2)}%
                </span>
              </div>
            </div>

            <button
              type="button"
              className={`docs-launcher-btn ${docsOpen ? 'active' : ''}`}
              data-testid="project-docs-launcher"
              onClick={() => {
                setShortcutsOpen(false);
                setDocsOpen((prev) => !prev);
              }}
              aria-expanded={docsOpen}
              aria-label={lang === 'vi' ? 'Mở Tài Liệu Kỹ Thuật Dự Án' : 'Open Project Engineering Docs'}
            >
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5V5.5Z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinejoin="round"
                />
                <path
                  d="M8 7.5h8M8 11.5h8M8 15.5h5"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
              </svg>
              <span>{lang === 'vi' ? 'Tài Liệu' : 'Docs & Tech'}</span>
            </button>

            <button
              type="button"
              className={`shortcut-trigger ${shortcutsOpen ? 'active' : ''}`}
              onClick={() => setShortcutsOpen((prev) => !prev)}
              aria-expanded={shortcutsOpen}
              aria-label={dict.shortcuts.title}
            >
              {dict.shortcuts.triggerLabel}
            </button>

            <div className="lang-toggle" role="group" aria-label="Language Switcher">
              <button
                type="button"
                className={`lang-btn ${lang === 'en' ? 'active' : ''}`}
                onClick={() => setLang('en')}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === 'vi' ? 'active' : ''}`}
                onClick={() => setLang('vi')}
              >
                VI
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Archetype A2 Persistent-Stage Workbench */}
      <main className="studio-main">
        {/* Hero Split Stage: Persistent >= 68% x 630px WebGL2 3D Canvas + Zero-Ellipsis Control Rail */}
        <section className="hero-stage-grid" aria-label="3D Cryostat Chandelier and Surface Code Hero">
          <div className="hero-canvas-column">
            <QuantumCryoStage3D
              result={decodeResult}
              decoderActive={decoderActive}
              cameraMode={cameraMode}
              onCameraModeChange={handleCameraModeChange}
              lightingMode={lightingMode}
              onLightingModeChange={setLightingMode}
              cutawayMode={cutawayMode}
              onCutawayModeChange={setCutawayMode}
              clickFaultMode={clickFaultMode}
              onToggleQubit={handleToggleQubit}
              thermalUtilization={thermalUtilization}
              motionPaused={motionPaused}
              onToggleMotionPaused={() => setMotionPaused((prev) => !prev)}
              cameraResetToken={cameraResetToken}
              activityPhase={activityPhase}
              activityAutoCycle={activityAutoCycle}
              onSelectActivityPhase={handleSelectActivityPhase}
              onToggleActivityAutoCycle={handleToggleActivityAutoCycle}
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              tourActive={tourActive}
              tourStopIndex={tourStopIndex}
              tourJumpToken={tourJumpToken}
              onToggleTour={handleToggleTour}
              onJumpTourStop={handleJumpTourStop}
              onTourStopChange={handleTourStopChange}
              onTourCancel={handleTourCancel}
              dict={dict.stage}
            />
          </div>

          <aside className="hero-rail" aria-label={dict.rail.heading}>
            <div className="rail-head">
              <h2 className="rail-title">{dict.rail.heading}</h2>
              <span className="pill pill-gold">d={distance}</span>
            </div>

            <div className={`verdict-banner ${verdictClass}`}>
              <span>{verdictText}</span>
            </div>

            {/* Interactive Pauli X / Z / Y Click-Fault Gate Selector */}
            <div className="rail-block">
              <div className="control-label">
                <span>{dict.rail.clickFaultLabel}</span>
                <span className="control-val text-gold">Pauli-{clickFaultMode}</span>
              </div>
              <div className="segmented">
                {(
                  [
                    ['X', dict.rail.faultX, 'active-magenta'],
                    ['Z', dict.rail.faultZ, 'active-violet'],
                    ['Y', dict.rail.faultY, 'active-gold'],
                  ] as const
                ).map(([mode, label, cls]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`seg-btn ${clickFaultMode === mode ? cls : ''}`}
                    onClick={() => setClickFaultMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Primary Fault & MWPM Actions */}
            <div className="rail-action-row">
              <button type="button" className="btn btn-magenta" onClick={handleInjectNoise}>
                {dict.rail.injectNoise}
              </button>
              <button type="button" className="btn btn-emerald" onClick={handleRunDecoder}>
                {dict.rail.runDecoder}
              </button>
              <button type="button" className="btn btn-ghost" onClick={handleClearLattice}>
                {dict.rail.clearLattice}
              </button>
            </div>

            {/* Distance + Noise Rate + Seed Controls */}
            <div className="rail-block">
              <div className="control-label">
                <span>{dict.rail.distanceLabel}</span>
                <span className="control-val">[[{distance * distance}, 1, {distance}]]</span>
              </div>
              <div className="segmented">
                {SUPPORTED_DISTANCES.map((dVal) => (
                  <button
                    key={dVal}
                    type="button"
                    className={`seg-btn ${distance === dVal ? 'active-gold' : ''}`}
                    onClick={() => handleDistanceChange(dVal)}
                  >
                    {dVal}
                  </button>
                ))}
              </div>
            </div>

            <div className="rail-dual-controls">
              <div className="rail-block">
                <div className="control-label">
                  <span>{dict.rail.noiseRateLabel}</span>
                  <span className="control-val">{(physicalErrorRate * 100).toFixed(2)}%</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={0.0005}
                  max={0.02}
                  step={0.0005}
                  value={physicalErrorRate}
                  onChange={(e) => handleNoiseRateChange(Number(e.target.value))}
                  aria-label={dict.rail.noiseRateLabel}
                />
              </div>

              <div className="rail-block">
                <div className="control-label">
                  <span>{dict.rail.seedLabel}</span>
                  <span className="control-val">#{seed}</span>
                </div>
                <button type="button" className="seg-btn active-violet" style={{ width: '100%' }} onClick={handleStepSeed}>
                  {dict.rail.stepSeed}
                </button>
              </div>
            </div>

            {/* 4 Compact Live Syndrome Metrics */}
            <div className="metric-grid-2">
              <div className="metric-card">
                <div className="metric-label">{dict.rail.dataAncilla}</div>
                <div className="metric-value text-gold">
                  {decodeResult.counts.dataQubits} / {decodeResult.counts.totalStabilizers}
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{dict.rail.syndromeDefects}</div>
                <div className={`metric-value ${hasDefects && !decoderActive ? 'text-magenta' : 'text-emerald'}`}>
                  {decodeResult.counts.syndromeDefectCount} / {decoderActive ? decodeResult.counts.residualDefectCount : decodeResult.counts.syndromeDefectCount}
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{dict.rail.mwpmWeight}</div>
                <div className="metric-value text-cyan">
                  {decoderActive ? decodeResult.counts.totalMwpmWeight : 0} ({decodeResult.counts.matchingChainCount})
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{dict.rail.logicalVerdict}</div>
                <div className={`metric-value ${decoderActive && !decodeResult.logicalSuccess ? 'text-magenta' : 'text-emerald'}`}>
                  {decoderActive
                    ? `${decodeResult.logicalXError ? 'X!' : 'X'} / ${decodeResult.logicalZError ? 'Z!' : 'Z'}`
                    : 'WAIT'}
                </div>
              </div>
            </div>

            {/* Compact MWPM Ledger */}
            <div className="rail-ledger">
              <div className="control-label" style={{ marginBottom: 6 }}>
                <span>{dict.rail.ledgerTitle}</span>
                <span className="control-val text-emerald">
                  {decodeResult.lambdaFactor.toFixed(2)}x
                </span>
              </div>
              {!decoderActive || decodeResult.matchingChains.length === 0 ? (
                <p className="rail-empty">{dict.rail.ledgerEmpty}</p>
              ) : (
                <div className="table-wrap scroll-contain rail-table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>{dict.rail.colType}</th>
                        <th>{dict.rail.colPair}</th>
                        <th>{dict.rail.colWeight}</th>
                        <th>{dict.rail.colQubits}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {decodeResult.matchingChains.map((c, idx) => (
                        <tr key={`${c.sourceId}-${c.targetId}-${idx}`}>
                          <td>
                            <span className={`pill ${c.correctionType === 'X' ? 'pill-magenta' : 'pill-violet'}`}>
                              {c.correctionType}
                            </span>
                          </td>
                          <td>
                            {c.sourceId}-&gt;{c.targetId.replace('BOUNDARY_', 'B:')}
                          </td>
                          <td className="text-gold">{c.weight}</td>
                          <td className="text-emerald">
                            {c.dataQubitIds.map((q) => `Q${q}`).join(',')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <p className="rail-hint">{dict.rail.wheelHint}</p>
          </aside>
        </section>

        {/* Below-the-Fold Deep Workbench (Single Lazy Chunk: workbench-deep, deferred post-hero paint!) */}
        {workbenchMounted ? (
          <Suspense fallback={<div className="skeleton-panel">{dict.loadingModule}</div>}>
            <DeepWorkbench
              activeModule={activeModule}
              onModuleChange={(mod) => startTransition(() => setActiveModule(mod))}
              distance={distance}
              onDistanceChange={handleDistanceChange}
              physicalErrorRate={physicalErrorRate}
              onPhysicalErrorRateChange={handleNoiseRateChange}
              decodeResult={decodeResult}
              physicalQubits={physicalQubits}
              onPhysicalQubitsChange={setPhysicalQubits}
              readoutMux={readoutMux}
              onReadoutMuxChange={setReadoutMux}
              cryoArchitecture={cryoArchitecture}
              onCryoArchitectureChange={setCryoArchitecture}
              cryoBudget={cryoBudget}
              t1Us={t1Us}
              onT1UsChange={setT1Us}
              t2Us={t2Us}
              onT2UsChange={setT2Us}
              cycleNs={cycleNs}
              onCycleNsChange={setCycleNs}
              onLoadReplaySeed={handleLoadReplaySeed}
              dict={dict}
            />
          </Suspense>
        ) : (
          <div className="skeleton-panel">{dict.loadingModule}</div>
        )}
      </main>

      <footer className="app-footer">
        <div className="footer-inner">
          <span>{dict.footerLeft}</span>
          <span>{dict.footerRight}</span>
        </div>
      </footer>

      {shortcutsOpen && (
        <aside className="shortcut-popover" role="dialog" aria-label={dict.shortcuts.title}>
          <div className="shortcut-popover-head">
            <span className="shortcut-popover-title">{dict.shortcuts.title}</span>
            <button
              type="button"
              className="shortcut-close-btn"
              onClick={() => setShortcutsOpen(false)}
            >
              {dict.shortcuts.closeLabel}
            </button>
          </div>
          <div className="shortcut-list">
            <div className="shortcut-row">
              <span>{dict.shortcuts.tabsDesc}</span>
              <kbd className="kbd-chip">1-4</kbd>
            </div>
            <div className="shortcut-row">
              <span>{dict.shortcuts.spaceDesc}</span>
              <kbd className="kbd-chip">Space</kbd>
            </div>
            <div className="shortcut-row">
              <span>{dict.shortcuts.resetDesc}</span>
              <kbd className="kbd-chip">R</kbd>
            </div>
            <div className="shortcut-row">
              <span>{dict.shortcuts.langDesc}</span>
              <kbd className="kbd-chip">L</kbd>
            </div>
            <div className="shortcut-row">
              <span>{dict.shortcuts.helpDesc}</span>
              <kbd className="kbd-chip">?</kbd>
            </div>
          </div>
        </aside>
      )}

      {docsOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer open={docsOpen} onClose={() => setDocsOpen(false)} lang={lang} />
        </Suspense>
      )}
    </div>
  );
};

export default App;
