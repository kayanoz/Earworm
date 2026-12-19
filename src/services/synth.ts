import { AudioContext, type GainNode, type OscillatorNode, type PeriodicWave } from 'react-native-audio-api';

import { midiToHz } from '@/lib/music/notes';

interface Voice {
  osc: OscillatorNode;
  osc2: OscillatorNode;
  gain: GainNode;
  end: number;
}

/**
 * A lightweight additive "electric grand" used to play back transcriptions,
 * theory examples and tapped keys. Pitch is independent of playback speed,
 * so slowed-down practice stays in tune.
 */
class PianoSynth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private wave: PeriodicWave | null = null;
  private voices = new Set<Voice>();
  volume = 0.9;

  private ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = this.volume * 0.5;
    master.connect(ctx.destination);
    // Harmonic recipe tuned by ear: strong fundamental, soft even partials.
    const harmonics = [0, 1, 0.42, 0.26, 0.13, 0.1, 0.05, 0.035, 0.02];
    const real = new Float32Array(harmonics.length);
    const imag = Float32Array.from(harmonics);
    this.wave = ctx.createPeriodicWave(real, imag);
    this.ctx = ctx;
    this.master = master;
    return ctx;
  }

  get currentTime(): number {
    return this.ensure().currentTime;
  }

  async resume(): Promise<void> {
    const ctx = this.ensure();
    if (ctx.state === 'suspended') await ctx.resume();
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(v * 0.5, this.ctx.currentTime, 0.02);
  }

  /** Schedule a note at an absolute AudioContext time. */
  play(midi: number, when: number, duration: number, velocity = 0.7): void {
    const ctx = this.ensure();
    if (!this.master || !this.wave) return;
    const t0 = Math.max(when, ctx.currentTime);
    const freq = midiToHz(midi);
    // Higher notes decay faster, like real strings.
    const decay = 1.6 - Math.min(1.2, (midi - 21) / 70);
    const level = (0.05 + 0.22 * velocity) * (midi < 48 ? 1.15 : 1);
    const end = t0 + Math.max(0.08, duration);

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.wave);
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.003; // slight inharmonic shimmer
    const gain = ctx.createGain();
    const g2 = ctx.createGain();
    g2.gain.value = 0.12;

    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(level, t0 + 0.006);
    gain.gain.setTargetAtTime(level * 0.28, t0 + 0.02, decay * 0.35);
    gain.gain.setTargetAtTime(0, end, 0.07);

    osc.connect(gain);
    osc2.connect(g2);
    g2.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc2.start(t0);
    osc.stop(end + 0.45);
    osc2.stop(end + 0.45);
    const voice: Voice = { osc, osc2, gain, end: end + 0.45 };
    this.voices.add(voice);
    osc.onended = () => {
      this.voices.delete(voice);
      try {
        gain.disconnect();
      } catch {
        // already disconnected
      }
    };
    // Bound polyphony to keep low-end devices happy.
    if (this.voices.size > 48) {
      const oldest = this.voices.values().next().value;
      if (oldest) this.release(oldest, ctx.currentTime);
    }
  }

  /** Play a note right now (key taps, examples). */
  playNow(midi: number, duration = 0.9, velocity = 0.75, delay = 0): void {
    void this.resume();
    this.play(midi, this.ensure().currentTime + 0.01 + delay, duration, velocity);
  }

  private release(v: Voice, now: number) {
    try {
      v.gain.gain.cancelAndHoldAtTime(now);
      v.gain.gain.setTargetAtTime(0, now, 0.03);
      v.osc.stop(now + 0.15);
      v.osc2.stop(now + 0.15);
    } catch {
      // node already stopped
    }
    this.voices.delete(v);
  }

  /** Quickly fade out everything (pause / seek). */
  stopAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of Array.from(this.voices)) this.release(v, now);
  }
}

export const synth = new PianoSynth();
