import { describe, expect, it } from 'vitest';
import actorsRaw from './livingQuantumActors.ts?raw';
import {
  MAX_DIRECTOR_DT,
  QUANTUM_ACTIVITY_PHASES,
  advanceDirectorState,
  createInitialDirectorState,
  evaluateQuantumChoreography,
  getNextQuantumPhase,
  getQuantumPhaseIndex,
  getQuantumPhaseSpec,
  selectDirectorPhase,
  stepDirectorPhase,
  toggleDirectorAutoCycle,
} from './quantumActivityDirector';
import { TRANSLATIONS } from '../i18n/translations';

describe('Wave 21A Cryogenic Quantum Hardware Activity Director', () => {
  it('defines 4 deterministic ordered cryogenic hardware choreography phases', () => {
    expect(QUANTUM_ACTIVITY_PHASES.map((p) => p.id)).toEqual([
      'cryo-cool',
      'microwave-pulse',
      'mwpm-decode',
      'logical-lock',
    ]);
    for (let i = 0; i < QUANTUM_ACTIVITY_PHASES.length; i++) {
      const p = QUANTUM_ACTIVITY_PHASES[i];
      expect(p.order).toBe(i + 1);
      expect(p.durationSec).toBeGreaterThanOrEqual(5);
      expect(getQuantumPhaseIndex(p.id)).toBe(i);
      expect(getQuantumPhaseSpec(p.id).id).toBe(p.id);
    }
  });

  it('cycles forward and backward cleanly across all 4 phases with wraparound', () => {
    expect(getNextQuantumPhase('cryo-cool', 1)).toBe('microwave-pulse');
    expect(getNextQuantumPhase('microwave-pulse', 1)).toBe('mwpm-decode');
    expect(getNextQuantumPhase('mwpm-decode', 1)).toBe('logical-lock');
    expect(getNextQuantumPhase('logical-lock', 1)).toBe('cryo-cool');
    expect(getNextQuantumPhase('cryo-cool', -1)).toBe('logical-lock');

    let state = createInitialDirectorState('mwpm-decode', true);
    state = stepDirectorPhase(state, 1);
    expect(state.phaseId).toBe('logical-lock');
    expect(state.cycleCount).toBe(0);
    state = stepDirectorPhase(state, 1);
    expect(state.phaseId).toBe('cryo-cool');
    expect(state.cycleCount).toBe(1);
  });

  it('handles manual phase selection and auto-cycle toggling cleanly', () => {
    const init = createInitialDirectorState('cryo-cool', true);
    const manual = selectDirectorPhase(init, 'microwave-pulse');
    expect(manual.phaseId).toBe('microwave-pulse');
    expect(manual.phaseElapsedSec).toBe(0);
    expect(manual.autoCycle).toBe(false);

    const toggled = toggleDirectorAutoCycle(manual);
    expect(toggled.autoCycle).toBe(true);

    const kept = selectDirectorPhase(toggled, 'logical-lock', { keepAutoCycle: true });
    expect(kept.phaseId).toBe('logical-lock');
    expect(kept.autoCycle).toBe(true);
  });

  it('clamps dt to MAX_DIRECTOR_DT, respects paused state, and auto-advances across full loop', () => {
    let state = createInitialDirectorState('cryo-cool', true);

    expect(advanceDirectorState(state, 0.04, true)).toBe(state);
    expect(advanceDirectorState(state, -1, false)).toBe(state);
    expect(advanceDirectorState(state, Number.NaN, false)).toBe(state);

    const spiked = advanceDirectorState(state, 12.0, false);
    expect(spiked.phaseElapsedSec).toBeCloseTo(MAX_DIRECTOR_DT, 6);
    expect(spiked.phaseId).toBe('cryo-cool');

    const totalDuration = QUANTUM_ACTIVITY_PHASES.reduce((acc, p) => acc + p.durationSec, 0);
    const steps = Math.ceil(totalDuration / MAX_DIRECTOR_DT) + 1;
    const visited = new Set<string>([state.phaseId]);
    for (let i = 0; i < steps; i++) {
      state = advanceDirectorState(state, MAX_DIRECTOR_DT, false);
      visited.add(state.phaseId);
    }
    expect(visited.size).toBe(4);
    expect(state.cycleCount).toBeGreaterThanOrEqual(1);
  });

  it('holds selected phase when autoCycle is false', () => {
    let state = selectDirectorPhase(createInitialDirectorState(), 'mwpm-decode');
    for (let i = 0; i < 300; i++) {
      state = advanceDirectorState(state, MAX_DIRECTOR_DT, false);
    }
    expect(state.phaseId).toBe('mwpm-decode');
    expect(state.cycleCount).toBe(0);
  });

  it('produces distinct cryogenic probe, flux emitter & bus shuttle choreography weights per phase', () => {
    const cool = evaluateQuantumChoreography(createInitialDirectorState('cryo-cool'), 1.2);
    const pulse = evaluateQuantumChoreography(createInitialDirectorState('microwave-pulse'), 2.4);
    const decode = evaluateQuantumChoreography(createInitialDirectorState('mwpm-decode'), 3.6);
    const lock = evaluateQuantumChoreography(createInitialDirectorState('logical-lock'), 4.8);

    expect(cool.cryoFrostIntensity).toBeGreaterThan(pulse.cryoFrostIntensity);
    expect(cool.probeMode).toBe('thermal-calibrate');
    expect(cool.emitterMode).toBe('cryo-standby');

    expect(pulse.microwavePulseIntensity).toBe(1.0);
    expect(pulse.probeReadoutIntensity).toBe(1.0);
    expect(pulse.probeReadoutIntensity).toBeGreaterThan(cool.probeReadoutIntensity);
    expect(pulse.probeMode).toBe('ancilla-readout');
    expect(pulse.emitterMode).toBe('rf-lock-track');

    expect(decode.fluxBeamIntensity).toBe(1.0);
    expect(decode.syndromeArcIntensity).toBe(1.0);
    expect(decode.anomalyFlashIntensity).toBeGreaterThan(0.9);
    expect(decode.busShuttleSpeed).toBe(1.0);
    expect(decode.probeMode).toBe('syndrome-sweep');
    expect(decode.emitterMode).toBe('fault-heal-fire');

    expect(lock.logicalLockIntensity).toBe(1.0);
    expect(lock.anomalyFlashIntensity).toBe(0);
    expect(lock.probeMode).toBe('harmonic-verify');
    expect(lock.emitterMode).toBe('equilibrium-lock');
    expect(lock.syndromeState).toBe('LOCKED');
  });

  it('uses exclusively domain-authentic non-human cryogenic actors with zero PointLights', () => {
    expect(actorsRaw).toContain('cryo-microwave-probe-arm');
    expect(actorsRaw).toContain('qec-flux-stabilizer-ring');
    expect(actorsRaw).toContain('quantum-bus-shuttles');
    expect(actorsRaw).not.toMatch(/new\s+(?:THREE\.)?PointLight/);
    expect(actorsRaw).not.toMatch(/physicist|headPivot|torsoGroup|hairCrown|lab coat|leftEyeGroup/i);
  });

  it('maintains bilingual EN/VI Cryo Hardware copy parity with zero emojis and zero human refs', () => {
    const livingKeys = [
      'livingBadge',
      'phaseCool',
      'phasePulse',
      'phaseDecode',
      'phaseLock',
      'autoCycleOn',
      'autoCycleOff',
      'captionCool',
      'captionPulse',
      'captionDecode',
      'captionLock',
    ] as const;

    const emojiPattern = /\p{Extended_Pictographic}/u;
    const humanPattern = /physicist|nhà vật lý|scientist|human|researcher/i;
    for (const key of livingKeys) {
      const enText = TRANSLATIONS.en.stage[key];
      const viText = TRANSLATIONS.vi.stage[key];
      expect(enText.trim().length).toBeGreaterThan(0);
      expect(viText.trim().length).toBeGreaterThan(0);
      expect(enText).not.toBe(viText);
      expect(emojiPattern.test(enText)).toBe(false);
      expect(emojiPattern.test(viText)).toBe(false);
      expect(humanPattern.test(enText)).toBe(false);
      expect(humanPattern.test(viText)).toBe(false);
    }
    expect(TRANSLATIONS.en.stage.phasePulse).toContain('Probe');
    expect(TRANSLATIONS.en.stage.phaseDecode).toContain('Emitter');
  });
});
