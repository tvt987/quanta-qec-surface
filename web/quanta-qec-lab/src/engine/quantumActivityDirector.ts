export type QuantumActivityPhaseId =
  | 'cryo-cool'
  | 'microwave-pulse'
  | 'mwpm-decode'
  | 'logical-lock';

export type PhysicistGestureMode =
  | 'inspect-temp'
  | 'calibrate-pulse'
  | 'decode-verify'
  | 'celebrate-lock';

export type PhysicistLookTarget =
  | 'console'
  | 'chandelier-upper'
  | 'qpu-chip'
  | 'crown-halo';

export type ConsoleAlertLevel = 0 | 1 | 2 | 3;

export interface QuantumActivityPhaseSpec {
  readonly id: QuantumActivityPhaseId;
  readonly order: 1 | 2 | 3 | 4;
  readonly durationSec: number;
  readonly accentHex: string;
  readonly tempMk: number;
  readonly pulseGhz: number;
  readonly syndromeState: 'NOMINAL' | 'DRIVING' | 'DECODING' | 'LOCKED';
  readonly gesture: PhysicistGestureMode;
  readonly lookTarget: PhysicistLookTarget;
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
    gesture: 'inspect-temp',
    lookTarget: 'console',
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
    gesture: 'calibrate-pulse',
    lookTarget: 'chandelier-upper',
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
    gesture: 'decode-verify',
    lookTarget: 'qpu-chip',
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
    gesture: 'celebrate-lock',
    lookTarget: 'crown-halo',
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
  readonly laserReadoutIntensity: number;
  readonly syndromeArcIntensity: number;
  readonly anomalyFlashIntensity: number;
  readonly logicalLockIntensity: number;
  readonly wandBeamIntensity: number;
  readonly physicistGesture: PhysicistGestureMode;
  readonly physicistLookTarget: PhysicistLookTarget;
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
  const nextIdx = ((idx + step) % count + count) % count;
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
    delta === 1 && state.phaseId === QUANTUM_ACTIVITY_PHASES[QUANTUM_ACTIVITY_PHASES.length - 1].id;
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
  let laserReadoutIntensity = 0.44;
  let syndromeArcIntensity = 0.16;
  let anomalyFlashIntensity = 0.04;
  let logicalLockIntensity = 0.08;
  let wandBeamIntensity = 0.25;

  if (state.phaseId === 'cryo-cool') {
    cryoFrostIntensity = 0.96;
    microwavePulseIntensity = 0.22;
    laserReadoutIntensity = 0.38;
    syndromeArcIntensity = 0.14;
    anomalyFlashIntensity = 0.04;
    logicalLockIntensity = 0.12;
    wandBeamIntensity = 0.34;
  } else if (state.phaseId === 'microwave-pulse') {
    cryoFrostIntensity = 0.42;
    microwavePulseIntensity = 1.0;
    laserReadoutIntensity = 0.92;
    syndromeArcIntensity = 0.38;
    anomalyFlashIntensity = 0.32;
    logicalLockIntensity = 0.14;
    wandBeamIntensity = 0.95;
  } else if (state.phaseId === 'mwpm-decode') {
    cryoFrostIntensity = 0.28;
    microwavePulseIntensity = 0.52;
    laserReadoutIntensity = 1.0;
    syndromeArcIntensity = 1.0;
    anomalyFlashIntensity = 0.96;
    logicalLockIntensity = 0.32;
    wandBeamIntensity = 0.88;
  } else {
    // 'logical-lock'
    cryoFrostIntensity = 0.36;
    microwavePulseIntensity = 0.34;
    laserReadoutIntensity = 0.78;
    syndromeArcIntensity = 0.56;
    anomalyFlashIntensity = 0.0;
    logicalLockIntensity = 1.0;
    wandBeamIntensity = 0.62;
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
    laserReadoutIntensity,
    syndromeArcIntensity,
    anomalyFlashIntensity,
    logicalLockIntensity,
    wandBeamIntensity,
    physicistGesture: spec.gesture,
    physicistLookTarget: spec.lookTarget,
    consoleAlertLevel: spec.consoleAlertLevel,
    tempMk: liveTemp,
    pulseGhz: liveGhz,
    syndromeState: spec.syndromeState,
  };
}
