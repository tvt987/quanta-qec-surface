import type { QuantumActivityPhaseId } from '../engine/quantumActivityDirector';

export type QuantumChimeKind =
  | 'cryo-cool'
  | 'microwave-pulse'
  | 'mwpm-decode'
  | 'logical-lock'
  | 'qubit-fault'
  | 'mwpm-correct'
  | 'tour-stop';

export interface QuantumAudioFoleyState {
  readonly enabled: boolean;
  readonly supported: boolean;
  readonly suspendedByLifecycle: boolean;
  readonly pulseTubeHz: number;
}

export interface AudioParamLike {
  value: number;
  setValueAtTime(value: number, startTime: number): unknown;
  linearRampToValueAtTime(value: number, endTime: number): unknown;
  exponentialRampToValueAtTime(value: number, endTime: number): unknown;
  setTargetAtTime(target: number, startTime: number, timeConstant: number): unknown;
}

export interface AudioNodeLike {
  connect(destination: AudioNodeLike | AudioParamLike): unknown;
  disconnect(): void;
}

export interface OscillatorNodeLike extends AudioNodeLike {
  type: OscillatorType;
  frequency: AudioParamLike;
  onended: (() => void) | null;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface GainNodeLike extends AudioNodeLike {
  gain: AudioParamLike;
}

export interface BiquadFilterNodeLike extends AudioNodeLike {
  type: BiquadFilterType;
  frequency: AudioParamLike;
  Q: AudioParamLike;
}

export interface AudioBufferLike {
  getChannelData(channel: number): Float32Array;
}

export interface AudioBufferSourceNodeLike extends AudioNodeLike {
  buffer: AudioBufferLike | null;
  loop: boolean;
  start(when?: number): void;
  stop(when?: number): void;
}

export interface AudioContextLike {
  readonly currentTime: number;
  readonly sampleRate: number;
  readonly state: AudioContextState;
  readonly destination: AudioNodeLike;
  createOscillator(): OscillatorNodeLike;
  createGain(): GainNodeLike;
  createBiquadFilter(): BiquadFilterNodeLike;
  createBuffer(numberOfChannels: number, length: number, sampleRate: number): AudioBufferLike;
  createBufferSource(): AudioBufferSourceNodeLike;
  resume(): Promise<void>;
  suspend(): Promise<void>;
  close(): Promise<void>;
}

export interface QuantumAudioFoleyOptions {
  readonly createContext?: () => AudioContextLike | null;
  readonly pulseTubeHz?: number;
  readonly masterVolume?: number;
}

export const PULSE_TUBE_CRYOCOOLER_HZ = 1.4;
const DEFAULT_MASTER_VOLUME = 0.16;

const CHIME_HARMONICS: Readonly<Record<QuantumChimeKind, readonly number[]>> = {
  'cryo-cool': [523.25, 783.99], // C5 -> G5 icy open fifth
  'microwave-pulse': [587.33, 880.0, 1318.51], // D5 -> A5 -> E6 resonant microwave triad
  'mwpm-decode': [739.99, 987.77, 1479.98], // F#5 -> B5 -> F#6 syndrome pairing chirp
  'logical-lock': [523.25, 783.99, 987.77, 1174.66], // Cmaj9 crystalline emerald lock
  'qubit-fault': [880.0, 830.61], // Subtle microwave detune ping
  'mwpm-correct': [659.25, 987.77, 1318.51], // E5 -> B5 -> E6 ascending recovery
  'tour-stop': [880.0, 1318.51], // Delicate crystal bell harmonic
};

function createDefaultAudioContext(): AudioContextLike | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    AudioContext?: new () => AudioContextLike;
    webkitAudioContext?: new () => AudioContextLike;
  };
  const Ctor = win.AudioContext ?? win.webkitAudioContext;
  if (!Ctor) return null;
  try {
    return new Ctor();
  } catch {
    return null;
  }
}

export function isWebAudioSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as unknown as {
    AudioContext?: unknown;
    webkitAudioContext?: unknown;
  };
  return Boolean(win.AudioContext || win.webkitAudioContext);
}

/**
 * Opt-In Procedural Web Audio Quantum Cryostat Foley Synthesizer (MUTED BY DEFAULT).
 *
 * Synthesizes:
 * - Subtle rhythmic 1.4 Hz pulse-tube cryocooler thrum (56 Hz + 112 Hz low-passed carriers
 *   modulated by a 1.4 Hz LFO + soft He-4 cryogenic vapor expansion shimmer).
 * - Crystalline harmonic microwave syndrome-correction chimes on phase transitions,
 *   MWPM recovery, qubit faults, and Guided Tour stops.
 *
 * Auto-silences cleanly on `tvt:pause-bg-webgl`, `document.hidden`, or Docs drawer open.
 * Zero exceptions in headless/Node environments without Web Audio API.
 */
export class QuantumAudioFoley {
  private readonly createContextFn: () => AudioContextLike | null;
  private readonly pulseTubeHz: number;
  private readonly masterVolume: number;

  private ctx: AudioContextLike | null = null;
  private masterGain: GainNodeLike | null = null;
  private continuousNodes: Array<{ stop?: () => void; disconnect: () => void }> = [];
  private ambientTimerId: ReturnType<typeof setInterval> | null = null;

  private enabled = false;
  private supported = true;
  private modalPaused = false;
  private documentHidden = false;
  private externalPaused = false;
  private activePhase: QuantumActivityPhaseId = 'cryo-cool';
  private disposed = false;

  public constructor(options: QuantumAudioFoleyOptions = {}) {
    this.createContextFn = options.createContext ?? createDefaultAudioContext;
    this.pulseTubeHz = options.pulseTubeHz ?? PULSE_TUBE_CRYOCOOLER_HZ;
    this.masterVolume = options.masterVolume ?? DEFAULT_MASTER_VOLUME;
    this.supported = options.createContext ? true : isWebAudioSupported();

    if (typeof document !== 'undefined') {
      this.documentHidden = Boolean(document.hidden);
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.addEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }
  }

  public getState(): QuantumAudioFoleyState {
    return {
      enabled: this.enabled,
      supported: this.supported,
      suspendedByLifecycle: this.isLifecycleSilenced(),
      pulseTubeHz: this.pulseTubeHz,
    };
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public isLifecycleSilenced(): boolean {
    return this.modalPaused || this.documentHidden || this.externalPaused;
  }

  public setEnabled(nextEnabled: boolean): boolean {
    if (this.disposed) return false;
    if (!nextEnabled) {
      this.enabled = false;
      this.stopAmbientScheduler();
      this.applyOutputGain();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
      return false;
    }

    if (!this.ensureAudioGraph()) {
      this.enabled = false;
      this.supported = false;
      return false;
    }

    this.enabled = true;
    this.syncLifecycleAudioState();
    if (!this.isLifecycleSilenced()) {
      this.triggerChime(this.activePhase, 0.72);
    }
    return true;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  public setExternalPaused(paused: boolean): void {
    if (this.disposed || this.externalPaused === paused) return;
    this.externalPaused = paused;
    this.syncLifecycleAudioState();
  }

  public setActivePhase(phase: QuantumActivityPhaseId, triggerChime = true): void {
    const changed = this.activePhase !== phase;
    this.activePhase = phase;
    if (changed && triggerChime) {
      this.triggerChime(phase, 0.85);
    }
  }

  public triggerChime(kind: QuantumChimeKind, intensity = 0.8): void {
    if (this.disposed || !this.enabled || this.isLifecycleSilenced()) return;
    if (!this.ctx || !this.masterGain) return;

    const notes = CHIME_HARMONICS[kind] ?? CHIME_HARMONICS['cryo-cool'];
    const now = this.ctx.currentTime;
    const clampedIntensity = Math.max(0.15, Math.min(1.0, intensity));

    for (let i = 0; i < notes.length; i++) {
      const freq = notes[i];
      const onset = now + i * 0.075;
      const duration = kind === 'qubit-fault' ? 0.22 : 0.56;
      const peakGain = (0.095 * clampedIntensity) / Math.sqrt(notes.length);

      try {
        const osc = this.ctx.createOscillator();
        const overtone = this.ctx.createOscillator();
        const env = this.ctx.createGain();
        const overtoneGain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, onset);

        overtone.type = 'triangle';
        overtone.frequency.setValueAtTime(freq * 2.0, onset);
        overtoneGain.gain.setValueAtTime(0.18, onset);

        env.gain.setValueAtTime(0.0001, onset);
        env.gain.linearRampToValueAtTime(peakGain, onset + 0.012);
        env.gain.exponentialRampToValueAtTime(0.0001, onset + duration);

        osc.connect(env);
        overtone.connect(overtoneGain);
        overtoneGain.connect(env);
        env.connect(this.masterGain);

        osc.onended = () => {
          try {
            osc.disconnect();
            overtone.disconnect();
            overtoneGain.disconnect();
            env.disconnect();
          } catch {
            // Safe cleanup
          }
        };

        osc.start(onset);
        overtone.start(onset);
        osc.stop(onset + duration + 0.02);
        overtone.stop(onset + duration + 0.02);
      } catch {
        // Ignore transient scheduling issues in mock/restricted Web Audio implementations
      }
    }
  }

  private ensureAudioGraph(): boolean {
    if (this.ctx && this.masterGain) return true;

    const ctx = this.createContextFn();
    if (!ctx) return false;

    try {
      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      masterGain.connect(ctx.destination);

      // 1.4 Hz Pulse-Tube Cryocooler Thrum Layer
      const thrumFilter = ctx.createBiquadFilter();
      thrumFilter.type = 'lowpass';
      thrumFilter.frequency.setValueAtTime(128, ctx.currentTime);
      thrumFilter.Q.setValueAtTime(2.4, ctx.currentTime);

      const thrumGain = ctx.createGain();
      thrumGain.gain.setValueAtTime(0.24, ctx.currentTime);

      const fundamental = ctx.createOscillator();
      fundamental.type = 'sine';
      fundamental.frequency.setValueAtTime(56, ctx.currentTime);

      const harmonic = ctx.createOscillator();
      harmonic.type = 'triangle';
      harmonic.frequency.setValueAtTime(112, ctx.currentTime);

      const harmonicGain = ctx.createGain();
      harmonicGain.gain.setValueAtTime(0.26, ctx.currentTime);

      // Rhythmic 1.4 Hz Pulse-Tube LFO modulating both filter sweep & amplitude breath
      const pulseLfo = ctx.createOscillator();
      pulseLfo.type = 'sine';
      pulseLfo.frequency.setValueAtTime(this.pulseTubeHz, ctx.currentTime);

      const lfoFilterDepth = ctx.createGain();
      lfoFilterDepth.gain.setValueAtTime(44, ctx.currentTime);

      const lfoAmpDepth = ctx.createGain();
      lfoAmpDepth.gain.setValueAtTime(0.11, ctx.currentTime);

      fundamental.connect(thrumFilter);
      harmonic.connect(harmonicGain);
      harmonicGain.connect(thrumFilter);
      thrumFilter.connect(thrumGain);
      thrumGain.connect(masterGain);

      pulseLfo.connect(lfoFilterDepth);
      lfoFilterDepth.connect(thrumFilter.frequency);
      pulseLfo.connect(lfoAmpDepth);
      lfoAmpDepth.connect(thrumGain.gain);

      // Subtle deterministic cryogenic helium expansion hiss (filtered pink-ish buffer)
      const sampleCount = Math.max(1024, Math.floor(ctx.sampleRate * 1.5));
      const noiseBuf = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      let state = 133791;
      let prev = 0;
      for (let i = 0; i < data.length; i++) {
        state = (state * 1664525 + 1013904223) >>> 0;
        const white = (state / 0xffffffff) * 2 - 1;
        prev = prev * 0.88 + white * 0.12;
        data[i] = prev;
      }

      const vaporSource = ctx.createBufferSource();
      vaporSource.buffer = noiseBuf;
      vaporSource.loop = true;

      const vaporBand = ctx.createBiquadFilter();
      vaporBand.type = 'bandpass';
      vaporBand.frequency.setValueAtTime(860, ctx.currentTime);
      vaporBand.Q.setValueAtTime(3.6, ctx.currentTime);

      const vaporGain = ctx.createGain();
      vaporGain.gain.setValueAtTime(0.028, ctx.currentTime);

      vaporSource.connect(vaporBand);
      vaporBand.connect(vaporGain);
      vaporGain.connect(masterGain);

      fundamental.start();
      harmonic.start();
      pulseLfo.start();
      vaporSource.start();

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.continuousNodes = [
        fundamental,
        harmonic,
        pulseLfo,
        vaporSource,
        harmonicGain,
        thrumFilter,
        thrumGain,
        lfoFilterDepth,
        lfoAmpDepth,
        vaporBand,
        vaporGain,
        masterGain,
      ];
      return true;
    } catch {
      return false;
    }
  }

  private applyOutputGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.enabled && !this.isLifecycleSilenced() ? this.masterVolume : 0.0001;
    try {
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.045);
    } catch {
      this.masterGain.gain.value = target;
    }
  }

  private syncLifecycleAudioState(): void {
    if (this.disposed) return;
    const shouldPlay = this.enabled && !this.isLifecycleSilenced();
    this.applyOutputGain();

    if (shouldPlay) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }
      this.startAmbientScheduler();
    } else {
      this.stopAmbientScheduler();
      if (this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    }
  }

  private startAmbientScheduler(): void {
    if (this.ambientTimerId !== null) return;
    this.ambientTimerId = setInterval(() => {
      if (!this.disposed && this.enabled && !this.isLifecycleSilenced()) {
        this.triggerChime(this.activePhase, 0.34);
      }
    }, 3400);
  }

  private stopAmbientScheduler(): void {
    if (this.ambientTimerId !== null) {
      clearInterval(this.ambientTimerId);
      this.ambientTimerId = null;
    }
  }

  private readonly handleVisibilityChange = (): void => {
    if (typeof document === 'undefined') return;
    this.documentHidden = Boolean(document.hidden);
    this.syncLifecycleAudioState();
  };

  private readonly handleModalPauseEvent = (ev: Event): void => {
    const paused = Boolean((ev as CustomEvent<{ paused?: boolean }>).detail?.paused);
    if (this.modalPaused === paused) return;
    this.modalPaused = paused;
    this.syncLifecycleAudioState();
  };

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stopAmbientScheduler();

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('tvt:pause-bg-webgl', this.handleModalPauseEvent);
    }

    for (const node of this.continuousNodes) {
      try {
        node.stop?.();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect issues
      }
    }
    this.continuousNodes = [];

    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this.masterGain = null;
      void ctx.close().catch(() => {});
    }
  }
}
