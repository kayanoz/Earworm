import { chordFamily, QUALITY_BY_ID, type Chord } from './chords';
import { pc, pcName, prefersFlats, type PitchClass } from './notes';

export type Mode = 'major' | 'minor';

export interface Key {
  tonic: PitchClass;
  mode: Mode;
}

export interface KeyResult extends Key {
  /** Pearson correlation of the winning profile, 0..1. */
  confidence: number;
  alternatives: (Key & { confidence: number })[];
}

// Krumhansl–Kessler key profiles.
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

export const MAJOR_SCALE = [0, 2, 4, 5, 7, 9, 11];
export const NATURAL_MINOR_SCALE = [0, 2, 3, 5, 7, 8, 10];

function correlation(a: number[], b: number[]): number {
  const n = a.length;
  const ma = a.reduce((s, x) => s + x, 0) / n;
  const mb = b.reduce((s, x) => s + x, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da === 0 || db === 0 ? 0 : num / Math.sqrt(da * db);
}

/** Estimate the key from a 12-bin pitch-class histogram. */
export function detectKey(histogram: ArrayLike<number>): KeyResult {
  const h = Array.from({ length: 12 }, (_, i) => histogram[i] ?? 0);
  const results: (Key & { confidence: number })[] = [];
  for (let tonic = 0; tonic < 12; tonic++) {
    const rotated = h.map((_, i) => h[(i + tonic) % 12]);
    results.push({ tonic, mode: 'major', confidence: correlation(rotated, MAJOR_PROFILE) });
    results.push({ tonic, mode: 'minor', confidence: correlation(rotated, MINOR_PROFILE) });
  }
  results.sort((a, b) => b.confidence - a.confidence);
  const [best, ...rest] = results;
  return { ...best, confidence: Math.max(0, best.confidence), alternatives: rest.slice(0, 3) };
}

export function keyName(key: Key): string {
  return `${pcName(key.tonic, keyUsesFlats(key))} ${key.mode}`;
}

export function keyUsesFlats(key: Key): boolean {
  return prefersFlats(key.tonic, key.mode);
}

export function scalePitchClasses(key: Key): Set<PitchClass> {
  const scale = key.mode === 'major' ? MAJOR_SCALE : NATURAL_MINOR_SCALE;
  const set = new Set(scale.map((s) => pc(key.tonic + s)));
  if (key.mode === 'minor') set.add(pc(key.tonic + 11)); // leading tone of harmonic minor
  return set;
}

export function relativeKey(key: Key): Key {
  return key.mode === 'major' ? { tonic: pc(key.tonic + 9), mode: 'minor' } : { tonic: pc(key.tonic + 3), mode: 'major' };
}

const NUMERALS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
/** Interval above the tonic → [accidental, degree index] using the major-scale reference (jazz/pop convention). */
const DEGREE_MAP: Record<number, [string, number]> = {
  0: ['', 0],
  1: ['♭', 1],
  2: ['', 1],
  3: ['♭', 2],
  4: ['', 2],
  5: ['', 3],
  6: ['♭', 4],
  7: ['', 4],
  8: ['♭', 5],
  9: ['', 5],
  10: ['♭', 6],
  11: ['', 6],
};

const NUMERAL_SUFFIX: Record<string, string> = {
  maj: '',
  min: '',
  '5': '5',
  dim: '°',
  aug: '+',
  sus4: 'sus4',
  sus2: 'sus2',
  '7': '7',
  maj7: 'maj7',
  m7: '7',
  '6': '6',
  m6: '6',
  m7b5: 'ø7',
  dim7: '°7',
  '7sus4': '7sus4',
  add9: 'add9',
  madd9: 'add9',
  mmaj7: '(maj7)',
  '7#5': '7♯5',
  'maj7#5': 'maj7♯5',
  '69': '6/9',
  maj9: 'maj9',
  '9': '9',
  m9: '9',
  '9sus4': '9sus4',
  m11: '11',
  '7b9': '7♭9',
  '7#9': '7♯9',
  '7#11': '7♯11',
  '7b13': '7♭13',
  '13': '13',
  'maj7#11': 'maj7♯11',
  maj13: 'maj13',
  m13: '13',
};

/** Roman-numeral label of a chord in a key, e.g. "ii7", "V7", "♭VII", "viiø7". */
export function romanNumeral(chord: Chord, key: Key): string {
  const interval = pc(chord.root - key.tonic);
  const family = chordFamily(chord);
  let [acc, idx] = DEGREE_MAP[interval];
  // Chromatic diminished chords lead up a half step, so they're raised degrees: E°7 in E♭ is ♯i°7, not ♭ii°7.
  if (family === 'diminished' && acc === '♭') [acc, idx] = ['♯', idx - 1];
  const lower = family === 'minor' || family === 'diminished' || family === 'half-diminished';
  const numeral = lower ? NUMERALS[idx].toLowerCase() : NUMERALS[idx];
  const suffix = NUMERAL_SUFFIX[chord.quality] ?? '';
  let out = `${acc}${numeral}${suffix}`;
  if (chord.bass !== chord.root) {
    const bassIv = pc(chord.bass - chord.root);
    const q = QUALITY_BY_ID[chord.quality];
    const inChord = q?.intervals.includes(bassIv);
    if (inChord) {
      // Figured-bass style inversion marks keep the numeral compact.
      if (bassIv === 3 || bassIv === 4) out += '⁶';
      else if (bassIv === 6 || bassIv === 7 || bassIv === 8) out += '⁶₄';
      else out += '²';
    } else {
      const [bAcc, bIdx] = DEGREE_MAP[pc(chord.bass - key.tonic)];
      out += `/${bAcc}${bIdx + 1}`;
    }
  }
  return out;
}

export type HarmonicFunction = 'tonic' | 'predominant' | 'dominant' | 'chromatic';

/** Classic tonic / predominant / dominant grouping. */
export function harmonicFunction(chord: Chord, key: Key): HarmonicFunction {
  const iv = pc(chord.root - key.tonic);
  const family = chordFamily(chord);
  if (key.mode === 'major') {
    if (iv === 0 || iv === 4 || (iv === 9 && family === 'minor')) return 'tonic';
    if (iv === 2 || iv === 5) return 'predominant';
    if (iv === 7 || iv === 11) return 'dominant';
  } else {
    if (iv === 0 || iv === 3 || iv === 8) return 'tonic';
    if (iv === 2 || iv === 5) return 'predominant';
    if (iv === 7 || iv === 10 || iv === 11) return 'dominant';
  }
  return 'chromatic';
}

/** True if every chord tone belongs to the key (major scale or harmonic/natural minor). */
export function isDiatonic(chord: Chord, key: Key): boolean {
  const scale = scalePitchClasses(key);
  const q = QUALITY_BY_ID[chord.quality];
  return (q?.intervals ?? [0, 4, 7]).every((iv) => scale.has(pc(chord.root + iv)));
}
