import type { QuantumActivityPhaseId } from './quantumActivityDirector';

export type GuidedTourStopId =
  | 'cryo-probe'
  | 'qec-emitter'
  | 'dilution-stages'
  | 'chandelier';

export interface TourOrbitPose {
  readonly theta: number;
  readonly phi: number;
  readonly radius: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly targetZ: number;
}

export interface GuidedTourStopSpec {
  readonly id: GuidedTourStopId;
  readonly order: 1 | 2 | 3 | 4;
  readonly durationSec: number;
  readonly linkedPhase: QuantumActivityPhaseId;
  readonly accentHex: string;
  readonly startOrbit: TourOrbitPose;
  readonly endOrbit: TourOrbitPose;
}

export interface GuidedTourState {
  readonly active: boolean;
  readonly stopIndex: number;
  readonly stopElapsedSec: number;
  readonly completedLoops: number;
}

export const MAX_TOUR_DT = 0.05;

/**
 * 4-Stop Guided Cinematic Camera Tour across the 15 mK Quantum Cryostat & QEC Hardware:
 * 1. Cryo Microwave Probe & RF Gimbal (articulated gold-copper readout arm aiming at X/Z ancilla)
 * 2. Surface-Code Error-Correction Emitter (orbiting flux-pulse pods healing Pauli X/Z faults + bus shuttles)
 * 3. 5-Stage Dilution Thermal Cascade (50K -> 4K -> 800mK -> 100mK -> 15mK gold plates & He-3 frost)
 * 4. Full 15 mK Dilution Chandelier (complete hardware ensemble + emerald logical lock crown)
 *
 * Every stop stays strictly inside the open radiation-shield sector [-0.74, +2.20] rad,
 * and the sub-plate QEC emitter macro clears underneath the 15 mK MXC flange (y = 1.50 at r = 1.98).
 */
export const GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  {
    id: 'cryo-probe',
    order: 1,
    durationSec: 6.5,
    linkedPhase: 'microwave-pulse',
    accentHex: '#8b7cf6',
    startOrbit: {
      theta: 0.24,
      phi: 1.14,
      radius: 7.45,
      targetX: 1.65,
      targetY: 0.72,
      targetZ: 0.12,
    },
    endOrbit: {
      theta: 0.56,
      phi: 1.10,
      radius: 6.95,
      targetX: 1.50,
      targetY: 0.68,
      targetZ: 0.14,
    },
  },
  {
    id: 'qec-emitter',
    order: 2,
    durationSec: 6.5,
    linkedPhase: 'mwpm-decode',
    accentHex: '#f59e0b',
    startOrbit: {
      theta: 0.22,
      phi: 1.12,
      radius: 5.75,
      targetX: 0.0,
      targetY: 0.24,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: 0.68,
      phi: 1.08,
      radius: 5.30,
      targetX: 0.0,
      targetY: 0.24,
      targetZ: 0.0,
    },
  },
  {
    id: 'dilution-stages',
    order: 3,
    durationSec: 6.5,
    linkedPhase: 'cryo-cool',
    accentHex: '#38bdf8',
    startOrbit: {
      theta: -0.46,
      phi: 1.24,
      radius: 9.8,
      targetX: 0.0,
      targetY: 2.85,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: 0.14,
      phi: 1.18,
      radius: 9.2,
      targetX: 0.0,
      targetY: 2.45,
      targetZ: 0.0,
    },
  },
  {
    id: 'chandelier',
    order: 4,
    durationSec: 6.5,
    linkedPhase: 'logical-lock',
    accentHex: '#10b981',
    startOrbit: {
      theta: 0.36,
      phi: 1.16,
      radius: 13.8,
      targetX: 0.0,
      targetY: 2.15,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: 0.78,
      phi: 1.12,
      radius: 13.0,
      targetX: 0.0,
      targetY: 2.02,
      targetZ: 0.0,
    },
  },
] as const;

export function smoothstep01(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
}

export function normalizeTourStopIndex(index: number): number {
  const count = GUIDED_TOUR_STOPS.length;
  if (!Number.isFinite(index)) return 0;
  const floored = Math.floor(index);
  return ((floored % count) + count) % count;
}

export function getGuidedTourStopSpec(stopIndex: number): GuidedTourStopSpec {
  return GUIDED_TOUR_STOPS[normalizeTourStopIndex(stopIndex)];
}

export function createInitialGuidedTourState(): GuidedTourState {
  return {
    active: false,
    stopIndex: 0,
    stopElapsedSec: 0,
    completedLoops: 0,
  };
}

export function startGuidedTour(
  state: GuidedTourState,
  startIndex = 0,
): GuidedTourState {
  return {
    active: true,
    stopIndex: normalizeTourStopIndex(startIndex),
    stopElapsedSec: 0,
    completedLoops: state.completedLoops,
  };
}

export function stopGuidedTour(state: GuidedTourState): GuidedTourState {
  return {
    ...state,
    active: false,
  };
}

export function jumpGuidedTourStop(
  state: GuidedTourState,
  stopIndex: number,
): GuidedTourState {
  return {
    active: true,
    stopIndex: normalizeTourStopIndex(stopIndex),
    stopElapsedSec: 0,
    completedLoops: state.completedLoops,
  };
}

export function advanceGuidedTourState(
  state: GuidedTourState,
  rawDtSec: number,
  paused = false,
): { readonly state: GuidedTourState; readonly stopChanged: boolean } {
  if (!state.active || paused || !Number.isFinite(rawDtSec) || rawDtSec <= 0) {
    return { state, stopChanged: false };
  }

  const dt = Math.min(MAX_TOUR_DT, rawDtSec);
  const spec = getGuidedTourStopSpec(state.stopIndex);
  const nextElapsed = state.stopElapsedSec + dt;

  if (nextElapsed >= spec.durationSec) {
    const nextIdx = normalizeTourStopIndex(state.stopIndex + 1);
    const wrapped = nextIdx === 0;
    return {
      state: {
        active: true,
        stopIndex: nextIdx,
        stopElapsedSec: nextElapsed - spec.durationSec,
        completedLoops: wrapped ? state.completedLoops + 1 : state.completedLoops,
      },
      stopChanged: true,
    };
  }

  return {
    state: {
      ...state,
      stopElapsedSec: nextElapsed,
    },
    stopChanged: false,
  };
}

export function evaluateGuidedTourCamera(
  state: GuidedTourState,
  distance = 5,
): TourOrbitPose {
  const spec = getGuidedTourStopSpec(state.stopIndex);
  const progress = smoothstep01(state.stopElapsedSec / spec.durationSec);
  const dScale =
    spec.id === 'qec-emitter'
      ? distance >= 9
        ? 1.07
        : distance === 7
          ? 1.03
          : 1.0
      : 1.0;

  const lerp = (a: number, b: number): number => a + (b - a) * progress;

  return {
    theta: lerp(spec.startOrbit.theta, spec.endOrbit.theta),
    phi: lerp(spec.startOrbit.phi, spec.endOrbit.phi),
    radius: lerp(spec.startOrbit.radius, spec.endOrbit.radius) * dScale,
    targetX: lerp(spec.startOrbit.targetX, spec.endOrbit.targetX),
    targetY: lerp(spec.startOrbit.targetY, spec.endOrbit.targetY),
    targetZ: lerp(spec.startOrbit.targetZ, spec.endOrbit.targetZ),
  };
}
