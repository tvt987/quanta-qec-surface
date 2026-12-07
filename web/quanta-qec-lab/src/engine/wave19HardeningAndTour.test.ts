import { describe, expect, it, vi } from 'vitest';
import viteConfigRaw from '../../vite.config.ts?raw';
import runtimeRaw from '../graphics/studioStageRuntime.ts?raw';
import sceneRaw from './cryoChandelierScene.ts?raw';
import appRaw from '../App.tsx?raw';
import themeCssRaw from '../styles/theme.css?raw';
import {
  GUIDED_TOUR_STOPS,
  MAX_TOUR_DT,
  advanceGuidedTourState,
  createInitialGuidedTourState,
  evaluateGuidedTourCamera,
  getGuidedTourStopSpec,
  jumpGuidedTourStop,
  smoothstep01,
  startGuidedTour,
  stopGuidedTour,
} from './quantumGuidedTour';
import {
  PULSE_TUBE_CRYOCOOLER_HZ,
  QuantumAudioFoley,
  type AudioContextLike,
  type AudioParamLike,
} from '../engines/quantumAudioFoley';
import { detectRenderTier } from '../graphics/studioStageRuntime';
import { TRANSLATIONS } from '../i18n/translations';

function createMockAudioContext() {
  let state: AudioContextState = 'running';
  const oscFrequencies: number[] = [];
  const startedOscs: number[] = [];
  const stoppedOscs: number[] = [];
  const gainTargets: number[] = [];

  const makeParam = (onSet?: (v: number) => void): AudioParamLike => ({
    value: 0,
    setValueAtTime(v: number) {
      this.value = v;
      onSet?.(v);
    },
    linearRampToValueAtTime(v: number) {
      this.value = v;
      onSet?.(v);
    },
    exponentialRampToValueAtTime(v: number) {
      this.value = v;
      onSet?.(v);
    },
    setTargetAtTime(v: number) {
      this.value = v;
      onSet?.(v);
    },
  });

  const resume = vi.fn(async () => {
    state = 'running';
  });
  const suspend = vi.fn(async () => {
    state = 'suspended';
  });
  const close = vi.fn(async () => {
    state = 'closed';
  });

  const ctx: AudioContextLike = {
    get currentTime() {
      return 1.25;
    },
    sampleRate: 44100,
    get state() {
      return state;
    },
    destination: {
      connect: vi.fn(),
      disconnect: vi.fn(),
    },
    createOscillator() {
      const idx = oscFrequencies.length;
      oscFrequencies.push(0);
      return {
        type: 'sine',
        frequency: makeParam((v) => {
          oscFrequencies[idx] = v;
        }),
        onended: null,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(() => {
          startedOscs.push(idx);
        }),
        stop: vi.fn(() => {
          stoppedOscs.push(idx);
        }),
      };
    },
    createGain() {
      return {
        gain: makeParam((v) => {
          gainTargets.push(v);
        }),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    },
    createBiquadFilter() {
      return {
        type: 'lowpass',
        frequency: makeParam(),
        Q: makeParam(),
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
    },
    createBuffer(_ch: number, len: number) {
      const arr = new Float32Array(len);
      return {
        getChannelData: () => arr,
      };
    },
    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
    },
    resume,
    suspend,
    close,
  };

  return { ctx, oscFrequencies, startedOscs, stoppedOscs, gainTargets, resume, suspend, close };
}

describe('Wave 19A Zero-Lag & Bundle / Preload Hygiene Contracts', () => {
  it('excludes ProjectDocsDrawer, workbench-deep, and postprocessing from modulePreload', () => {
    expect(viteConfigRaw).toContain('modulePreload');
    expect(viteConfigRaw).toContain('resolveDependencies');
    expect(viteConfigRaw).toContain('ProjectDocsDrawer');
    expect(viteConfigRaw).toContain('workbench-deep');
    expect(viteConfigRaw).toContain('postprocessing');
    expect(viteConfigRaw).toContain('node_modules/three/examples/jsm/postprocessing');
  });

  it('uses lazy dynamic import() for EffectComposer/UnrealBloomPass and BasicShadowMap on SwiftShader', () => {
    // Zero static top-level postprocessing imports
    expect(runtimeRaw).not.toMatch(/^\s*import\s+.*EffectComposer/m);
    expect(runtimeRaw).not.toMatch(/^\s*import\s+.*UnrealBloomPass/m);
    // Dynamic lazy import() present
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/EffectComposer.js')");
    expect(runtimeRaw).toContain("import('three/examples/jsm/postprocessing/UnrealBloomPass.js')");
    // BasicShadowMap on SwiftShader + zero 2048 shadow maps
    expect(runtimeRaw).toContain('THREE.BasicShadowMap');
    expect(runtimeRaw).not.toContain('shadowMapSize: 2048');

    expect(sceneRaw).not.toContain('2048');

    // Verify high-gpu tier profile shadowMapSize is downscaled to <= 1024
    const fakeHighGl = {
      getExtension: () => null,
      getParameter: () => 'NVIDIA RTX 4080',
      RENDERER: 0x1f01,
      VENDOR: 0x1f00,
    } as unknown as WebGL2RenderingContext;
    const highProfile = detectRenderTier(fakeHighGl);
    expect(highProfile.tier).toBe('high-gpu');
    expect(highProfile.shadowMapSize).toBeLessThanOrEqual(1024);
  });

  it('uses startTransition and useDeferredValue in App.tsx and zero backdrop-filter in CSS', () => {
    expect(appRaw).toContain('startTransition');
    expect(appRaw).toContain('useDeferredValue');

    expect(themeCssRaw).not.toMatch(/backdrop-filter\s*:/i);
  });
});

describe('Wave 19D / 21A 4-Stop Guided Cinematic Camera Tour Kinematics', () => {
  it('defines 4 ordered unobstructed non-human hardware stops across Cryo Probe -> QEC Emitter -> Dilution Stages -> Full Chandelier', () => {
    expect(GUIDED_TOUR_STOPS.map((s) => s.id)).toEqual([
      'cryo-probe',
      'qec-emitter',
      'dilution-stages',
      'chandelier',
    ]);

    for (let i = 0; i < GUIDED_TOUR_STOPS.length; i++) {
      const stop = GUIDED_TOUR_STOPS[i];
      expect(stop.order).toBe(i + 1);
      expect(stop.durationSec).toBeGreaterThanOrEqual(5);
      // Must stay strictly inside the open radiation shield front arc [-0.75, +2.26]
      expect(stop.startOrbit.theta).toBeGreaterThan(-0.74);
      expect(stop.startOrbit.theta).toBeLessThan(2.2);
      expect(stop.endOrbit.theta).toBeGreaterThan(-0.74);
      expect(stop.endOrbit.theta).toBeLessThan(2.2);
    }

    // Stop 1 (Cryo Microwave Probe & RF Gimbal) shifts look-at target onto the right-hand probe arm & gimbal
    const probeStop = getGuidedTourStopSpec(0);
    expect(probeStop.startOrbit.targetX).toBeGreaterThan(1.4);

    // Stop 2 (Surface-Code Error-Correction Emitter) clears underneath the 15 mK MXC plate bottom (y = 1.50 at r = 1.98)
    const emitterStop = getGuidedTourStopSpec(1);
    for (const pose of [emitterStop.startOrbit, emitterStop.endOrbit]) {
      const horiz = pose.radius * Math.sin(pose.phi);
      const camY = pose.targetY + pose.radius * Math.cos(pose.phi);
      const rayHeightAtMxcEdge = pose.targetY + (camY - pose.targetY) * (1.98 / horiz);
      expect(rayHeightAtMxcEdge).toBeLessThan(1.50);
    }
  });

  it('interpolates smoothly with smoothstep01, clamps dt <= 0.05s, and wraps loops cleanly', () => {
    expect(smoothstep01(-1)).toBe(0);
    expect(smoothstep01(0)).toBe(0);
    expect(smoothstep01(0.5)).toBeCloseTo(0.5, 6);
    expect(smoothstep01(1)).toBe(1);
    expect(smoothstep01(2)).toBe(1);

    let state = createInitialGuidedTourState();
    expect(state.active).toBe(false);
    expect(advanceGuidedTourState(state, 0.04, false).stopChanged).toBe(false);

    state = startGuidedTour(state, 0);
    expect(state.active).toBe(true);
    expect(state.stopIndex).toBe(0);

    // Paused or invalid dt leaves tour untouched
    expect(advanceGuidedTourState(state, 0.03, true).state).toBe(state);
    expect(advanceGuidedTourState(state, Number.NaN, false).state).toBe(state);

    // Huge dt spike strictly clamped to MAX_TOUR_DT (0.05s)
    const spiked = advanceGuidedTourState(state, 9.5, false);
    expect(spiked.state.stopElapsedSec).toBeCloseTo(MAX_TOUR_DT, 6);
    expect(spiked.stopChanged).toBe(false);

    // Advance across all 4 stops and verify wraparound loop count
    const visited = new Set<number>([state.stopIndex]);
    let transitions = 0;
    const totalSec = GUIDED_TOUR_STOPS.reduce((acc, s) => acc + s.durationSec, 0);
    const steps = Math.ceil(totalSec / MAX_TOUR_DT) + 2;
    for (let i = 0; i < steps; i++) {
      const res = advanceGuidedTourState(state, MAX_TOUR_DT, false);
      state = res.state;
      visited.add(state.stopIndex);
      if (res.stopChanged) transitions += 1;
    }
    expect(visited.size).toBe(4);
    expect(transitions).toBe(4);
    expect(state.completedLoops).toBe(1);

    // Jump & stop controls (stop 1 = qec-emitter scales camera radius smoothly with code distance d)
    const jumped = jumpGuidedTourStop(state, 1);
    expect(jumped.active).toBe(true);
    expect(jumped.stopIndex).toBe(1);
    const poseD5 = evaluateGuidedTourCamera(jumped, 5);
    const poseD11 = evaluateGuidedTourCamera(jumped, 11);
    expect(poseD11.radius).toBeGreaterThan(poseD5.radius);

    const stopped = stopGuidedTour(jumped);
    expect(stopped.active).toBe(false);
  });
});

describe('Wave 19D Opt-In Procedural Web Audio Quantum Cryostat Foley', () => {
  it('starts strictly muted by default and falls back gracefully when Web Audio API is unavailable', () => {
    const foley = new QuantumAudioFoley({ createContext: () => null });
    expect(foley.isEnabled()).toBe(false);
    expect(foley.getState().pulseTubeHz).toBe(PULSE_TUBE_CRYOCOOLER_HZ);

    // Attempting to enable without AudioContext returns false cleanly with 0 exceptions
    expect(foley.setEnabled(true)).toBe(false);
    expect(foley.isEnabled()).toBe(false);
    expect(foley.getState().supported).toBe(false);

    // Triggering chimes or pausing when unsupported must never throw
    expect(() => foley.triggerChime('mwpm-correct')).not.toThrow();
    expect(() => foley.setExternalPaused(true)).not.toThrow();
    expect(() => foley.dispose()).not.toThrow();
  });

  it('synthesizes 1.4Hz pulse-tube thrum + chimes, auto-silences on Docs pause, and cleans up on dispose', () => {
    const mock = createMockAudioContext();
    const factory = vi.fn(() => mock.ctx);
    const foley = new QuantumAudioFoley({ createContext: factory });

    // AudioContext MUST NOT be allocated while muted by default
    expect(factory).not.toHaveBeenCalled();
    expect(foley.isEnabled()).toBe(false);

    // Enable -> constructs graph with 1.4Hz LFO + triggers welcome phase chime
    expect(foley.setEnabled(true)).toBe(true);
    expect(factory).toHaveBeenCalledTimes(1);
    expect(mock.oscFrequencies).toContain(PULSE_TUBE_CRYOCOOLER_HZ);
    expect(mock.oscFrequencies).toContain(56);
    const oscCountAfterEnable = mock.startedOscs.length;
    expect(oscCountAfterEnable).toBeGreaterThan(3);

    // Phase transition & MWPM correction chimes schedule additional harmonic oscillators
    foley.setActivePhase('mwpm-decode', true);
    foley.triggerChime('mwpm-correct', 0.9);
    expect(mock.startedOscs.length).toBeGreaterThan(oscCountAfterEnable);

    // Docs drawer open -> auto-silences & suspends AudioContext
    foley.setExternalPaused(true);
    expect(foley.isLifecycleSilenced()).toBe(true);
    expect(mock.suspend).toHaveBeenCalled();

    const oscsWhileSilenced = mock.startedOscs.length;
    foley.triggerChime('qubit-fault', 0.8);
    expect(mock.startedOscs.length).toBe(oscsWhileSilenced);

    // Docs drawer close -> resumes smoothly
    foley.setExternalPaused(false);
    expect(foley.isLifecycleSilenced()).toBe(false);
    expect(mock.resume).toHaveBeenCalled();

    // Clean disposal closes AudioContext & stops oscillators
    foley.dispose();
    expect(foley.isEnabled()).toBe(false);
    expect(mock.close).toHaveBeenCalledTimes(1);
  });

  it('maintains EN/VI bilingual copy parity with strictly zero emojis for Sound & Tour controls', () => {
    const keys = [
      'soundOff',
      'soundOn',
      'soundAria',
      'tourBtn',
      'tourExit',
      'tourStop1',
      'tourStop2',
      'tourStop3',
      'tourStop4',
    ] as const;
    const emojiPattern = /\p{Extended_Pictographic}/u;
    const humanPattern = /physicist|nhà vật lý|scientist|human|researcher/i;
    for (const key of keys) {
      const enVal = TRANSLATIONS.en.stage[key];
      const viVal = TRANSLATIONS.vi.stage[key];
      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(viVal.trim().length).toBeGreaterThan(0);
      expect(enVal).not.toBe(viVal);
      expect(emojiPattern.test(enVal)).toBe(false);
      expect(emojiPattern.test(viVal)).toBe(false);
      expect(humanPattern.test(enVal)).toBe(false);
      expect(humanPattern.test(viVal)).toBe(false);
    }
  });
});
