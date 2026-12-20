/**
 * Log-mel front-end for the piano engine, matching the network's training features exactly
 * (torchlibrosa: STFT n_fft 2048, hop 160, periodic Hann, centred with reflect padding; power
 * spectrum; Slaney mel filterbank, 229 bands 30–8000 Hz; 10·log10 with a 1e-10 floor).
 *
 * It runs in JS rather than inside the network so the network itself can be weight-quantised:
 * int8 DFT weights add a noise floor that swamps quiet partials.
 */
import { PIANO_SAMPLE_RATE, SEGMENT_FRAMES, SEGMENT_SAMPLES } from './piano-regress';

export const N_FFT = 2048;
export const HOP = 160;
export const N_MELS = 229;
const N_BINS = N_FFT / 2 + 1;

// --- Slaney mel scale (librosa default, htk=False) ---
const F_SP = 200 / 3;
const MIN_LOG_HZ = 1000;
const MIN_LOG_MEL = MIN_LOG_HZ / F_SP;
const LOGSTEP = Math.log(6.4) / 27;
const hzToMel = (f: number) => (f < MIN_LOG_HZ ? f / F_SP : MIN_LOG_MEL + Math.log(f / MIN_LOG_HZ) / LOGSTEP);
const melToHz = (m: number) => (m < MIN_LOG_MEL ? m * F_SP : MIN_LOG_HZ * Math.exp(LOGSTEP * (m - MIN_LOG_MEL)));

interface Band {
  first: number;
  weights: Float32Array;
}

/** Sparse mel filterbank: each band's first FFT bin and its weights. */
export function melBands(sr = PIANO_SAMPLE_RATE, nMels = N_MELS, fmin = 30, fmax = 8000): Band[] {
  const lo = hzToMel(fmin);
  const hi = hzToMel(fmax);
  const melF = Array.from({ length: nMels + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (nMels + 1)));
  const fft = (k: number) => (k * sr) / N_FFT;
  const bands: Band[] = [];
  for (let i = 0; i < nMels; i++) {
    const enorm = 2 / (melF[i + 2] - melF[i]);
    const w: number[] = [];
    let first = -1;
    for (let k = 0; k < N_BINS; k++) {
      const f = fft(k);
      const lower = (f - melF[i]) / (melF[i + 1] - melF[i]);
      const upper = (melF[i + 2] - f) / (melF[i + 2] - melF[i + 1]);
      const v = Math.max(0, Math.min(lower, upper));
      if (v > 0) {
        if (first < 0) first = k;
        w[k - first] = v * enorm;
      } else if (first >= 0) break;
    }
    bands.push({ first: Math.max(0, first), weights: Float32Array.from(w, (x) => x ?? 0) });
  }
  return bands;
}

// --- Real FFT of N_FFT points via one complex FFT of N_FFT/2 points ---
const M = N_FFT / 2;
interface Tables {
  cos: Float64Array; // twiddles for the size-M FFT
  sin: Float64Array;
  rev: Uint32Array;
  splitCos: Float64Array; // twiddles e^{-2πik/N} for the real-signal split
  splitSin: Float64Array;
  window: Float64Array;
  bands: Band[];
}
let tables: Tables | null = null;
function getTables(): Tables {
  if (tables) return tables;
  const cos = new Float64Array(M / 2);
  const sin = new Float64Array(M / 2);
  for (let i = 0; i < M / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / M);
    sin[i] = -Math.sin((2 * Math.PI * i) / M);
  }
  const bits = Math.log2(M);
  const rev = new Uint32Array(M);
  for (let i = 0; i < M; i++) {
    let r = 0;
    for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
    rev[i] = r;
  }
  const splitCos = new Float64Array(M + 1);
  const splitSin = new Float64Array(M + 1);
  for (let k = 0; k <= M; k++) {
    splitCos[k] = Math.cos((2 * Math.PI * k) / N_FFT);
    splitSin[k] = -Math.sin((2 * Math.PI * k) / N_FFT);
  }
  const window = new Float64Array(N_FFT);
  for (let i = 0; i < N_FFT; i++) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N_FFT);
  tables = { cos, sin, rev, splitCos, splitSin, window, bands: melBands() };
  return tables;
}

function fftInPlace(re: Float64Array, im: Float64Array, cos: Float64Array, sin: Float64Array) {
  for (let size = 2; size <= M; size <<= 1) {
    const half = size >> 1;
    const step = M / size;
    for (let start = 0; start < M; start += size) {
      for (let j = 0, t = 0; j < half; j++, t += step) {
        const a = start + j;
        const b = a + half;
        const c = cos[t];
        const sn = sin[t];
        const tr = re[b] * c - im[b] * sn;
        const ti = re[b] * sn + im[b] * c;
        re[b] = re[a] - tr;
        im[b] = im[a] - ti;
        re[a] += tr;
        im[a] += ti;
      }
    }
  }
}

/** Power spectrum (N_BINS) of one windowed real frame, using a half-size complex FFT. */
function powerSpectrum(frame: Float64Array, t: Tables, re: Float64Array, im: Float64Array, power: Float64Array) {
  const { rev, window } = t;
  for (let n = 0; n < M; n++) {
    const r = rev[n];
    re[r] = frame[2 * n] * window[2 * n];
    im[r] = frame[2 * n + 1] * window[2 * n + 1];
  }
  fftInPlace(re, im, t.cos, t.sin);
  // X[k] = E[k] + W^k O[k], with E = (Z[k] + conj Z[M-k]) / 2, O = (Z[k] - conj Z[M-k]) / 2i
  for (let k = 0; k <= M; k++) {
    const a = k === M ? 0 : k;
    const b = k === 0 ? 0 : M - k;
    const zr = re[a];
    const zi = im[a];
    const cr = re[b];
    const ci = -im[b];
    const er = (zr + cr) / 2;
    const ei = (zi + ci) / 2;
    const or = (zi - ci) / 2;
    const oi = -(zr - cr) / 2;
    const wr = t.splitCos[k];
    const wi = t.splitSin[k];
    const xr = er + wr * or - wi * oi;
    const xi = ei + wr * oi + wi * or;
    power[k] = xr * xr + xi * xi;
  }
}

/**
 * Log-mel features of one 10 s segment, row-major [SEGMENT_FRAMES × N_MELS].
 * `audio` is the whole 16 kHz mono track; samples past its end count as silence, and the
 * segment is reflect-padded at its own edges like the training data.
 */
export function segmentLogMel(
  audio: Float32Array,
  start: number,
  out = new Float32Array(SEGMENT_FRAMES * N_MELS),
  fromFrame = 0,
  toFrame = SEGMENT_FRAMES,
): Float32Array {
  const t = getTables();
  const { bands } = t;
  const pad = N_FFT / 2;
  const frame = new Float64Array(N_FFT);
  const re = new Float64Array(M);
  const im = new Float64Array(M);
  const power = new Float64Array(N_BINS);
  const end = Math.min(audio.length, start + SEGMENT_SAMPLES);
  for (let f = fromFrame; f < Math.min(toFrame, SEGMENT_FRAMES); f++) {
    const base = f * HOP - pad;
    if (base >= 0 && start + base + N_FFT <= end) {
      // fast path: the frame lies wholly inside the segment and the audio
      for (let n = 0; n < N_FFT; n++) frame[n] = audio[start + base + n];
    } else {
      for (let n = 0; n < N_FFT; n++) {
        // index within the segment, reflected at both segment ends (numpy 'reflect')
        let j = base + n;
        if (j < 0) j = -j;
        if (j >= SEGMENT_SAMPLES) j = 2 * (SEGMENT_SAMPLES - 1) - j;
        const src = start + j;
        frame[n] = src < audio.length ? audio[src] : 0;
      }
    }
    powerSpectrum(frame, t, re, im, power);
    const row = f * N_MELS;
    for (let m = 0; m < N_MELS; m++) {
      const { first, weights } = bands[m];
      let s = 0;
      for (let k = 0; k < weights.length; k++) s += power[first + k] * weights[k];
      out[row + m] = 10 * Math.log10(s > 1e-10 ? s : 1e-10);
    }
  }
  return out;
}
