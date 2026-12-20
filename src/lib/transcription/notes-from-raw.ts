import type { NoteEvent } from '../music/types';
import { frameToTime, type RawNote } from './basic-pitch';
import { assignHands } from './hands';

export interface CleanupOptions {
  /** Drop notes quieter than this (0..1). */
  minVelocity?: number;
  minPitch?: number;
  maxPitch?: number;
  /** Merge held-note fragments and drop overtone ghosts (default true). */
  cleanup?: boolean;
}

/** Convert raw frame-indexed notes into timed, hand-assigned note events. */
export function rawToNoteEvents(raw: RawNote[], options: CleanupOptions = {}): NoteEvent[] {
  const { minVelocity = 0.12, minPitch = 21, maxPitch = 108, cleanup = true } = options;
  const inRange = raw.filter((n) => n.pitch >= minPitch && n.pitch <= maxPitch);
  const cleaned = cleanup ? dropOvertoneGhosts(mergeHeldFragments(inRange)) : inRange;
  const notes = cleaned
    .map((n) => ({
      pitch: n.pitch,
      start: Math.max(0, frameToTime(n.startFrame)),
      end: frameToTime(n.endFrame),
      // Model amplitudes cluster in 0.3..0.8; stretch to a musical velocity range.
      velocity: Math.max(0, Math.min(1, (n.amplitude - 0.25) / 0.55)),
      hand: 'R' as const,
    }))
    .filter((n) => n.end > n.start && n.velocity >= minVelocity)
    .sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  return assignHands(mergeOverlaps(notes));
}

/** Frames (≈11.6 ms each) – see basic-pitch.ts. */
const FRAMES_PER_SECOND = 22050 / 256;

/**
 * A held chord that fades can dip below the detection threshold and be picked up again as a
 * second, "new" note of the same pitch. A real re-strike has a sharp attack in the model's onset
 * output; a fragment doesn't. Merge weak-attack notes back into the note they continue.
 */
export function mergeHeldFragments(raw: RawNote[], maxGap = 0.3, weakAttack = 0.7): RawNote[] {
  const sorted = [...raw].sort((a, b) => a.startFrame - b.startFrame);
  const last = new Map<number, RawNote>();
  const out: RawNote[] = [];
  const gapFrames = maxGap * FRAMES_PER_SECOND;
  for (const n of sorted) {
    const prev = last.get(n.pitch);
    if (prev && n.onset !== undefined && n.onset < weakAttack && n.startFrame - prev.endFrame <= gapFrames) {
      prev.endFrame = Math.max(prev.endFrame, n.endFrame);
      continue;
    }
    const copy = { ...n };
    last.set(n.pitch, copy);
    out.push(copy);
  }
  return out;
}

/**
 * The model hears a struck note's 3rd and 4th harmonics (an octave + fifth and two octaves up)
 * as extra notes. Drop such a note when it starts with a stronger note at the fundamental and is
 * clearly quieter, or clearly weaker in attack. Plain octaves are left alone – pianists double
 * octaves all the time and the evidence can't tell them apart.
 */
export function dropOvertoneGhosts(raw: RawNote[], maxAmpRatio = 0.6, maxAttackRatio = 0.75): RawNote[] {
  const sync = 0.05 * FRAMES_PER_SECOND;
  return raw.filter((n) =>
    !raw.some((f) => {
      const interval = n.pitch - f.pitch;
      if (interval !== 19 && interval !== 24) return false;
      if (Math.abs(f.startFrame - n.startFrame) > sync) return false;
      const quieter = n.amplitude < f.amplitude * maxAmpRatio;
      const weakerAttack = n.onset !== undefined && f.onset !== undefined && n.onset < f.onset * maxAttackRatio;
      return quieter || weakerAttack;
    }),
  );
}

/** Merge same-pitch notes that overlap (common artefact at window seams). */
function mergeOverlaps(notes: NoteEvent[]): NoteEvent[] {
  const lastByPitch = new Map<number, NoteEvent>();
  const out: NoteEvent[] = [];
  for (const n of notes) {
    const prev = lastByPitch.get(n.pitch);
    if (prev && n.start < prev.end - 0.02) {
      prev.end = Math.max(prev.end, n.end);
      prev.velocity = Math.max(prev.velocity, n.velocity);
      continue;
    }
    const copy = { ...n };
    lastByPitch.set(n.pitch, copy);
    out.push(copy);
  }
  return out;
}
