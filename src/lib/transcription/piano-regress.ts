/**
 * Note decoding for the piano engine: a TypeScript port of the regression post-processor from
 * ByteDance's "High-resolution Piano Transcription with Pedals by Regressing Onset and Offset
 * Times" (Kong et al., 2020; code Apache-2.0, https://github.com/bytedance/piano_transcription).
 *
 * The network predicts, for each of the 88 keys at 100 frames per second, how close each frame
 * is to a note's onset and offset (regression targets peaking at the exact time), whether the key
 * is sounding, and the strike velocity. Peaks in the onset curve become notes; the sub-frame
 * position of the peak gives ~1 ms timing.
 */
import type { NoteEvent } from '../music/types';
import { assignHands } from './hands';

export const PIANO_FPS = 100;
export const PIANO_SAMPLE_RATE = 16000;
const N_KEYS = 88;
const BEGIN_NOTE = 21;
/** A note with no detected end is cut after this many frames (6 s), as in the reference. */
const MAX_NOTE_FRAMES = 600;

export interface PianoPosteriorgram {
  engine: 'piano';
  nFrames: number;
  /** All row-major [nFrames × 88], 0..1. */
  frames: Float32Array;
  onsets: Float32Array;
  offsets: Float32Array;
  velocities: Float32Array;
}

export interface PianoThresholds {
  onset: number;
  offset: number;
  frame: number;
  /** Notes shorter than `blipLength` seconds and quieter than this are dropped (hammer thumps, resonance). */
  blipVelocity: number;
  blipLength: number;
}

/** Sensitivity 0.5 reproduces the reference thresholds (onset 0.3, offset 0.3, frame 0.1). */
export function pianoThresholdsFor(sensitivity: number): PianoThresholds {
  const s = Math.max(0, Math.min(1, sensitivity));
  return { onset: 0.5 - 0.4 * s, offset: 0.3, frame: 0.1, blipVelocity: 0.55 - 0.3 * s, blipLength: 0.1 };
}

interface Peak {
  on: Uint8Array;
  shift: Float32Array;
}

/** Find frames where a regression curve has a local, monotonic peak above `threshold`, plus the sub-frame shift. */
function peaks(reg: Float32Array, nFrames: number, key: number, threshold: number, neighbour: number): Peak {
  const on = new Uint8Array(nFrames);
  const shift = new Float32Array(nFrames);
  const x = (n: number) => reg[n * N_KEYS + key];
  for (let n = neighbour; n < nFrames - neighbour; n++) {
    const v = x(n);
    if (v <= threshold) continue;
    let monotonic = true;
    for (let i = 0; i < neighbour && monotonic; i++) {
      if (x(n - i) < x(n - i - 1) || x(n + i) < x(n + i + 1)) monotonic = false;
    }
    if (!monotonic) continue;
    on[n] = 1;
    const prev = x(n - 1);
    const next = x(n + 1);
    // Section III-D of the paper: fit the peak's position between frames.
    const denom = prev > next ? v - next : v - prev;
    shift[n] = denom > 0 ? (next - prev) / denom / 2 : 0;
  }
  return { on, shift };
}

export interface PianoNote {
  pitch: number;
  start: number;
  end: number;
  /** 0..1 */
  velocity: number;
}

/** Decode the network output into notes (seconds), without hand assignment. */
export function decodePianoNotes(post: PianoPosteriorgram, t: PianoThresholds): PianoNote[] {
  const { nFrames, frames, onsets, offsets, velocities } = post;
  const out: PianoNote[] = [];
  for (let key = 0; key < N_KEYS; key++) {
    const onset = peaks(onsets, nFrames, key, t.onset, 2);
    const offset = peaks(offsets, nFrames, key, t.offset, 4);
    const at = (m: Float32Array, i: number) => m[i * N_KEYS + key];
    let bgn = -1;
    let frameGone = -1;
    let offsetAt = -1;
    const emit = (fin: number, offShift: number) => {
      out.push({
        pitch: key + BEGIN_NOTE,
        start: (bgn + onset.shift[bgn]) / PIANO_FPS,
        end: (fin + offShift) / PIANO_FPS,
        velocity: at(velocities, bgn),
      });
      bgn = frameGone = offsetAt = -1;
    };
    for (let i = 0; i < nFrames; i++) {
      if (onset.on[i]) {
        // A new onset while a note is still held (e.g. pedal down, key re-struck).
        if (bgn >= 0) emit(Math.max(i - 1, 0), 0);
        bgn = i;
      }
      if (bgn < 0 || i <= bgn) continue;
      if (frameGone < 0 && at(frames, i) <= t.frame) frameGone = i;
      if (offsetAt < 0 && offset.on[i]) offsetAt = i;
      if (frameGone >= 0) {
        const fin = offsetAt >= 0 && offsetAt - bgn > frameGone - offsetAt ? offsetAt : frameGone;
        emit(fin, offset.shift[fin]);
      } else if (i - bgn >= MAX_NOTE_FRAMES || i === nFrames - 1) {
        emit(i, offset.shift[i]);
      }
    }
  }
  return out.sort((a, b) => a.start - b.start || a.pitch - b.pitch);
}

/** Network output → clean, hand-assigned note events. */
export function pianoNotesToEvents(post: PianoPosteriorgram, sensitivity: number): NoteEvent[] {
  const t = pianoThresholdsFor(sensitivity);
  const notes = decodePianoNotes(post, t)
    // A real key press rings for a while; a quiet note that dies within 0.1 s is almost always the
    // thump of another key's hammer or string resonance.
    .filter((n) => !(n.end - n.start < t.blipLength && n.velocity < t.blipVelocity))
    .map((n) => ({
      pitch: n.pitch,
      start: Math.max(0, n.start),
      end: Math.max(n.end, n.start + 0.03),
      velocity: Math.max(0.05, Math.min(1, n.velocity)),
      hand: 'R' as const,
    }))
    .filter((n) => n.pitch >= 21 && n.pitch <= 108);
  return assignHands(notes);
}

// ---------------------------------------------------------------------------------------------
// Segmenting: the network sees 10 s at a time. Segments overlap and only their middles are kept,
// so every kept frame had context on both sides.

export const SEGMENT_SAMPLES = PIANO_SAMPLE_RATE * 10; // 160 000
export const SEGMENT_FRAMES = SEGMENT_SAMPLES / 160 + 1; // 1001 (centre-padded STFT)
/** Frames trimmed from each side of an inner segment edge. */
export const SEGMENT_TRIM = 100; // 1 s
/** Hop between segment starts, in frames (= samples / 160). */
export const SEGMENT_HOP_FRAMES = SEGMENT_FRAMES - 1 - 2 * SEGMENT_TRIM; // 800 → 8 s

export function pianoSegmentCount(samples: number): number {
  const frames = Math.ceil(samples / 160);
  if (frames <= SEGMENT_FRAMES - 1) return 1;
  return 1 + Math.ceil((frames - (SEGMENT_FRAMES - 1 - SEGMENT_TRIM)) / SEGMENT_HOP_FRAMES);
}

/** Sample offset where segment `index` starts. */
export function pianoSegmentStart(index: number): number {
  return index * SEGMENT_HOP_FRAMES * 160;
}

/**
 * Copy the frames of segment `index` that we keep into `dest` ([totalFrames × 88]).
 * The first segment keeps its start, the last keeps its end, the rest keep their middles.
 */
export function placeSegment(seg: Float32Array, index: number, count: number, dest: Float32Array, totalFrames: number) {
  const startFrame = index * SEGMENT_HOP_FRAMES;
  const from = index === 0 ? 0 : SEGMENT_TRIM;
  const to = index === count - 1 ? SEGMENT_FRAMES - 1 : SEGMENT_FRAMES - 1 - SEGMENT_TRIM;
  for (let f = from; f < to; f++) {
    const row = startFrame + f;
    if (row >= totalFrames) break;
    dest.set(seg.subarray(f * N_KEYS, (f + 1) * N_KEYS), row * N_KEYS);
  }
}
