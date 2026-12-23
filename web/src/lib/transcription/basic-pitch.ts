/**
 * TypeScript port of Spotify Basic Pitch's windowing and note-creation
 * post-processing (Apache-2.0, https://github.com/spotify/basic-pitch).
 *
 * The neural network itself (nmp.tflite) runs natively; everything here is
 * pure TypeScript so it can be unit-tested and re-run on-device when the user
 * changes the transcription sensitivity.
 */

export const SAMPLE_RATE = 22050;
export const FFT_HOP = 256;
export const AUDIO_N_SAMPLES = SAMPLE_RATE * 2 - FFT_HOP; // 43844
export const ANNOT_N_FRAMES = Math.floor(SAMPLE_RATE / FFT_HOP) * 2; // 172
export const ANNOTATIONS_FPS = Math.floor(SAMPLE_RATE / FFT_HOP); // 86
export const N_OVERLAPPING_FRAMES = 30;
export const OVERLAP_LEN = N_OVERLAPPING_FRAMES * FFT_HOP; // 7680
export const HOP_SIZE = AUDIO_N_SAMPLES - OVERLAP_LEN; // 36164
export const N_PITCHES = 88;
export const MIDI_OFFSET = 21;
const MAX_FREQ_IDX = 87;
const MAGIC_ALIGNMENT_OFFSET = 0.0018;
const WINDOW_OFFSET = (FFT_HOP / SAMPLE_RATE) * (ANNOT_N_FRAMES - AUDIO_N_SAMPLES / FFT_HOP) + MAGIC_ALIGNMENT_OFFSET;

export interface RawNote {
  startFrame: number;
  endFrame: number;
  pitch: number;
  amplitude: number;
  /** Strongest model onset (attack) activation around the note's start, 0..1. */
  onset?: number;
}

export interface Posteriorgram {
  /** Number of time frames. */
  nFrames: number;
  /** Note (frame) activations, row-major [nFrames × 88], 0..1. */
  frames: Float32Array;
  /** Onset activations, row-major [nFrames × 88], 0..1. */
  onsets: Float32Array;
}

/** Number of model windows needed for `length` samples (22.05 kHz mono). */
export function windowCount(length: number): number {
  const padded = length + OVERLAP_LEN / 2;
  return Math.max(1, Math.ceil(padded / HOP_SIZE));
}

/** Copy window `index` of the (implicitly front-padded) audio into `out` (length AUDIO_N_SAMPLES). */
export function fillWindow(audio: Float32Array, index: number, out: Float32Array): void {
  out.fill(0);
  const pad = OVERLAP_LEN / 2;
  const start = index * HOP_SIZE - pad; // position in the un-padded signal
  for (let i = 0; i < AUDIO_N_SAMPLES; i++) {
    const src = start + i;
    if (src >= 0 && src < audio.length) out[i] = audio[src];
  }
}

/**
 * Stitch per-window outputs ([172 × bins] each) into a continuous matrix,
 * trimming the overlapping halves exactly like `unwrap_output`.
 */
export function unwrapWindows(windows: Float32Array[], bins: number, originalLength: number): Float32Array {
  const nOlap = N_OVERLAPPING_FRAMES / 2;
  const kept = ANNOT_N_FRAMES - 2 * nOlap; // 142
  const expected = Math.floor((originalLength / HOP_SIZE) * kept);
  const total = Math.min(expected, windows.length * kept);
  const out = new Float32Array(Math.max(0, total) * bins);
  let row = 0;
  for (const w of windows) {
    for (let f = nOlap; f < ANNOT_N_FRAMES - nOlap && row < total; f++, row++) {
      out.set(w.subarray(f * bins, (f + 1) * bins), row * bins);
    }
  }
  return out;
}

export function frameToTime(frame: number): number {
  const original = (frame * FFT_HOP) / SAMPLE_RATE;
  const windowNumber = Math.floor(frame / ANNOT_N_FRAMES);
  return original - WINDOW_OFFSET * windowNumber;
}

/** `get_infered_onsets`: boost onsets where frame activations rise sharply. */
export function inferOnsets(onsets: Float32Array, frames: Float32Array, nFrames: number, nDiff = 2): Float32Array {
  const P = N_PITCHES;
  const diff = new Float32Array(nFrames * P);
  let maxDiff = 0;
  let maxOnset = 0;
  for (let i = 0; i < onsets.length; i++) if (onsets[i] > maxOnset) maxOnset = onsets[i];
  for (let t = nDiff; t < nFrames; t++) {
    for (let p = 0; p < P; p++) {
      let m = Infinity;
      for (let n = 1; n <= nDiff; n++) {
        const prev = t - n >= 0 ? frames[(t - n) * P + p] : 0;
        const d = frames[t * P + p] - prev;
        if (d < m) m = d;
      }
      if (m < 0) m = 0;
      diff[t * P + p] = m;
      if (m > maxDiff) maxDiff = m;
    }
  }
  const out = new Float32Array(onsets.length);
  const scale = maxDiff > 0 ? maxOnset / maxDiff : 0;
  for (let i = 0; i < out.length; i++) out[i] = Math.max(onsets[i], diff[i] * scale);
  return out;
}

export interface NoteCreationOptions {
  onsetThreshold?: number;
  frameThreshold?: number;
  minNoteLength?: number; // frames
  inferOnsets?: boolean;
  melodiaTrick?: boolean;
  energyTolerance?: number;
  minPitch?: number;
  maxPitch?: number;
}

/** `output_to_notes_polyphonic`, faithfully ported. */
export function outputToNotes(post: Posteriorgram, options: NoteCreationOptions = {}): RawNote[] {
  const { onsetThreshold = 0.5, frameThreshold = 0.3, minNoteLength = 11, melodiaTrick = true, energyTolerance = 11, minPitch, maxPitch } = options;
  const P = N_PITCHES;
  const n = post.nFrames;
  if (n < 2) return [];
  const frames = post.frames;
  let onsets = post.onsets;
  const modelOnsets = post.onsets;

  // constrain_frequency
  const loIdx = minPitch !== undefined ? Math.max(0, Math.round(minPitch) - MIDI_OFFSET) : 0;
  const hiIdx = maxPitch !== undefined ? Math.min(P, Math.round(maxPitch) - MIDI_OFFSET) : P;
  if (loIdx > 0 || hiIdx < P) {
    onsets = onsets.slice();
    const fr = frames.slice();
    for (let t = 0; t < n; t++)
      for (let p = 0; p < P; p++)
        if (p < loIdx || p >= hiIdx) {
          onsets[t * P + p] = 0;
          fr[t * P + p] = 0;
        }
    return outputToNotes({ nFrames: n, frames: fr, onsets }, { ...options, minPitch: undefined, maxPitch: undefined });
  }

  if (options.inferOnsets ?? true) onsets = inferOnsets(onsets, frames, n);

  // Peak-picked onsets (scipy.signal.argrelmax along time).
  const onsetIdx: [number, number][] = [];
  for (let t = 1; t < n - 1; t++) {
    for (let p = 0; p < P; p++) {
      const v = onsets[t * P + p];
      if (v >= onsetThreshold && v > onsets[(t - 1) * P + p] && v > onsets[(t + 1) * P + p]) onsetIdx.push([t, p]);
    }
  }
  // Python iterates the np.where result reversed (latest time first, high pitch first).
  onsetIdx.reverse();

  const remaining = Float32Array.from(frames);
  const notes: RawNote[] = [];

  const zero = (t: number, p: number) => {
    remaining[t * P + p] = 0;
    if (p < MAX_FREQ_IDX) remaining[t * P + p + 1] = 0;
    if (p > 0) remaining[t * P + p - 1] = 0;
  };
  // Attack strength straight from the model (before inferred onsets), used later to tell
  // real re-strikes from fragments of a held note and from overtone ghosts.
  const attack = (t0: number, p: number) => {
    let m = 0;
    for (let t = Math.max(0, t0 - 2); t <= Math.min(n - 1, t0 + 2); t++) m = Math.max(m, modelOnsets[t * P + p]);
    return m;
  };
  const mean = (a: number, b: number, p: number) => {
    let s = 0;
    for (let t = a; t < b; t++) s += frames[t * P + p];
    return b > a ? s / (b - a) : 0;
  };

  for (const [start, p] of onsetIdx) {
    if (start >= n - 1) continue;
    let i = start + 1;
    let k = 0;
    while (i < n - 1 && k < energyTolerance) {
      if (remaining[i * P + p] < frameThreshold) k += 1;
      else k = 0;
      i += 1;
    }
    i -= k;
    if (i - start <= minNoteLength) continue;
    for (let t = start; t < i; t++) zero(t, p);
    notes.push({ startFrame: start, endFrame: i, pitch: p + MIDI_OFFSET, amplitude: mean(start, i, p), onset: attack(start, p) });
  }

  if (melodiaTrick) {
    // Equivalent to repeatedly taking argmax(remaining): values only ever get
    // zeroed, so visiting candidates in descending order and skipping cells
    // that were zeroed reproduces the same sequence without O(N²) rescans.
    const candidates: number[] = [];
    for (let i = 0; i < remaining.length; i++) if (remaining[i] > frameThreshold) candidates.push(i);
    candidates.sort((a, b) => remaining[b] - remaining[a]);
    const original = Float32Array.from(remaining);
    for (const idx of candidates) {
      if (remaining[idx] !== original[idx] || remaining[idx] <= frameThreshold) continue;
      const mid = Math.floor(idx / P);
      const p = idx % P;
      remaining[idx] = 0;

      let i = mid + 1;
      let k = 0;
      while (i < n - 1 && k < energyTolerance) {
        if (remaining[i * P + p] < frameThreshold) k += 1;
        else k = 0;
        zero(i, p);
        i += 1;
      }
      const iEnd = i - 1 - k;

      i = mid - 1;
      k = 0;
      while (i > 0 && k < energyTolerance) {
        if (remaining[i * P + p] < frameThreshold) k += 1;
        else k = 0;
        zero(i, p);
        i -= 1;
      }
      const iStart = i + 1 + k;
      if (iEnd - iStart <= minNoteLength) continue;
      notes.push({ startFrame: iStart, endFrame: iEnd, pitch: p + MIDI_OFFSET, amplitude: mean(iStart, iEnd, p), onset: attack(iStart, p) });
    }
  }
  return notes;
}

/** Quantise a 0..1 matrix to bytes for compact storage. */
export function quantize(m: Float32Array): Uint8Array {
  const out = new Uint8Array(m.length);
  for (let i = 0; i < m.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(m[i] * 255)));
  return out;
}

export function dequantize(m: Uint8Array): Float32Array {
  const out = new Float32Array(m.length);
  for (let i = 0; i < m.length; i++) out[i] = m[i] / 255;
  return out;
}
