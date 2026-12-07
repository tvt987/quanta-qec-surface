export type QuantumActivityPhaseId =
  | 'cryo-cool'
  | 'microwave-pulse'
  | 'mwpm-decode'
  | 'logical-lock';

export type ProbeArmMode =
  | 'thermal-calibrate'
  | 'ancilla-readout'
  | 'syndrome-sweep'
  | 'harmonic-verify';

export type FluxEmitterMode =
  | 'cryo-standby'
  | 'rf-lock-track'
  | 'fault-heal-fire'
  | 'equilibrium-lock';

export type ConsoleAlertLevel = 0 | 1 | 2 | 3;

export interface QuantumActivityPhaseSpec {
  readonly id: QuantumActivityPhaseId;
  readonly order: 1 | 2 | 3 | 4;
  readonly durationSec: number;
  readonly accentHex: string;
  readonly tempMk: number;
  readonly pulseGhz: number;
  readonly syndromeState: 'NOMINAL' | 'DRIVING' | 'DECODING' | 'LOCKED';
  readonly probeMode: ProbeArmMode;
  readonly emitterMode: FluxEmitterMode;
  readonly consoleAlertLevel: ConsoleAlertLevel;
}

export const QUANTUM_ACTIVITY_PHASES: readonly QuantumActivityPhaseSpec[] = [
  {
    id: 'cryo-cool',
    order: 1,
    durationSec: 7.5,
    accentHex: '#38bdf8',
    tempMk: 15.0,
    pulseGhz: 4.82,
    syndromeState: 'NOMINAL',
    probeMode: 'thermal-calibrate',
    emitterMode: 'cryo-standby',
    consoleAlertLevel: 0,
  },
  {
    id: 'microwave-pulse',
    order: 2,
    durationSec: 7.5,
    accentHex: '#8b7cf6',
    tempMk: 15.3,
    pulseGhz: 5.24,
    syndromeState: 'DRIVING',
    probeMode: 'ancilla-readout',
    emitterMode: 'rf-lock-track',
    consoleAlertLevel: 1,
  },
  {
    id: 'mwpm-decode',
    order: 3,
    durationSec: 7.5,
    accentHex: '#f59e0b',
    tempMk: 15.6,
    pulseGhz: 5.18,
    syndromeState: 'DECODING',
    probeMode: 'syndrome-sweep',
    emitterMode: 'fault-heal-fire',
    consoleAlertLevel: 2,
  },
  {
    id: 'logical-lock',
    order: 4,
    durationSec: 7.5,
    accentHex: '#10b981',
    tempMk: 15.0,
    pulseGhz: 5.0,
    syndromeState: 'LOCKED',
    probeMode: 'harmonic-verify',
    emitterMode: 'equilibrium-lock',
    consoleAlertLevel: 3,
  },
] as const;

export const MAX_DIRECTOR_DT = 0.05;

export interface QuantumDirectorState {
  readonly phaseId: QuantumActivityPhaseId;
  readonly phaseElapsedSec: number;
  readonly autoCycle: boolean;
  readonly cycleCount: number;
}

export interface QuantumChoreographyFrame {
  readonly phaseId: QuantumActivityPhaseId;
  readonly phaseIndex: number;
  readonly phaseProgress: number;
  readonly autoCycle: boolean;
  readonly cryoFrostIntensity: number;
  readonly microwavePulseIntensity: number;
  readonly probeReadoutIntensity: number;
  readonly fluxBeamIntensity: number;
  readonly busShuttleSpeed: number;
  readonly laserReadoutIntensity: number;
  readonly syndromeArcIntensity: number;
  readonly anomalyFlashIntensity: number;
  readonly logicalLockIntensity: number;
  readonly probeMode: ProbeArmMode;
  readonly emitterMode: FluxEmitterMode;
  readonly consoleAlertLevel: ConsoleAlertLevel;
  readonly tempMk: number;
  readonly pulseGhz: number;
  readonly syndromeState: QuantumActivityPhaseSpec['syndromeState'];
}

export function getQuantumPhaseIndex(phaseId: QuantumActivityPhaseId): number {
  const idx = QUANTUM_ACTIVITY_PHASES.findIndex((p) => p.id === phaseId);
  return idx >= 0 ? idx : 0;
}

export function getQuantumPhaseSpec(phaseId: QuantumActivityPhaseId): QuantumActivityPhaseSpec {
  return QUANTUM_ACTIVITY_PHASES[getQuantumPhaseIndex(phaseId)];
}

export function getNextQuantumPhase(
  phaseId: QuantumActivityPhaseId,
  step: 1 | -1 = 1,
): QuantumActivityPhaseId {
  const idx = getQuantumPhaseIndex(phaseId);
  const count = QUANTUM_ACTIVITY_PHASES.length;
  const nextIdx = (((idx + step) % count) + count) % count;
  return QUANTUM_ACTIVITY_PHASES[nextIdx].id;
}

export function createInitialDirectorState(
  phaseId: QuantumActivityPhaseId = 'cryo-cool',
  autoCycle = true,
): QuantumDirectorState {
  return {
    phaseId,
    phaseElapsedSec: 0,
    autoCycle,
    cycleCount: 0,
  };
}

export function selectDirectorPhase(
  state: QuantumDirectorState,
  phaseId: QuantumActivityPhaseId,
  options: { readonly keepAutoCycle?: boolean } = {},
): QuantumDirectorState {
  return {
    phaseId,
    phaseElapsedSec: 0,
    autoCycle: options.keepAutoCycle === true ? state.autoCycle : false,
    cycleCount: state.cycleCount,
  };
}

export function toggleDirectorAutoCycle(state: QuantumDirectorState): QuantumDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function stepDirectorPhase(
  state: QuantumDirectorState,
  delta: 1 | -1,
): QuantumDirectorState {
  const nextId = getNextQuantumPhase(state.phaseId, delta);
  const wrappedForward =
    delta === 1 &&
    state.phaseId === QUANTUM_ACTIVITY_PHASES[QUANTUM_ACTIVITY_PHASES.length - 1].id;
  return {
    ...state,
    phaseId: nextId,
    phaseElapsedSec: 0,
    cycleCount: wrappedForward ? state.cycleCount + 1 : state.cycleCount,
  };
}

export function advanceDirectorState(
  state: QuantumDirectorState,
  rawDtSec: number,
  paused = false,
): QuantumDirectorState {
  if (paused || !Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return state;
  }
  const dt = Math.min(MAX_DIRECTOR_DT, rawDtSec);
  const spec = getQuantumPhaseSpec(state.phaseId);
  const nextElapsed = state.phaseElapsedSec + dt;

  if (!state.autoCycle) {
    return {
      ...state,
      phaseElapsedSec: nextElapsed % spec.durationSec,
    };
  }

  if (nextElapsed >= spec.durationSec) {
    const nextId = getNextQuantumPhase(state.phaseId, 1);
    const wrapped = nextId === QUANTUM_ACTIVITY_PHASES[0].id;
    return {
      ...state,
      phaseId: nextId,
      phaseElapsedSec: nextElapsed - spec.durationSec,
      cycleCount: wrapped ? state.cycleCount + 1 : state.cycleCount,
    };
  }

  return {
    ...state,
    phaseElapsedSec: nextElapsed,
  };
}

export function evaluateQuantumChoreography(
  state: QuantumDirectorState,
  simTime: number,
): QuantumChoreographyFrame {
  const phaseIndex = getQuantumPhaseIndex(state.phaseId);
  const spec = QUANTUM_ACTIVITY_PHASES[phaseIndex];
  const safeTime = Number.isFinite(simTime) ? simTime : 0;
  const phaseProgress = Math.max(0, Math.min(1, state.phaseElapsedSec / spec.durationSec));
  const wave = 0.5 + 0.5 * Math.sin(safeTime * 2.4);

  let cryoFrostIntensity = 0.34;
  let microwavePulseIntensity = 0.24;
  let probeReadoutIntensity = 0.52;
  let fluxBeamIntensity = 0.48;
  let busShuttleSpeed = 0.45;
  let laserReadoutIntensity = 0.44;
  let syndromeArcIntensity = 0.16;
  let anomalyFlashIntensity = 0.08;
  let logicalLockIntensity = 0.08;

  if (state.phaseId === 'cryo-cool') {
    cryoFrostIntensity = 0.96;
    microwavePulseIntensity = 0.28;
    probeReadoutIntensity = 0.58;
    fluxBeamIntensity = 0.54;
    busShuttleSpeed = 0.48;
    laserReadoutIntensity = 0.46;
    syndromeArcIntensity = 0.22;
    anomalyFlashIntensity = 0.18;
    logicalLockIntensity = 0.12;
  } else if (state.phaseId === 'microwave-pulse') {
    cryoFrostIntensity = 0.42;
    microwavePulseIntensity = 1.0;
    probeReadoutIntensity = 1.0;
    fluxBeamIntensity = 0.78;
    busShuttleSpeed = 0.92;
    laserReadoutIntensity = 0.92;
    syndromeArcIntensity = 0.46;
    anomalyFlashIntensity = 0.48;
    logicalLockIntensity = 0.16;
  } else if (state.phaseId === 'mwpm-decode') {
    cryoFrostIntensity = 0.28;
    microwavePulseIntensity = 0.62;
    probeReadoutIntensity = 0.88;
    fluxBeamIntensity = 1.0;
    busShuttleSpeed = 1.0;
    laserReadoutIntensity = 1.0;
    syndromeArcIntensity = 1.0;
    anomalyFlashIntensity = 0.96;
    logicalLockIntensity = 0.34;
  } else {
    // 'logical-lock'
    cryoFrostIntensity = 0.36;
    microwavePulseIntensity = 0.36;
    probeReadoutIntensity = 0.68;
    fluxBeamIntensity = 0.64;
    busShuttleSpeed = 0.62;
    laserReadoutIntensity = 0.78;
    syndromeArcIntensity = 0.58;
    anomalyFlashIntensity = 0.0;
    logicalLockIntensity = 1.0;
  }

  const liveTemp = Number((spec.tempMk + (wave - 0.5) * 0.08).toFixed(2));
  const liveGhz = Number((spec.pulseGhz + (wave - 0.5) * 0.03).toFixed(2));

  return {
    phaseId: state.phaseId,
    phaseIndex,
    phaseProgress,
    autoCycle: state.autoCycle,
    cryoFrostIntensity,
    microwavePulseIntensity,
    probeReadoutIntensity,
    fluxBeamIntensity,
    busShuttleSpeed,
    laserReadoutIntensity,
    syndromeArcIntensity,
    anomalyFlashIntensity,
    logicalLockIntensity,
    probeMode: spec.probeMode,
    emitterMode: spec.emitterMode,
    consoleAlertLevel: spec.consoleAlertLevel,
    tempMk: liveTemp,
    pulseGhz: liveGhz,
    syndromeState: spec.syndromeState,
  };
}
