import type { NoteEvent } from '../music/types';
import { frameToTime, type RawNote } from './basic-pitch';
import { assignHands } from './hands';

export interface CleanupOptions {
  /** Drop notes quieter than this (0..1). */
  minVelocity?: number;
  minPitch?: number;
  maxPitch?: number;
}

/** Convert raw frame-indexed notes into timed, hand-assigned note events. */
export function rawToNoteEvents(raw: RawNote[], options: CleanupOptions = {}): NoteEvent[] {
  const { minVelocity = 0.12, minPitch = 21, maxPitch = 108 } = options;
  const notes = raw
    .filter((n) => n.pitch >= minPitch && n.pitch <= maxPitch)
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
