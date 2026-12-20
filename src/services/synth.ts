import { AudioContext, type GainNode, type OscillatorNode, type PeriodicWave } from 'react-native-audio-api';

import { midiToHz } from '@/lib/music/notes';

interface Voice {
  osc: OscillatorNode;
  gain: GainNode;
  /** AudioContext time after which the voice is silent and can be torn down. */
  end: number;
  released: boolean;
}

// Each voice costs audio-thread time; past ~32 a mid-range phone starts to crackle.
const MAX_VOICES = 32;
/** Headroom before the limiter: the shaper curve covers ±HEADROOM of signal. */
const HEADROOM = 4;

/**
 * Soft limiter curve: transparent up to 0.7, then rounds peaks off smoothly towards 1.0.
 * Dense chords used to sum past full scale and hard-clip into a crackly, "radio" sound.
 */
function limiterCurve(): Float32Array {
  const n = 4097;
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = ((i / (n - 1)) * 2 - 1) * HEADROOM;
    const a = Math.abs(x);
    const y = a <= 0.7 ? a : 0.7 + 0.3 * Math.tanh((a - 0.7) / 0.3);
    curve[i] = Math.sign(x) * y;
  }
  return curve;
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
  private sweepTimer: ReturnType<typeof setTimeout> | null = null;
  volume = 0.9;

  private ensure(): AudioContext {
    if (this.ctx) return this.ctx;
    const ctx = new AudioContext();
    const master = ctx.createGain();
    master.gain.value = this.masterLevel(this.volume);
    const limiter = ctx.createWaveShaper();
    limiter.curve = limiterCurve();
    // The shaper's input range is ±1, so the signal is scaled down by HEADROOM going in…
    master.connect(limiter);
    limiter.connect(ctx.destination);
    // Harmonic recipe tuned by ear: strong fundamental, soft even partials
    // (the 2nd partial is a touch stronger to stand in for the old detuned shimmer voice).
    const harmonics = [0, 1, 0.48, 0.26, 0.13, 0.1, 0.05, 0.035, 0.02];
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

  /** …and the curve maps that back up, so overall level is unchanged below the limiter's knee. */
  private masterLevel(v: number) {
    return (v * 0.5) / HEADROOM;
  }

  setVolume(v: number) {
    this.volume = v;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(this.masterLevel(v), this.ctx.currentTime, 0.02);
  }

  /** Schedule a note at an absolute AudioContext time. */
  play(midi: number, when: number, duration: number, velocity = 0.7): void {
    const ctx = this.ensure();
    if (!this.master || !this.wave) return;
    this.sweep(ctx.currentTime);
    const t0 = Math.max(when, ctx.currentTime);
    const freq = midiToHz(midi);
    // Higher notes decay faster, like real strings.
    const decay = 1.6 - Math.min(1.2, (midi - 21) / 70);
    const level = (0.05 + 0.22 * velocity) * (midi < 48 ? 1.15 : 1);
    const end = t0 + Math.max(0.08, duration);

    const osc = ctx.createOscillator();
    osc.setPeriodicWave(this.wave);
    osc.frequency.value = freq;
    const gain = ctx.createGain();

    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(level, t0 + 0.006);
    gain.gain.setTargetAtTime(level * 0.28, t0 + 0.02, decay * 0.35);
    gain.gain.setTargetAtTime(0, end, 0.07);

    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t0);
    osc.stop(end + 0.45);
    // No `onended` handler: each one holds a native subscription, and thousands of them made
    // long sessions crackle and die. Finished voices are swept by time instead (see sweep()).
    this.voices.add({ osc, gain, end: end + 0.5, released: false });
    // Bound polyphony to keep low-end devices happy.
    let live = 0;
    for (const v of this.voices) if (!v.released) live++;
    if (live > MAX_VOICES) {
      for (const v of this.voices) {
        if (!v.released) {
          this.release(v, ctx.currentTime);
          break;
        }
      }
    }
  }

  /** Disconnect every voice that has finished sounding, so the audio graph never grows. */
  private sweep(now: number) {
    for (const v of this.voices) {
      if (v.end > now) continue;
      this.voices.delete(v);
      for (const node of [v.osc, v.gain]) {
        try {
          node.disconnect();
        } catch {
          // already disconnected
        }
      }
    }
  }

  /** Play a note right now (key taps, examples). */
  playNow(midi: number, duration = 0.9, velocity = 0.75, delay = 0): void {
    void this.resume();
    this.play(midi, this.ensure().currentTime + 0.01 + delay, duration, velocity);
  }

  private release(v: Voice, now: number) {
    if (v.released) return;
    v.released = true;
    try {
      v.gain.gain.cancelAndHoldAtTime(now);
      v.gain.gain.setTargetAtTime(0, now, 0.03);
    } catch {
      // automation already finished
    }
    try {
      v.osc.stop(now + 0.15);
    } catch {
      // already stopped
    }
    v.end = Math.min(v.end, now + 0.25);
  }

  /** Quickly fade out everything (pause / seek). */
  stopAll(): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    for (const v of this.voices) this.release(v, now);
    // Nothing new may be scheduled for a while (paused, left the screen): tidy up once the fades end.
    if (this.sweepTimer) clearTimeout(this.sweepTimer);
    this.sweepTimer = setTimeout(() => {
      this.sweepTimer = null;
      if (this.ctx) this.sweep(this.ctx.currentTime);
    }, 400);
  }
}

export const synth = new PianoSynth();
