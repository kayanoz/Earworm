import { pc, pcName, type PitchClass } from './notes';

export type ChordFamily =
  | 'major'
  | 'minor'
  | 'dominant'
  | 'diminished'
  | 'half-diminished'
  | 'augmented'
  | 'suspended'
  | 'power';

export interface ChordQuality {
  id: string;
  /** Suffix appended to the root, e.g. "m7". */
  symbol: string;
  /** Human name, e.g. "minor seventh". */
  name: string;
  intervals: number[];
  family: ChordFamily;
  /** Intervals that may be omitted without changing the identity (usually the 5th). */
  optional?: number[];
}

/**
 * Ordered roughly from simple → complex. When two templates score equally,
 * the simpler (earlier) one wins.
 */
export const QUALITIES: ChordQuality[] = [
  { id: 'maj', symbol: '', name: 'major triad', intervals: [0, 4, 7], family: 'major' },
  { id: 'min', symbol: 'm', name: 'minor triad', intervals: [0, 3, 7], family: 'minor' },
  { id: '5', symbol: '5', name: 'power chord', intervals: [0, 7], family: 'power' },
  { id: 'dim', symbol: '°', name: 'diminished triad', intervals: [0, 3, 6], family: 'diminished' },
  { id: 'aug', symbol: '+', name: 'augmented triad', intervals: [0, 4, 8], family: 'augmented' },
  { id: 'sus4', symbol: 'sus4', name: 'suspended 4th', intervals: [0, 5, 7], family: 'suspended' },
  { id: 'sus2', symbol: 'sus2', name: 'suspended 2nd', intervals: [0, 2, 7], family: 'suspended' },
  { id: '7', symbol: '7', name: 'dominant seventh', intervals: [0, 4, 7, 10], family: 'dominant', optional: [7] },
  { id: 'maj7', symbol: 'maj7', name: 'major seventh', intervals: [0, 4, 7, 11], family: 'major', optional: [7] },
  { id: 'm7', symbol: 'm7', name: 'minor seventh', intervals: [0, 3, 7, 10], family: 'minor', optional: [7] },
  { id: '6', symbol: '6', name: 'major sixth', intervals: [0, 4, 7, 9], family: 'major', optional: [7] },
  { id: 'm6', symbol: 'm6', name: 'minor sixth', intervals: [0, 3, 7, 9], family: 'minor', optional: [7] },
  { id: 'm7b5', symbol: 'm7♭5', name: 'half-diminished seventh', intervals: [0, 3, 6, 10], family: 'half-diminished' },
  { id: 'dim7', symbol: '°7', name: 'diminished seventh', intervals: [0, 3, 6, 9], family: 'diminished' },
  { id: '7sus4', symbol: '7sus4', name: 'dominant 7 sus4', intervals: [0, 5, 7, 10], family: 'suspended', optional: [7] },
  { id: 'add9', symbol: 'add9', name: 'major add 9', intervals: [0, 2, 4, 7], family: 'major', optional: [7] },
  { id: 'madd9', symbol: 'm(add9)', name: 'minor add 9', intervals: [0, 2, 3, 7], family: 'minor', optional: [7] },
  { id: 'mmaj7', symbol: 'm(maj7)', name: 'minor-major seventh', intervals: [0, 3, 7, 11], family: 'minor', optional: [7] },
  { id: '7#5', symbol: '7♯5', name: 'augmented seventh', intervals: [0, 4, 8, 10], family: 'dominant' },
  { id: 'maj7#5', symbol: 'maj7♯5', name: 'augmented major seventh', intervals: [0, 4, 8, 11], family: 'augmented' },
  { id: '69', symbol: '6/9', name: 'six-nine', intervals: [0, 2, 4, 7, 9], family: 'major', optional: [7] },
  { id: 'maj9', symbol: 'maj9', name: 'major ninth', intervals: [0, 2, 4, 7, 11], family: 'major', optional: [7] },
  { id: '9', symbol: '9', name: 'dominant ninth', intervals: [0, 2, 4, 7, 10], family: 'dominant', optional: [7] },
  { id: 'm9', symbol: 'm9', name: 'minor ninth', intervals: [0, 2, 3, 7, 10], family: 'minor', optional: [7] },
  { id: '9sus4', symbol: '9sus4', name: 'dominant 9 sus4 (the "11" chord)', intervals: [0, 2, 5, 7, 10], family: 'suspended', optional: [7, 2] },
  { id: 'm11', symbol: 'm11', name: 'minor eleventh', intervals: [0, 3, 5, 7, 10], family: 'minor', optional: [7] },
  { id: '7b9', symbol: '7♭9', name: 'dominant flat nine', intervals: [0, 1, 4, 7, 10], family: 'dominant', optional: [7] },
  { id: '7#9', symbol: '7♯9', name: 'dominant sharp nine', intervals: [0, 3, 4, 7, 10], family: 'dominant', optional: [7] },
  { id: '7#11', symbol: '7♯11', name: 'Lydian dominant', intervals: [0, 4, 6, 7, 10], family: 'dominant', optional: [7] },
  { id: '7b13', symbol: '7♭13', name: 'dominant flat thirteen', intervals: [0, 4, 7, 8, 10], family: 'dominant', optional: [7] },
  { id: '13', symbol: '13', name: 'dominant thirteenth', intervals: [0, 2, 4, 7, 9, 10], family: 'dominant', optional: [7, 2] },
  { id: 'maj7#11', symbol: 'maj7♯11', name: 'Lydian major seventh', intervals: [0, 4, 6, 7, 11], family: 'major', optional: [7] },
  { id: 'maj13', symbol: 'maj13', name: 'major thirteenth', intervals: [0, 2, 4, 7, 9, 11], family: 'major', optional: [7, 2] },
  { id: 'm13', symbol: 'm13', name: 'minor thirteenth', intervals: [0, 2, 3, 9, 10], family: 'minor' },
];

export const QUALITY_BY_ID: Record<string, ChordQuality> = Object.fromEntries(QUALITIES.map((q) => [q.id, q]));

export interface Chord {
  root: PitchClass;
  quality: string;
  bass: PitchClass;
}

export interface ChordGuess extends Chord {
  score: number;
}

const THIRD_INTERVALS = new Set([3, 4]);
const SEVENTH_INTERVALS = new Set([10, 11]);

function missingPenalty(interval: number, q: ChordQuality): number {
  if (q.optional?.includes(interval)) return 0.02;
  if (interval === 0) return 0.18;
  if (THIRD_INTERVALS.has(interval) && q.family !== 'suspended') return 0.22;
  if (SEVENTH_INTERVALS.has(interval)) return 0.16;
  if (interval === 7) return 0.06;
  return 0.14;
}

/**
 * Identify the chord best explaining a pitch-class weight profile.
 *
 * @param weights 12 non-negative weights (duration × velocity), any scale.
 * @param bass pitch class of the lowest sounding note, or null.
 * @param diatonic optional set of pitch classes in the current key – used as a gentle tie-breaker.
 */
export function identifyChord(
  weights: ArrayLike<number>,
  bass: PitchClass | null,
  diatonic?: Set<PitchClass>,
): ChordGuess | null {
  let total = 0;
  for (let i = 0; i < 12; i++) total += weights[i];
  if (total <= 0) return null;
  const w = new Array<number>(12);
  for (let i = 0; i < 12; i++) w[i] = weights[i] / total;

  const active = w.filter((x) => x >= 0.03).length;
  if (active === 0) return null;

  let best: ChordGuess | null = null;
  for (let root = 0; root < 12; root++) {
    for (let qi = 0; qi < QUALITIES.length; qi++) {
      const q = QUALITIES[qi];
      // Power chords only when very little else is sounding.
      if (q.id === '5' && active > 2) continue;
      const inChord = new Array<boolean>(12).fill(false);
      let score = 0;
      for (const iv of q.intervals) {
        const p = pc(root + iv);
        inChord[p] = true;
        const weight = w[p];
        if (weight < 0.025) score -= missingPenalty(iv, q);
        else score += weight * (iv === 0 ? 1.15 : THIRD_INTERVALS.has(iv) ? 1.1 : 1);
      }
      for (let p = 0; p < 12; p++) if (!inChord[p]) score -= w[p] * 0.85;
      if (bass !== null) {
        if (bass === root) score += 0.14;
        else if (inChord[bass]) score += 0.02; // inversion
        else score -= 0.05; // slash chord with foreign bass
      }
      score -= qi * 0.0012 + Math.max(0, q.intervals.length - (q.optional?.length ?? 0) - 3) * 0.012;
      if (diatonic) {
        const allDiatonic = q.intervals.every((iv) => diatonic.has(pc(root + iv)));
        if (allDiatonic) score += 0.03;
      }
      if (!best || score > best.score) {
        best = { root, quality: q.id, bass: bass ?? root, score };
      }
    }
  }
  return best;
}

export function chordSymbol(chord: Chord, useFlats = true): string {
  const q = QUALITY_BY_ID[chord.quality];
  const base = `${pcName(chord.root, useFlats)}${q?.symbol ?? ''}`;
  return chord.bass !== chord.root ? `${base}/${pcName(chord.bass, useFlats)}` : base;
}

export function chordFamily(chord: Chord): ChordFamily {
  return QUALITY_BY_ID[chord.quality]?.family ?? 'major';
}

export function chordPitchClasses(chord: Chord): PitchClass[] {
  const q = QUALITY_BY_ID[chord.quality];
  return (q?.intervals ?? [0, 4, 7]).map((iv) => pc(chord.root + iv));
}

export function sameChord(a: Chord | null, b: Chord | null): boolean {
  if (!a || !b) return a === b;
  return a.root === b.root && a.quality === b.quality && a.bass === b.bass;
}

/** True when the chord functions as a dominant (contains a major 3rd + minor 7th, or is a dim7). */
export function isDominantFunction(chord: Chord): boolean {
  const q = QUALITY_BY_ID[chord.quality];
  if (!q) return false;
  return q.family === 'dominant' || q.id === '7sus4' || q.id === '9sus4';
}

/** Describe the voicing of concrete MIDI notes relative to a chord. */
export function inversionName(chord: Chord): string | null {
  if (chord.bass === chord.root) return null;
  const iv = pc(chord.bass - chord.root);
  if (iv === 3 || iv === 4) return 'first inversion (3rd in the bass)';
  if (iv === 7 || iv === 6 || iv === 8) return 'second inversion (5th in the bass)';
  if (iv === 10 || iv === 11 || (iv === 9 && QUALITY_BY_ID[chord.quality]?.id === 'dim7'))
    return 'third inversion (7th in the bass)';
  return null;
}
