/**
 * Pitch utilities: MIDI numbers, pitch classes and context-aware spelling.
 *
 * MIDI 60 = middle C (C4). Pitch class 0 = C … 11 = B.
 */

export type PitchClass = number; // 0..11

export const SHARP_NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const;
export const FLAT_NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'] as const;
export const SOLFEGE = ['Do', 'Di', 'Re', 'Me', 'Mi', 'Fa', 'Fi', 'Sol', 'Le', 'La', 'Te', 'Ti'] as const;

export const PIANO_LOW = 21; // A0
export const PIANO_HIGH = 108; // C8

export function pc(midi: number): PitchClass {
  return ((midi % 12) + 12) % 12;
}

export function octaveOf(midi: number): number {
  return Math.floor(midi / 12) - 1;
}

export function isBlackKey(midi: number): boolean {
  const p = pc(midi);
  return p === 1 || p === 3 || p === 6 || p === 8 || p === 10;
}

/** Keys whose signatures use flats. Index = tonic pitch class. */
const FLAT_MAJOR_TONICS = new Set([5, 10, 3, 8, 1, 6]); // F Bb Eb Ab Db Gb
const FLAT_MINOR_TONICS = new Set([2, 7, 0, 5, 10, 3]); // Dm Gm Cm Fm Bbm Ebm

export function prefersFlats(tonic: PitchClass, mode: 'major' | 'minor'): boolean {
  return mode === 'major' ? FLAT_MAJOR_TONICS.has(tonic) : FLAT_MINOR_TONICS.has(tonic);
}

export function pcName(p: PitchClass, useFlats = true): string {
  return (useFlats ? FLAT_NAMES : SHARP_NAMES)[pc(p)];
}

export function midiName(midi: number, useFlats = true): string {
  return `${pcName(midi, useFlats)}${octaveOf(midi)}`;
}

/** Plain ASCII variant for file names / MIDI meta text. */
export function asciiName(name: string): string {
  return name.replace(/♯/g, '#').replace(/♭/g, 'b');
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/** Smallest signed distance between two pitch classes, in semitones (-6..6). */
export function pcDistance(from: PitchClass, to: PitchClass): number {
  let d = pc(to - from);
  if (d > 6) d -= 12;
  return d;
}

export const INTERVAL_NAMES: Record<number, string> = {
  0: 'unison',
  1: 'minor 2nd',
  2: 'major 2nd',
  3: 'minor 3rd',
  4: 'major 3rd',
  5: 'perfect 4th',
  6: 'tritone',
  7: 'perfect 5th',
  8: 'minor 6th',
  9: 'major 6th',
  10: 'minor 7th',
  11: 'major 7th',
  12: 'octave',
};

/** Degree labels relative to a chord root (used to describe voicings). */
export const CHORD_DEGREE_LABELS: Record<number, string> = {
  0: 'R',
  1: '♭9',
  2: '9',
  3: '♭3',
  4: '3',
  5: '11',
  6: '♯11',
  7: '5',
  8: '♭13',
  9: '13',
  10: '♭7',
  11: '7',
};

/** Same as above but for chords where the interval functions as a chord tone (e.g. 6 chords, dim). */
export function degreeLabel(intervalFromRoot: number, quality?: string): string {
  const i = pc(intervalFromRoot);
  if (quality) {
    if (i === 9 && (quality === '6' || quality === 'm6' || quality === '6/9')) return '6';
    if (i === 9 && quality === 'dim7') return '°7';
    if (i === 6 && (quality.includes('dim') || quality.includes('ø') || quality === 'm7♭5')) return '♭5';
    if (i === 8 && (quality.includes('aug') || quality.includes('+') || quality.includes('♯5'))) return '♯5';
    if (i === 5 && quality.includes('sus4')) return '4';
    if (i === 2 && (quality.includes('sus2') || quality.includes('add9'))) return quality.includes('sus2') ? '2' : '9';
  }
  return CHORD_DEGREE_LABELS[i];
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
