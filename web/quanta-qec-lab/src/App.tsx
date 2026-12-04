import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import {
  decodeSurfaceCode,
  findNextNoisySeed,
  type CodeDistance,
} from "./engine/qecEngine";
import { computeCryoThermalBudget, type CryoArchitecture } from "./engine/cryoEngine";
import { resolveStudioShortcut } from "./engine/wave9Runtime";
import { TRANSLATIONS, type Lang } from "./i18n/translations";
import type { CameraMode } from "./components/SurfaceCode3DCanvas";

const Tab01DecoderLab = lazy(() => import("./components/Tab01DecoderLab"));
const Tab02ThresholdLab = lazy(() => import("./components/Tab02ThresholdLab"));
const Tab03CryostatLab = lazy(() => import("./components/Tab03CryostatLab"));
const Tab04StimExportLab = lazy(() => import("./components/Tab04StimExportLab"));

type TabId = "tab01" | "tab02" | "tab03" | "tab04";

const App: React.FC = () => {
  const [lang, setLang] = useState<Lang>("en");
  const [activeTab, setActiveTab] = useState<TabId>("tab01");

  // Surface Code State — initialized at showcase d=5, p=0.4%, seed=3366 (2 X + 1 Z errors, 5 defects, 3 MWPM chains)
  const [distance, setDistance] = useState<CodeDistance>(5);
  const [physicalErrorRate, setPhysicalErrorRate] = useState<number>(0.004);
  const [seed, setSeed] = useState<number>(3366);
  const [manualErrors, setManualErrors] = useState<{ x: number[]; z: number[] } | null>(null);
  const [decoderActive, setDecoderActive] = useState<boolean>(true);
  const [cameraMode, setCameraMode] = useState<CameraMode>("iso");
  const [clickErrorType, setClickErrorType] = useState<"X" | "Z">("X");
  const [motionPaused, setMotionPaused] = useState<boolean>(false);
  const [cameraResetToken, setCameraResetToken] = useState<number>(0);
  const [shortcutsOpen, setShortcutsOpen] = useState<boolean>(false);

  // Cryostat State
  const [physicalQubits, setPhysicalQubits] = useState<number>(1000);
  const [readoutMux, setReadoutMux] = useState<4 | 8 | 16>(8);
  const [cryoArchitecture, setCryoArchitecture] = useState<CryoArchitecture>("standard_coax");

  const dict = TRANSLATIONS[lang];

  useEffect(() => {
    const tabList: readonly TabId[] = ["tab01", "tab02", "tab03", "tab04"];
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveStudioShortcut(e);
      if (!action) return;
      if (action.type === "tab") {
        setActiveTab(tabList[action.index]);
      } else if (action.type === "togglePause") {
        e.preventDefault();
        setMotionPaused((prev) => !prev);
      } else if (action.type === "resetCamera") {
        setCameraMode("iso");
        setCameraResetToken((prev) => prev + 1);
      } else if (action.type === "toggleLang") {
        setLang((prev) => (prev === "en" ? "vi" : "en"));
      } else if (action.type === "toggleHelp") {
        setShortcutsOpen((prev) => !prev);
      } else if (action.type === "closeHelp") {
        setShortcutsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const decodeResult = useMemo(() => {
    if (manualErrors !== null) {
      return decodeSurfaceCode({
        distance,
        physicalErrorRate,
        seed,
        injectedXErrors: manualErrors.x,
        injectedZErrors: manualErrors.z,
      });
    }
    return decodeSurfaceCode({
      distance,
      physicalErrorRate,
      seed,
    });
  }, [distance, physicalErrorRate, seed, manualErrors]);

  const cryoBudget = useMemo(
    () =>
      computeCryoThermalBudget({
        physicalQubits,
        codeDistance: distance,
        readoutMux,
        cryoArchitecture,
      }),
    [physicalQubits, distance, readoutMux, cryoArchitecture]
  );

  const handleDistanceChange = (nextD: CodeDistance) => {
    setDistance(nextD);
    setManualErrors(null);
    const nextSeed = findNextNoisySeed(nextD, physicalErrorRate, 1, 2);
    setSeed(nextSeed);
    setDecoderActive(true);
  };

  const handleNoiseRateChange = (nextP: number) => {
    setPhysicalErrorRate(nextP);
    if (manualErrors === null) {
      const nextSeed = findNextNoisySeed(distance, nextP, seed, 2);
      setSeed(nextSeed);
    }
  };

  const handleToggleQubit = (qubitId: number) => {
    const baseX = manualErrors ? [...manualErrors.x] : [...decodeResult.injectedXErrors];
    const baseZ = manualErrors ? [...manualErrors.z] : [...decodeResult.injectedZErrors];
    if (clickErrorType === "X") {
      const idx = baseX.indexOf(qubitId);
      if (idx >= 0) baseX.splice(idx, 1);
      else baseX.push(qubitId);
    } else {
      const idx = baseZ.indexOf(qubitId);
      if (idx >= 0) baseZ.splice(idx, 1);
      else baseZ.push(qubitId);
    }
    setManualErrors({ x: baseX, z: baseZ });
    setDecoderActive(false);
  };

  const handleInjectNoise = () => {
    setManualErrors(null);
    const nextSeed = findNextNoisySeed(distance, physicalErrorRate, seed, 2);
    setSeed(nextSeed);
    setDecoderActive(false);
  };

  const handleStepSeed = () => {
    setManualErrors(null);
    setSeed((prev) => prev + 1);
    setDecoderActive(false);
  };

  const handleClearLattice = () => {
    setManualErrors({ x: [], z: [] });
    setDecoderActive(false);
  };

  const mxcLoad = cryoBudget.stages[2].heatLoadUw;

  return (
    <>
      <header className="app-header">
        <div className="header-inner">
          <div className="brand-group">
            <div className="brand-emblem" aria-hidden="true">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                <polygon
                  points="12,2 21,7 21,17 12,22 3,17 3,7"
                  stroke="#06B6D4"
                  strokeWidth="1.8"
                />
                <circle cx="12" cy="12" r="3" fill="#10B981" />
                <circle cx="7" cy="9.5" r="1.7" fill="#6366F1" />
                <circle cx="17" cy="14.5" r="1.7" fill="#EC4899" />
              </svg>
            </div>
            <div className="brand-titles">
              <div className="brand-row">
                <h1 className="brand-name">{dict.brandTitle}</h1>
                <span className="pill pill-cyan">{dict.versionBadge}</span>
                <span className="pill pill-emerald">{dict.cryoStatusTag}</span>
              </div>
              <p className="brand-subtitle">{dict.brandSubtitle}</p>
            </div>
          </div>

          <div className="header-controls">
            <div className="kpi-strip-mini">
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiCodeLabel}</span>
                <span className="kpi-chip-val">[[{distance * distance}, 1, {distance}]]</span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiThresholdLabel}</span>
                <span className="kpi-chip-val">1.00%</span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiLambdaLabel}</span>
                <span className="kpi-chip-val" style={{ color: "#10B981" }}>
                  {decodeResult.lambdaFactor.toFixed(2)}x
                </span>
              </div>
              <div className="kpi-chip">
                <span className="kpi-chip-label">{dict.kpiMxcLabel}</span>
                <span
                  className="kpi-chip-val"
                  style={{ color: mxcLoad > 25 ? "#EC4899" : "#06B6D4" }}
                >
                  {mxcLoad.toFixed(1)} uW
                </span>
              </div>
            </div>

            <button
              type="button"
              className={`shortcut-trigger ${shortcutsOpen ? "active" : ""}`}
              onClick={() => setShortcutsOpen((prev) => !prev)}
              aria-expanded={shortcutsOpen}
              aria-label={dict.shortcuts.title}
              title="?"
            >
              {dict.shortcuts.triggerLabel}
            </button>

            <div className="lang-toggle" role="group" aria-label="Language Switcher">
              <button
                type="button"
                className={`lang-btn ${lang === "en" ? "active" : ""}`}
                onClick={() => setLang("en")}
              >
                EN
              </button>
              <button
                type="button"
                className={`lang-btn ${lang === "vi" ? "active" : ""}`}
                onClick={() => setLang("vi")}
              >
                VI
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="app-main">
        <nav className="tab-bar" role="tablist" aria-label="QEC Workbench Navigation">
          {(["tab01", "tab02", "tab03", "tab04"] as const).map((tid) => (
            <button
              key={tid}
              type="button"
              role="tab"
              aria-selected={activeTab === tid}
              className={`tab-btn ${activeTab === tid ? "active" : ""}`}
              onClick={() => setActiveTab(tid)}
            >
              {dict.tabs[tid]}
            </button>
          ))}
        </nav>

        <Suspense fallback={<div className="skeleton-panel">{dict.loadingModule}</div>}>
          {activeTab === "tab01" && (
            <Tab01DecoderLab
              distance={distance}
              onDistanceChange={handleDistanceChange}
              physicalErrorRate={physicalErrorRate}
              onPhysicalErrorRateChange={handleNoiseRateChange}
              seed={seed}
              onStepSeed={handleStepSeed}
              result={decodeResult}
              decoderActive={decoderActive}
              cameraMode={cameraMode}
              onCameraModeChange={setCameraMode}
              clickErrorType={clickErrorType}
              onClickErrorTypeChange={setClickErrorType}
              onToggleQubit={handleToggleQubit}
              onInjectNoise={handleInjectNoise}
              onRunDecoder={() => setDecoderActive(true)}
              onClearLattice={handleClearLattice}
              motionPaused={motionPaused}
              onToggleMotionPaused={() => setMotionPaused((prev) => !prev)}
              cameraResetToken={cameraResetToken}
              dict={dict.tab01}
              loadingLabel={dict.loadingModule}
            />
          )}

          {activeTab === "tab02" && (
            <Tab02ThresholdLab
              focusP={physicalErrorRate}
              onFocusPChange={setPhysicalErrorRate}
              dict={dict.tab02}
            />
          )}

          {activeTab === "tab03" && (
            <Tab03CryostatLab
              physicalQubits={physicalQubits}
              onPhysicalQubitsChange={setPhysicalQubits}
              codeDistance={distance}
              onCodeDistanceChange={setDistance}
              readoutMux={readoutMux}
              onReadoutMuxChange={setReadoutMux}
              cryoArchitecture={cryoArchitecture}
              onCryoArchitectureChange={setCryoArchitecture}
              dict={dict.tab03}
            />
          )}

          {activeTab === "tab04" && (
            <Tab04StimExportLab
              distance={distance}
              onDistanceChange={setDistance}
              physicalErrorRate={physicalErrorRate}
              onPhysicalErrorRateChange={setPhysicalErrorRate}
              decodeResult={decodeResult}
              cryoBudget={cryoBudget}
              dict={dict.tab04}
            />
          )}
        </Suspense>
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
    </>
  );
};

export default App;
