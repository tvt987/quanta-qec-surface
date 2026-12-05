import React, { useMemo, useState } from 'react';
import {
  SUPPORTED_DISTANCES,
  analyticLogicalErrorRate,
  computePhysicalLogicalOverhead,
  computeTransmonDecoherenceFidelity,
  runMonteCarloBatch,
  type CodeDistance,
  type DecodeLatticeResult,
} from '../engine/qecEngine';
import {
  computeCryoThermalBudget,
  type CryoArchitecture,
  type CryoThermalBudgetResult,
} from '../engine/cryoEngine';
import type { Dictionary } from '../i18n/translations';
import Tab02ThresholdLab from './Tab02ThresholdLab';
import Tab03CryostatLab from './Tab03CryostatLab';
import Tab04StimExportLab from './Tab04StimExportLab';

export type WorkbenchModuleId = 'threshold' | 'cryo' | 'montecarlo' | 'stim';

interface Props {
  activeModule: WorkbenchModuleId;
  onModuleChange: (m: WorkbenchModuleId) => void;
  distance: CodeDistance;
  onDistanceChange: (d: CodeDistance) => void;
  physicalErrorRate: number;
  onPhysicalErrorRateChange: (p: number) => void;
  decodeResult: DecodeLatticeResult;
  physicalQubits: number;
  onPhysicalQubitsChange: (n: number) => void;
  readoutMux: 4 | 8 | 16;
  onReadoutMuxChange: (m: 4 | 8 | 16) => void;
  cryoArchitecture: CryoArchitecture;
  onCryoArchitectureChange: (a: CryoArchitecture) => void;
  cryoBudget: CryoThermalBudgetResult;
  t1Us: number;
  onT1UsChange: (v: number) => void;
  t2Us: number;
  onT2UsChange: (v: number) => void;
  cycleNs: number;
  onCycleNsChange: (v: number) => void;
  onLoadReplaySeed: (seed: number, d: CodeDistance, p: number) => void;
  dict: Dictionary;
}

const DeepWorkbench: React.FC<Props> = ({
  activeModule,
  onModuleChange,
  distance,
  onDistanceChange,
  physicalErrorRate,
  onPhysicalErrorRateChange,
  decodeResult,
  physicalQubits,
  onPhysicalQubitsChange,
  readoutMux,
  onReadoutMuxChange,
  cryoArchitecture,
  onCryoArchitectureChange,
  cryoBudget,
  t1Us,
  onT1UsChange,
  t2Us,
  onT2UsChange,
  cycleNs,
  onCycleNsChange,
  onLoadReplaySeed,
  dict,
}) => {
  const [mcBaseSeed, setMcBaseSeed] = useState<number>(1000);
  const wb = dict.workbench;

  const decoh = useMemo(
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

  const overheadRows = useMemo(
    () => SUPPORTED_DISTANCES.map((d) => computePhysicalLogicalOverhead(d, 100)),
    [],
  );

  const mcBatch = useMemo(
    () =>
      runMonteCarloBatch({
        distance,
        physicalErrorRate,
        baseSeed: mcBaseSeed,
        shots: 32,
      }),
    [distance, physicalErrorRate, mcBaseSeed],
  );

  const compareRows = useMemo(() => {
    const pickD: readonly CodeDistance[] = [3, 5, 7, 9];
    return pickD.map((d) => {
      const ov = computePhysicalLogicalOverhead(d, 100);
      const pL = analyticLogicalErrorRate(physicalErrorRate, d);
      const cryo100L = computeCryoThermalBudget({
        physicalQubits: Math.min(10000, Math.max(100, ov.totalPhysicalQubits)),
        codeDistance: d,
        readoutMux,
        cryoArchitecture,
      });
      return {
        distance: d,
        physPerLogical: ov.physicalQubitsPerLogical,
        totalPhys100L: ov.totalPhysicalQubits,
        pL,
        lifetime: pL > 0 ? 1 / pL : 0,
        cryoModules: cryo100L.cryostatModulesRequired,
      };
    });
  }, [physicalErrorRate, readoutMux, cryoArchitecture]);

  const moduleTabs: ReadonlyArray<{ id: WorkbenchModuleId; label: string }> = [
    { id: 'threshold', label: wb.tabThreshold },
    { id: 'cryo', label: wb.tabCryo },
    { id: 'montecarlo', label: wb.tabMonteCarlo },
    { id: 'stim', label: wb.tabStim },
  ];

  return (
    <section className="workbench-section" aria-label={wb.sectionTitle}>
      <div className="workbench-head">
        <div>
          <h2 className="workbench-title">{wb.sectionTitle}</h2>
          <p className="workbench-subtitle">{wb.sectionSubtitle}</p>
        </div>

        <nav className="wb-tab-strip" role="tablist" aria-label="Deep Engineering Modules">
          {moduleTabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={activeModule === t.id}
              className={`wb-tab-btn ${activeModule === t.id ? 'active' : ''}`}
              onClick={() => onModuleChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {activeModule === 'threshold' && (
        <div className="wb-stack">
          <Tab02ThresholdLab
            focusP={physicalErrorRate}
            onFocusPChange={onPhysicalErrorRateChange}
            dict={dict.tab02}
          />

          {/* T1/T2 Superconducting Transmon Decoherence Fidelity & Overhead Panel */}
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">{wb.decohTitle}</h3>
                <p className="panel-subtitle">{wb.decohSubtitle}</p>
              </div>
              <span className="pill pill-gold">
                T_MXC = {cryoBudget.equilibriumMxcTempMk.toFixed(1)} mK
              </span>
            </div>

            <div className="controls-grid" style={{ marginTop: 0, marginBottom: 14 }}>
              <div className="control-box">
                <div className="control-label">
                  <span>{wb.t1Label}</span>
                  <span className="control-val">{t1Us} us</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={40}
                  max={300}
                  step={5}
                  value={t1Us}
                  onChange={(e) => onT1UsChange(Number(e.target.value))}
                  aria-label={wb.t1Label}
                />
              </div>

              <div className="control-box">
                <div className="control-label">
                  <span>{wb.t2Label}</span>
                  <span className="control-val">{decoh.t2EffectiveUs.toFixed(0)} us</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={20}
                  max={240}
                  step={5}
                  value={t2Us}
                  onChange={(e) => onT2UsChange(Number(e.target.value))}
                  aria-label={wb.t2Label}
                />
              </div>

              <div className="control-box">
                <div className="control-label">
                  <span>{wb.cycleLabel}</span>
                  <span className="control-val">{cycleNs} ns</span>
                </div>
                <input
                  type="range"
                  className="range-slider"
                  min={500}
                  max={1600}
                  step={50}
                  value={cycleNs}
                  onChange={(e) => onCycleNsChange(Number(e.target.value))}
                  aria-label={wb.cycleLabel}
                />
              </div>
            </div>

            <div className="metric-grid-4">
              <div className="metric-card">
                <div className="metric-label">{wb.avgFidelity}</div>
                <div className="metric-value text-gold">
                  {(decoh.averageFidelity * 100).toFixed(3)}%
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.procFidelity}</div>
                <div className="metric-value text-emerald">
                  {(decoh.processFidelity * 100).toFixed(3)}%
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.cycleError}</div>
                <div className="metric-value text-violet">
                  {(decoh.effectivePhysicalErrorRate * 100).toFixed(3)}%
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.overheadTitle}</div>
                <div className="metric-value text-cyan">
                  {2 * distance * distance - 1} : 1
                </div>
              </div>
            </div>

            <div className="table-wrap scroll-contain">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{wb.colDist}</th>
                    <th>DATA (d^2)</th>
                    <th>ANCILLA (d^2-1)</th>
                    <th>{wb.colOverhead}</th>
                    <th>t = (d-1)/2</th>
                    <th>100 LOGICAL PHYS</th>
                  </tr>
                </thead>
                <tbody>
                  {overheadRows.map((row) => (
                    <tr key={row.distance}>
                      <td className="text-gold">[[{row.dataQubitsPerLogical}, 1, {row.distance}]]</td>
                      <td>{row.dataQubitsPerLogical}</td>
                      <td>{row.ancillaQubitsPerLogical}</td>
                      <td className="text-cyan">{row.physicalQubitsPerLogical}</td>
                      <td className="text-emerald">{row.correctableWeightT}</td>
                      <td>{row.totalPhysicalQubits.toLocaleString()} Q</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeModule === 'cryo' && (
        <div className="wb-stack">
          {/* 5-Stage Gold Dilution Chandelier Thermal Cascade (50K -> 4K -> 800mK -> 100mK -> 15mK) */}
          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">{wb.fiveStageTitle}</h3>
              <span className="pill pill-gold">BLUEFORS XLD-CLASS 5-STAGE</span>
            </div>
            <div className="five-stage-grid">
              {cryoBudget.fiveStageCascade.map((st) => {
                const barW = Math.min(100, st.utilizationPct);
                const barCol =
                  st.status === 'NOMINAL'
                    ? '#10b981'
                    : st.status === 'WARNING'
                      ? '#f59e0b'
                      : '#f43f5e';
                return (
                  <div key={st.stage} className="stage-mini-card">
                    <div className="stage-mini-head">
                      <span className="mono text-gold" style={{ fontWeight: 700 }}>
                        {st.stage}
                      </span>
                      <span className="mono" style={{ fontSize: '0.72rem' }}>
                        {st.utilizationPct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="progress-track">
                      <div className="progress-fill" style={{ width: `${barW}%`, background: barCol }} />
                    </div>
                    <div className="mono stage-mini-meta">
                      <span>{st.heatLoadUw.toLocaleString()} uW</span>
                      <span>/ {st.coolingCapacityUw.toLocaleString()} uW</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <Tab03CryostatLab
            physicalQubits={physicalQubits}
            onPhysicalQubitsChange={onPhysicalQubitsChange}
            codeDistance={distance}
            onCodeDistanceChange={onDistanceChange}
            readoutMux={readoutMux}
            onReadoutMuxChange={onReadoutMuxChange}
            cryoArchitecture={cryoArchitecture}
            onCryoArchitectureChange={onCryoArchitectureChange}
            dict={dict.tab03}
          />
        </div>
      )}

      {activeModule === 'montecarlo' && (
        <div className="split-grid">
          <div className="panel">
            <div className="panel-header">
              <div>
                <h3 className="panel-title">{wb.mcTitle}</h3>
                <p className="panel-subtitle">{wb.mcSubtitle}</p>
              </div>
              <button
                type="button"
                className="btn btn-gold"
                onClick={() => setMcBaseSeed((prev) => prev + 32)}
              >
                {wb.mcRunBtn}
              </button>
            </div>

            <div className="metric-grid-4">
              <div className="metric-card">
                <div className="metric-label">{wb.mcFailures}</div>
                <div className="metric-value text-magenta">
                  {mcBatch.logicalFailures} / {mcBatch.shots}
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.mcSuccessRate}</div>
                <div className="metric-value text-emerald">
                  {(mcBatch.logicalSuccessRate * 100).toFixed(1)}%
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.mcMeanDefects}</div>
                <div className="metric-value text-gold">
                  {mcBatch.meanSyndromeDefects.toFixed(2)}
                </div>
              </div>
              <div className="metric-card">
                <div className="metric-label">{wb.mcMeanWeight}</div>
                <div className="metric-value text-cyan">
                  {mcBatch.meanMatchingWeight.toFixed(2)}
                </div>
              </div>
            </div>

            <div className="table-wrap scroll-contain">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SEED</th>
                    <th>X / Z</th>
                    <th>DEFECTS</th>
                    <th>WT</th>
                    <th>VERDICT</th>
                    <th>ACTION</th>
                  </tr>
                </thead>
                <tbody>
                  {mcBatch.sampleShots.map((sh) => (
                    <tr key={sh.seed}>
                      <td className="text-gold">#{sh.seed}</td>
                      <td>
                        {sh.injectedXCount}X / {sh.injectedZCount}Z
                      </td>
                      <td>{sh.syndromeDefects}</td>
                      <td className="text-cyan">{sh.totalMwpmWeight}</td>
                      <td className={sh.logicalSuccess ? 'text-emerald' : 'text-magenta'}>
                        {sh.logicalSuccess ? 'PASS' : 'FAIL'}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="seg-btn"
                          onClick={() => onLoadReplaySeed(sh.seed, distance, physicalErrorRate)}
                        >
                          {wb.mcLoadShot}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="panel">
            <div className="panel-header">
              <h3 className="panel-title">{wb.compareTitle}</h3>
              <span className="pill pill-violet">p = {(physicalErrorRate * 100).toFixed(2)}%</span>
            </div>

            <div className="table-wrap scroll-contain">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>{wb.colDist}</th>
                    <th>{wb.colOverhead}</th>
                    <th>{wb.colPL}</th>
                    <th>{wb.colLifetime}</th>
                    <th>{wb.colCryoMods}</th>
                  </tr>
                </thead>
                <tbody>
                  {compareRows.map((row) => (
                    <tr key={row.distance}>
                      <td className="text-gold">d = {row.distance}</td>
                      <td>{row.physPerLogical}</td>
                      <td className="text-cyan">
                        {row.pL >= 0.01 ? row.pL.toFixed(4) : row.pL.toExponential(2)}
                      </td>
                      <td className="text-emerald">
                        {row.lifetime >= 1e6
                          ? row.lifetime.toExponential(1)
                          : Math.round(row.lifetime).toLocaleString()}
                      </td>
                      <td className="text-violet">{row.cryoModules}x XLD</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {activeModule === 'stim' && (
        <div className="wb-stack">
          <div className="panel-header" style={{ marginBottom: 4 }}>
            <span className="mono text-gold" style={{ fontSize: '0.76rem' }}>
              A4 FAULT-TOLERANT ARCHITECTURE DOSSIER
            </span>
            <button
              type="button"
              className="btn btn-gold"
              onClick={() => {
                if (typeof window !== 'undefined' && typeof window.print === 'function') {
                  window.print();
                }
              }}
            >
              {wb.printDossier}
            </button>
          </div>
          <Tab04StimExportLab
            distance={distance}
            onDistanceChange={onDistanceChange}
            physicalErrorRate={physicalErrorRate}
            onPhysicalErrorRateChange={onPhysicalErrorRateChange}
            decodeResult={decodeResult}
            cryoBudget={cryoBudget}
            dict={dict.tab04}
          />
        </div>
      )}
    </section>
  );
};

export default DeepWorkbench;
