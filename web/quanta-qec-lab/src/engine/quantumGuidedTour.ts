import type { QuantumActivityPhaseId } from './quantumActivityDirector';

export type GuidedTourStopId =
  | 'chandelier'
  | 'physicist-desk'
  | 'qubit-lattice'
  | 'mwpm-core';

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
 * 4-Stop Guided Cinematic Camera Tour across the 15mK Quantum Laboratory:
 * 1. Gold Dilution Refrigerator Chandelier (50K -> 15mK 5-stage thermal cascade)
 * 2. Quantum Cryo Physicist & Control Desk (open smiling 3/4 portrait + glowing 15mK OLED desk)
 * 3. 15mK Surface Code Qubit Lattice (unobstructed sub-plate sapphire transmon macro)
 * 4. MWPM Error-Correction Core (glowing emerald/amber recovery arcs & logical lock crown)
 *
 * Every stop stays strictly inside the open radiation-shield sector [-0.75, +2.26] rad
 * and clears the 15mK MXC plate bottom (y = 1.52 at r = 1.98) for unobstructed framing.
 */
export const GUIDED_TOUR_STOPS: readonly GuidedTourStopSpec[] = [
  {
    id: 'chandelier',
    order: 1,
    durationSec: 6.5,
    linkedPhase: 'cryo-cool',
    accentHex: '#e5b95c',
    startOrbit: {
      theta: 0.38,
      phi: 1.18,
      radius: 13.4,
      targetX: 0.0,
      targetY: 2.48,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: 0.78,
      phi: 1.14,
      radius: 12.6,
      targetX: 0.0,
      targetY: 2.32,
      targetZ: 0.0,
    },
  },
  {
    id: 'physicist-desk',
    order: 2,
    durationSec: 6.5,
    linkedPhase: 'microwave-pulse',
    accentHex: '#8b7cf6',
    startOrbit: {
      theta: -0.22,
      phi: 1.24,
      radius: 6.75,
      targetX: 3.92,
      targetY: 1.18,
      targetZ: -0.08,
    },
    endOrbit: {
      theta: 0.14,
      phi: 1.20,
      radius: 6.35,
      targetX: 4.18,
      targetY: 1.26,
      targetZ: -0.18,
    },
  },
  {
    id: 'qubit-lattice',
    order: 3,
    durationSec: 6.5,
    linkedPhase: 'mwpm-decode',
    accentHex: '#38bdf8',
    startOrbit: {
      theta: 0.24,
      phi: 1.05,
      radius: 5.55,
      targetX: 0.0,
      targetY: 0.14,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: 0.68,
      phi: 1.01,
      radius: 5.15,
      targetX: 0.0,
      targetY: 0.14,
      targetZ: 0.0,
    },
  },
  {
    id: 'mwpm-core',
    order: 4,
    durationSec: 6.5,
    linkedPhase: 'logical-lock',
    accentHex: '#10b981',
    startOrbit: {
      theta: -0.52,
      phi: 1.22,
      radius: 7.2,
      targetX: 0.0,
      targetY: 0.42,
      targetZ: 0.0,
    },
    endOrbit: {
      theta: -0.06,
      phi: 1.19,
      radius: 6.65,
      targetX: 0.0,
      targetY: 0.52,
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
    spec.id === 'qubit-lattice' || spec.id === 'mwpm-core'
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
