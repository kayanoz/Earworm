import type { NoteEvent } from '../music/types';
import { outputToNotes, type Posteriorgram } from './basic-pitch';
import { rawToNoteEvents } from './notes-from-raw';
import { pianoNotesToEvents, type PianoPosteriorgram } from './piano-regress';

/** Default sensitivity reproduces Basic Pitch's own defaults (onset 0.5, frame 0.3, 11 frames). */
export const DEFAULT_SENSITIVITY = 0.5;

export function thresholdsFor(sensitivity: number) {
  const s = Math.max(0, Math.min(1, sensitivity));
  return {
    onsetThreshold: 0.7 - 0.4 * s,
    frameThreshold: 0.4 - 0.2 * s,
    minNoteLength: Math.round(14 - 6 * s),
    minVelocity: 0.2 - 0.16 * s,
  };
}

/** Turn a model posteriorgram into clean, hand-assigned note events. */
export function notesFromPosteriorgram(post: Posteriorgram | PianoPosteriorgram, sensitivity = DEFAULT_SENSITIVITY): NoteEvent[] {
  if ('engine' in post && post.engine === 'piano') return pianoNotesToEvents(post, sensitivity);
  const t = thresholdsFor(sensitivity);
  const raw = outputToNotes(post, {
    onsetThreshold: t.onsetThreshold,
    frameThreshold: t.frameThreshold,
    minNoteLength: t.minNoteLength,
  });
  return rawToNoteEvents(raw, { minVelocity: t.minVelocity });
}
