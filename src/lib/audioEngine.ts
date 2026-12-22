import { PresetId } from '../types/viewer';

interface PresetSoundProfile {
  baseFreqs: number[];
  wave: OscillatorType;
  filterFreq: number;
  lfoRate: number;
  lfoDepth: number;
  chimeScale?: number[];
  chimeIntervalMs?: number;
}

const SOUND_PROFILES: Record<PresetId, PresetSoundProfile> = {
  // Aurora (Signature): airy crystalline pad
  aurora: {
    baseFreqs: [261.63, 392.0, 523.25],
    wave: 'sine',
    filterFreq: 1350,
    lfoRate: 0.22,
    lfoDepth: 280,
    chimeScale: [523.25, 659.25, 783.99, 1046.5],
    chimeIntervalMs: 3600,
  },
  // Ember (Energy): warm harmonic pulse
  ember: {
    baseFreqs: [110.0, 164.81, 220.0],
    wave: 'triangle',
    filterFreq: 540,
    lfoRate: 1.15,
    lfoDepth: 240,
  },
  // Moon (Gallery): sparse glass chimes + soft halo
  moon: {
    baseFreqs: [196.0, 293.66],
    wave: 'sine',
    filterFreq: 980,
    lfoRate: 0.14,
    lfoDepth: 120,
    chimeScale: [587.33, 659.25, 783.99, 987.77, 1174.66],
    chimeIntervalMs: 2400,
  },
  // Prism: luminous harmonic fifth shimmer
  prism: {
    baseFreqs: [293.66, 440.0, 659.25],
    wave: 'sine',
    filterFreq: 2100,
    lfoRate: 0.45,
    lfoDepth: 420,
    chimeScale: [587.33, 880.0, 1174.66, 1318.51],
    chimeIntervalMs: 2100,
  },
  // Void: deep gallery sub-drone
  void: {
    baseFreqs: [65.41, 98.0],
    wave: 'sine',
    filterFreq: 240,
    lfoRate: 0.08,
    lfoDepth: 45,
  },
  // Sovereign: warm golden harmonic swell
  sovereign: {
    baseFreqs: [220.0, 277.18, 329.63, 440.0],
    wave: 'triangle',
    filterFreq: 1120,
    lfoRate: 0.3,
    lfoDepth: 220,
    chimeScale: [440.0, 554.37, 659.25, 880.0],
    chimeIntervalMs: 2900,
  },
};

/**
 * Procedural Web Audio API generative ambient sound-field for RichDiamond Audio Relic.
 * Muted by default until explicitly toggled (Cmd/Ctrl + K or Sound-Field button).
 */
export class RelicAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private filter: BiquadFilterNode | null = null;
  private lfo: OscillatorNode | null = null;
  private lfoGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;
  private analyserBins: Uint8Array<ArrayBuffer> | null = null;
  private streamDest: MediaStreamAudioDestinationNode | null = null;
  private activeOscs: Array<{ osc: OscillatorNode; gain: GainNode }> = [];
  private chimeTimer: number | null = null;
  private currentPreset: PresetId = 'aurora';
  private enabled = false;
  private harmonicRatio = 1.0;

  public getHarmonicHz(): number {
    return Math.round(this.harmonicRatio * 528);
  }

  public setHarmonicFrequency(hz: number): void {
    // 528 Hz is baseline ratio 1.0
    this.harmonicRatio = Math.max(0.65, Math.min(1.5, hz / 528));
    if (this.enabled) {
      this.applyPresetVoices(this.currentPreset);
    }
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();

      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 1100;
      this.filter.Q.value = 1.6;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 128;
      this.analyserBins = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));

      this.lfo = this.ctx.createOscillator();
      this.lfo.type = 'sine';
      this.lfo.frequency.value = 0.22;

      this.lfoGain = this.ctx.createGain();
      this.lfoGain.gain.value = 240;

      this.lfo.connect(this.lfoGain);
      this.lfoGain.connect(this.filter.frequency);
      this.lfo.start();

      this.filter.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      if (typeof this.ctx.createMediaStreamDestination === 'function') {
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.analyser.connect(this.streamDest);
      }
    }
    return this.ctx;
  }

  /**
   * Returns a live MediaStream carrying the generative sound-field for synchronized
   * Motion + Audio NFT video recording.
   */
  public getAudioStream(preset: PresetId): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.streamDest) return null;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.enabled) {
      this.setEnabled(true, preset);
    }
    return this.streamDest.stream;
  }

  public setEnabled(next: boolean, preset: PresetId): void {
    this.currentPreset = preset;
    this.enabled = next;

    if (!next) {
      this.stopChimes();
      if (this.ctx && this.masterGain) {
        const now = this.ctx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(0.0001, now, 0.12);
      }
      return;
    }

    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    this.applyPresetVoices(preset);
    const now = ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(now);
    this.masterGain.gain.setTargetAtTime(0.14, now, 0.25);
  }

  public setPreset(preset: PresetId): void {
    this.currentPreset = preset;
    if (!this.enabled) return;
    this.applyPresetVoices(preset);
  }

  private applyPresetVoices(preset: PresetId): void {
    const ctx = this.ctx;
    if (!ctx || !this.filter || !this.lfo || !this.lfoGain) return;

    const profile = SOUND_PROFILES[preset];
    const now = ctx.currentTime;

    // Cross-fade out previous voices over 600ms
    const prev = this.activeOscs;
    this.activeOscs = [];
    prev.forEach(({ osc, gain }) => {
      try {
        gain.gain.cancelScheduledValues(now);
        gain.gain.setTargetAtTime(0.0001, now, 0.18);
        osc.stop(now + 0.75);
      } catch {
        // Already stopped
      }
    });

    // Smoothly shift filter & LFO modulation
    this.filter.frequency.setTargetAtTime(profile.filterFreq, now, 0.25);
    this.lfo.frequency.setTargetAtTime(profile.lfoRate, now, 0.25);
    this.lfoGain.gain.setTargetAtTime(profile.lfoDepth, now, 0.25);

    const perVoiceGain = 0.24 / Math.max(1, profile.baseFreqs.length);
    profile.baseFreqs.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = profile.wave;
      osc.frequency.value = freq * this.harmonicRatio;
      osc.detune.value = (idx - 1) * 4.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.setTargetAtTime(perVoiceGain, now, 0.22);

      osc.connect(gain);
      gain.connect(this.filter!);
      osc.start(now);
      this.activeOscs.push({ osc, gain });
    });

    // Sparse crystalline chimes for presets that feature them
    this.stopChimes();
    if (profile.chimeScale && profile.chimeIntervalMs) {
      this.chimeTimer = window.setInterval(() => {
        if (!this.enabled || !this.ctx || !this.filter) return;
        const notes = SOUND_PROFILES[this.currentPreset].chimeScale;
        if (!notes || notes.length === 0) return;
        const note = notes[Math.floor(Math.random() * notes.length)] * this.harmonicRatio;
        this.triggerChime(note);
      }, profile.chimeIntervalMs);
    }
  }

  private triggerChime(freq: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.filter) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.11, now + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 1.85);

    osc.connect(env);
    env.connect(this.filter);
    osc.start(now);
    osc.stop(now + 1.9);
  }

  /**
   * Subtle shutter click feedback when capturing a Relic shot.
   */
  public playShutterClick(): void {
    if (!this.enabled) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, now);
    osc.frequency.exponentialRampToValueAtTime(180, now + 0.055);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.06);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  /**
   * Returns normalized [0..1] live RMS acoustic energy so the 3D Relic's inner core breathes with sound.
   */
  public getEnergy(): number {
    if (!this.enabled || !this.analyser || !this.analyserBins) return 0;
    this.analyser.getByteFrequencyData(this.analyserBins);
    let sum = 0;
    for (let i = 0; i < this.analyserBins.length; i++) {
      sum += this.analyserBins[i];
    }
    return Math.min(1, sum / (this.analyserBins.length * 110));
  }

  /**
   * Returns a 24-band normalized spectrum array for the live Acoustic XR Block visualizer.
   */
  public getSpectrumBands(count = 24): number[] {
    const out = new Array<number>(count).fill(0);
    if (!this.enabled || !this.analyser || !this.analyserBins) return out;
    this.analyser.getByteFrequencyData(this.analyserBins);
    const usable = Math.min(this.analyserBins.length, 48);
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i / count) * usable);
      out[i] = this.analyserBins[idx] / 255;
    }
    return out;
  }

  private stopChimes(): void {
    if (this.chimeTimer !== null) {
      window.clearInterval(this.chimeTimer);
      this.chimeTimer = null;
    }
  }

  public dispose(): void {
    this.stopChimes();
    this.activeOscs.forEach(({ osc }) => {
      try {
        osc.stop();
      } catch {
        // Ignore
      }
    });
    this.activeOscs = [];
    if (this.lfo) {
      try {
        this.lfo.stop();
      } catch {
        // Ignore
      }
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
    this.streamDest = null;
  }
}

/**
 * Generates a lossless 16-bit PCM .wav audio Blob matching the active preset & harmonic root
 * so creators can export standalone audio tracks alongside their NFT visual assets.
 */
export function synthesizePresetWavBlob(
  preset: PresetId,
  harmonicHz = 528,
  durationSec = 8
): Blob {
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  // Standard RIFF WAVE header (mono 16-bit PCM)
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  const profile = SOUND_PROFILES[preset];
  const ratio = Math.max(0.65, Math.min(1.5, harmonicHz / 528));
  const freqs = profile.baseFreqs.map((f) => f * ratio);
  const chimes = (profile.chimeScale ?? []).map((f) => f * ratio);

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    // Smooth fade-in and fade-out for seamless loop feel
    const envIn = Math.min(1, t / 0.6);
    const envOut = Math.min(1, (durationSec - t) / 0.8);
    const env = envIn * envOut;

    const lfo = 0.72 + 0.28 * Math.sin(2 * Math.PI * profile.lfoRate * t);
    let sample = 0;

    for (let f = 0; f < freqs.length; f++) {
      const freq = freqs[f] * (1 + (f - 1) * 0.0025);
      const phase = 2 * Math.PI * freq * t;
      if (profile.wave === 'triangle') {
        sample += (2 / Math.PI) * Math.asin(Math.sin(phase));
      } else {
        sample += Math.sin(phase);
      }
    }
    sample = (sample / Math.max(1, freqs.length)) * 0.32 * lfo;

    // Sparse crystalline chimes
    if (chimes.length > 0) {
      const slot = Math.floor(t / 2.0);
      const localT = t - slot * 2.0;
      const note = chimes[slot % chimes.length];
      const chimeEnv = Math.exp(-localT * 2.6) * Math.min(1, localT / 0.03);
      sample += Math.sin(2 * Math.PI * note * t) * 0.14 * chimeEnv;
    }

    const clamped = Math.max(-0.98, Math.min(0.98, sample * env));
    view.setInt16(44 + i * 2, Math.round(clamped * 32767), true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}
