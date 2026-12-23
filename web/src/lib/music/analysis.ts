import { chordFamily, chordPitchClasses, chordSymbol, identifyChord, inversionName, QUALITY_BY_ID, sameChord, type Chord } from './chords';
import { CONCEPT_BY_ID } from './concepts';
import {
  detectKey,
  harmonicFunction,
  isDiatonic,
  keyName,
  keyUsesFlats,
  romanNumeral,
  scalePitchClasses,
  type HarmonicFunction,
  type Key,
  type KeyResult,
} from './key';
import { degreeLabel, INTERVAL_NAMES, midiName, pc, pcName, spellChordMidi, spellChordTone, type PitchClass } from './notes';
import { barBeatAt, estimateTempo, type TempoResult } from './tempo';
import type { NoteEvent } from './types';

export interface ChordSegment {
  index: number;
  start: number;
  end: number;
  chord: Chord;
  symbol: string;
  roman: string;
  fn: HarmonicFunction;
  key: Key;
  /** Normalised template-fit score (higher = clearer). */
  score: number;
  /** MIDI notes struck at (or just after) the chord change. */
  voicing: number[];
}

export type MomentKind = 'progression' | 'chord' | 'voicing' | 'lick' | 'technique';

export interface Moment {
  id: string;
  conceptId: string;
  kind: MomentKind;
  start: number;
  end: number;
  title: string;
  /** e.g. "Dm9 → G13 → Cmaj9" */
  chords?: string;
  /** e.g. "ii9 → V13 → Imaj9" */
  numerals?: string;
  explanation: string[];
  tip?: string;
  /** 0..1 – used to rank highlights. */
  importance: number;
  /** Notes to display/play for licks & voicings. */
  notes?: number[];
}

export interface SongStats {
  noteCount: number;
  duration: number;
  lowest: number;
  highest: number;
  notesPerSecond: number;
  polyphony: number;
  uniqueChords: number;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced' | 'Pro';
  difficultyScore: number;
  leftHandShare: number;
}

export interface KeyRegion {
  start: number;
  end: number;
  key: Key;
}

export interface SongAnalysis {
  duration: number;
  key: KeyResult;
  tempo: TempoResult;
  chords: ChordSegment[];
  keyRegions: KeyRegion[];
  moments: Moment[];
  stats: SongStats;
  summary: string[];
  useFlats: boolean;
}

// ---------------------------------------------------------------------------
// Pitch-class profiling
// ---------------------------------------------------------------------------

interface Profile {
  weights: number[];
  bass: number | null; // MIDI
  total: number;
}

function profileWindow(notes: NoteEvent[], a: number, b: number, beat: number): Profile {
  const weights = new Array<number>(12).fill(0);
  let total = 0;
  let lowest: number | null = null;
  let downbeatBass: number | null = null;
  const len = Math.max(1e-3, b - a);
  const head = Math.min(0.25, len * 0.2);
  for (const n of notes) {
    if (n.start >= b) break;
    if (n.end <= a) continue;
    const ov = Math.min(n.end, b) - Math.max(n.start, a);
    if (ov <= 0) continue;
    const dur = n.end - n.start;
    let w = ov * (0.5 + n.velocity);
    if (dur < beat * 0.4) w *= 0.4; // passing / ornamental tones
    if (n.hand === 'L') w *= 1.25;
    if (n.start >= a - 0.04) w *= 1.3; // struck inside the window
    weights[pc(n.pitch)] += w;
    total += w;
    if (ov / len >= 0.25 && dur >= beat * 0.3 && (lowest === null || n.pitch < lowest)) lowest = n.pitch;
    // The bass that defines a chord is the one sounding as the window begins.
    const soundingAtHead = n.start <= a + head && n.end >= a + head * 0.5 && dur >= beat * 0.3;
    if (soundingAtHead && (downbeatBass === null || n.pitch < downbeatBass)) downbeatBass = n.pitch;
  }
  return { weights, bass: downbeatBass ?? lowest, total };
}

/** Fraction of a profile's weight that falls on the chord's tones. */
function coverage(weights: number[], chord: Chord): number {
  let tot = 0;
  let inside = 0;
  const tones = new Set(chordPitchClasses(chord));
  for (let i = 0; i < 12; i++) {
    tot += weights[i];
    if (tones.has(i)) inside += weights[i];
  }
  return tot > 0 ? inside / tot : 0;
}

function histogram(notes: NoteEvent[]): number[] {
  const h = new Array<number>(12).fill(0);
  for (const n of notes) {
    const d = Math.min(2, n.end - n.start);
    h[pc(n.pitch)] += d * (0.5 + n.velocity) * (n.hand === 'L' ? 1.3 : 1);
  }
  return h;
}

// ---------------------------------------------------------------------------
// Chord segmentation
// ---------------------------------------------------------------------------

interface Window {
  start: number;
  end: number;
  chord: Chord | null;
  score: number;
  /** Absolute beat index (downbeats are multiples of beatsPerBar). */
  b0: number;
  /** Number of beats covered. */
  nb: number;
  weights: number[];
}

function chordFor(notes: NoteEvent[], a: number, b: number, beat: number, diatonic: Set<PitchClass>, minTotal: number, b0: number, nb: number): Window {
  const prof = profileWindow(notes, a, b, beat);
  const empty = { start: a, end: b, chord: null, score: 0, b0, nb, weights: prof.weights };
  if (prof.total < minTotal) return empty;
  const guess = identifyChord(prof.weights, prof.bass === null ? null : pc(prof.bass), diatonic);
  if (!guess) return empty;
  return { start: a, end: b, chord: { root: guess.root, quality: guess.quality, bass: guess.bass }, score: guess.score, b0, nb, weights: prof.weights };
}

/**
 * Hierarchically merge windows into groups of `groupBeats` aligned to the bar
 * grid. A group is merged when one chord explains it about as well as its
 * parts – this absorbs root–5th bass alternation and passing tones while
 * keeping genuine mid-bar chord changes.
 */
function mergeAligned(
  notes: NoteEvent[],
  windows: Window[],
  beat: number,
  diatonic: Set<PitchClass>,
  minTotal: number,
  groupBeats: number,
  tolerance: number,
): Window[] {
  const out: Window[] = [];
  let i = 0;
  while (i < windows.length) {
    const g = Math.floor(windows[i].b0 / groupBeats);
    let j = i;
    let beats = 0;
    while (j < windows.length && Math.floor(windows[j].b0 / groupBeats) === g) {
      beats += windows[j].nb;
      j++;
    }
    const group = windows.slice(i, j);
    i = j;
    if (group.length < 2 || beats !== groupBeats || group[0].b0 !== g * groupBeats) {
      out.push(...group);
      continue;
    }
    const first = group[0];
    const last = group[group.length - 1];
    if (group.every((w) => sameChord(w.chord, first.chord))) {
      out.push({ ...first, end: last.end, nb: beats, score: Math.max(...group.map((w) => w.score)) });
      continue;
    }
    if (group.some((w) => !w.chord)) {
      out.push(...group);
      continue;
    }
    const merged = chordFor(notes, first.start, last.end, beat, diatonic, minTotal * groupBeats, first.b0, beats);
    const childMean = group.reduce((s, w) => s + w.score * w.nb, 0) / beats;
    const mergedTones = merged.chord ? new Set(chordPitchClasses(merged.chord)) : null;
    const sameHarmony =
      mergedTones !== null &&
      group.every(
        (w) =>
          coverage(w.weights, merged.chord!) >= 0.8 &&
          w.chord !== null &&
          chordPitchClasses(w.chord).every((p, idx) => mergedTones.has(p) || (idx > 0 && pc(p - w.chord!.root) === 7)),
      );
    if (merged.chord && (sameHarmony || (tolerance > 0 && merged.score >= childMean - tolerance))) out.push(merged);
    else out.push(...group);
  }
  return out;
}

function voicingAt(notes: NoteEvent[], start: number, end: number): number[] {
  const window = Math.min(0.35, (end - start) * 0.5);
  const struck = notes.filter((n) => n.start >= start - 0.06 && n.start <= start + window).map((n) => n.pitch);
  const sustained = notes.filter((n) => n.start < start - 0.06 && n.end > start + 0.1).map((n) => n.pitch);
  return Array.from(new Set([...struck, ...sustained])).sort((a, b) => a - b);
}

// ---------------------------------------------------------------------------
// Explanations
// ---------------------------------------------------------------------------

function rootMotionText(a: Chord, b: Chord, flats: boolean): string {
  const iv = pc(b.root - a.root);
  const from = pcName(a.root, flats);
  const to = pcName(b.root, flats);
  switch (iv) {
    case 0:
      return `The root stays on ${from} while the colour changes.`;
    case 5:
      return `The root falls a 5th (${from} → ${to}) – the strongest gravitational pull in tonal harmony.`;
    case 7:
      return `The root rises a 5th (${from} → ${to}), a bright, opening-up motion.`;
    case 1:
      return `The root climbs a half step (${from} → ${to}) – a chromatic lift that adds urgency.`;
    case 11:
      return `The root slides down a half step (${from} → ${to}) – smooth chromatic motion.`;
    case 2:
      return `The root steps up a whole tone (${from} → ${to}).`;
    case 10:
      return `The root steps down a whole tone (${from} → ${to}).`;
    case 3:
    case 4:
    case 8:
    case 9:
      return `The roots are a ${INTERVAL_NAMES[iv <= 6 ? iv : 12 - iv]} apart (${from} → ${to}) – a “third relation” that shares notes between chords.`;
    default:
      return `The root jumps a tritone (${from} → ${to}) – the most distant relationship possible.`;
  }
}

function chordTones(chord: Chord): { third: PitchClass | null; seventh: PitchClass | null } {
  const q = QUALITY_BY_ID[chord.quality];
  const ivs = q?.intervals ?? [0, 4, 7];
  const third = ivs.includes(4) ? 4 : ivs.includes(3) ? 3 : null;
  const seventh = ivs.includes(10) ? 10 : ivs.includes(11) ? 11 : chord.quality === 'dim7' ? 9 : null;
  return {
    third: third === null ? null : pc(chord.root + third),
    seventh: seventh === null ? null : pc(chord.root + seventh),
  };
}

function guideToneText(a: Chord, b: Chord, aSym: string, bSym: string, flats: boolean): string | null {
  const ga = chordTones(a);
  const gb = chordTones(b);
  const moves: string[] = [];
  const describe = (from: PitchClass | null, fromLabel: string, to: PitchClass | null, toLabel: string) => {
    if (from === null || to === null) return;
    const d = pc(to - from);
    const dist = d > 6 ? d - 12 : d;
    if (dist === 0) moves.push(`the ${fromLabel} of ${aSym} (${pcName(from, flats)}) stays put and becomes the ${toLabel} of ${bSym}`);
    else if (Math.abs(dist) <= 2)
      moves.push(
        `the ${fromLabel} of ${aSym} (${pcName(from, flats)}) ${dist < 0 ? 'falls' : 'rises'} a ${Math.abs(dist) === 1 ? 'half' : 'whole'} step to ${pcName(to, flats)}, the ${toLabel} of ${bSym}`,
      );
  };
  describe(ga.seventh, '7th', gb.third, '3rd');
  describe(ga.third, '3rd', gb.seventh, '7th');
  if (moves.length === 0) return null;
  const text = moves.join(', and ');
  return `Guide-tone voice-leading: ${text}.`;
}

function commonToneText(a: Chord, b: Chord, flats: boolean): string | null {
  const pa = new Set(chordPitchClasses(a));
  const shared = chordPitchClasses(b).filter((p) => pa.has(p));
  if (shared.length === 0) return null;
  return `${shared.length === 1 ? 'One common tone' : `${shared.length} common tones`} (${shared.map((p) => pcName(p, flats)).join(', ')}) ${shared.length === 1 ? 'ties' : 'tie'} the two chords together.`;
}

function spellChord(chord: Chord, flats: boolean): string {
  const q = QUALITY_BY_ID[chord.quality];
  const ivs = q?.intervals ?? [0, 4, 7];
  // Stacking order: R–3–5–7, then tensions 9–11–13.
  const rank = (iv: number) => {
    const label = degreeLabel(iv, q?.symbol);
    return label === 'R' ? 1 : parseInt(label.replace(/\D/g, ''), 10) || iv;
  };
  const sorted = [...ivs].sort((x, y) => rank(x) - rank(y) || x - y);
  const names = sorted.map((iv) => spellChordTone(chord.root, iv, q?.symbol, flats)).join('–');
  const degrees = sorted.map((iv) => degreeLabel(iv, q?.symbol)).join('–');
  return `${names} (${degrees})`;
}

function describeVoicing(voicing: number[], chord: Chord, flats: boolean): string {
  if (voicing.length === 0) return '';
  const q = QUALITY_BY_ID[chord.quality];
  const labels = voicing.map((m) => `${spellChordMidi(m, chord.root, q?.symbol, flats)} (${degreeLabel(m - chord.root, q?.symbol)})`);
  return `As played, bottom to top: ${labels.join(' · ')}.`;
}

const FUNCTION_TEXT: Record<HarmonicFunction, string> = {
  tonic: 'It has tonic function – a point of rest.',
  predominant: 'It has predominant function – it moves the music away from home and sets up the dominant.',
  dominant: 'It has dominant function – it creates tension that wants to resolve.',
  chromatic: 'It sits outside the key’s diatonic chords, adding colour or pointing somewhere new.',
};

export interface ChordExplanation {
  headline: string;
  lines: string[];
  conceptIds: string[];
}

/** Explain a single chord in context – used by the player's "Now playing" card. */
export function explainChord(analysis: SongAnalysis, index: number): ChordExplanation | null {
  const seg = analysis.chords[index];
  if (!seg) return null;
  const flats = keyUsesFlats(seg.key);
  const q = QUALITY_BY_ID[seg.chord.quality];
  const lines: string[] = [];
  const conceptIds: string[] = [];
  lines.push(`${seg.symbol} is a ${pcName(seg.chord.root, flats)} ${q?.name ?? 'chord'}: ${spellChord(seg.chord, flats)}.`);
  const inv = inversionName(seg.chord);
  if (inv) {
    lines.push(`It’s voiced in ${inv}, which smooths out the bass line.`);
    conceptIds.push('inversions');
  }
  lines.push(`In ${keyName(seg.key)} it is ${seg.roman}. ${FUNCTION_TEXT[seg.fn]}`);
  const voicingText = describeVoicing(seg.voicing, seg.chord, flats);
  if (voicingText) lines.push(voicingText);
  const next = analysis.chords[index + 1];
  if (next && !sameChord(seg.chord, next.chord)) {
    lines.push(`Next: ${next.symbol} (${next.roman}). ${rootMotionText(seg.chord, next.chord, flats)}`);
    const gt = guideToneText(seg.chord, next.chord, seg.symbol, next.symbol, flats);
    if (gt) lines.push(gt);
    else {
      const ct = commonToneText(seg.chord, next.chord, flats);
      if (ct) lines.push(ct);
    }
  }
  if (q && q.intervals.length >= 5) conceptIds.push(q.family === 'dominant' && /[♭♯]/.test(q.symbol) ? 'altered-dominant' : 'extended-chords');
  for (const m of analysis.moments) {
    if (m.start <= seg.start + 0.01 && m.end >= seg.end - 0.01 && !conceptIds.includes(m.conceptId)) conceptIds.push(m.conceptId);
  }
  conceptIds.push('harmonic-function');
  return {
    headline: `${seg.symbol}  ·  ${seg.roman}`,
    lines,
    conceptIds: Array.from(new Set(conceptIds)).filter((id) => CONCEPT_BY_ID[id]),
  };
}

// ---------------------------------------------------------------------------
// Pattern detection
// ---------------------------------------------------------------------------

const isMinorish = (c: Chord) => {
  const f = chordFamily(c);
  return f === 'minor' || f === 'half-diminished';
};
const isDominant = (c: Chord) => chordFamily(c) === 'dominant' || c.quality === '7sus4' || c.quality === '9sus4';
const isVLike = (c: Chord) => isDominant(c) || c.quality === 'maj' || c.quality === 'sus4' || c.quality === 'add9';
const isTarget = (c: Chord) => {
  const f = chordFamily(c);
  return f === 'major' || f === 'minor';
};
const isMajorish = (c: Chord) => {
  const f = chordFamily(c);
  return f === 'major' || f === 'dominant';
};

function arrow(segs: ChordSegment[], field: 'symbol' | 'roman'): string {
  return segs.map((s) => s[field]).join(' → ');
}

interface Builder {
  moments: Moment[];
  used: Set<string>;
  counter: number;
}

function push(b: Builder, m: Omit<Moment, 'id'>): void {
  b.moments.push({ ...m, id: `${m.conceptId}-${b.counter++}` });
}

function detectProgressions(b: Builder, segs: ChordSegment[], flats: (k: Key) => boolean): void {
  const n = segs.length;
  const consumed = new Set<number>(); // indices of the "V" of ii–V(–I)s, to avoid duplicate cadences
  let cadenceCount = 0;
  let secondaryCount = 0;

  for (let i = 0; i < n; i++) {
    const a = segs[i];
    const bb = segs[i + 1];
    if (!bb) break;
    // A dominant often spans several segments (e.g. B♭9sus4 → B♭13); look past them.
    let ci = i + 2;
    while (ci < n && segs[ci].chord.root === bb.chord.root && isVLike(segs[ci].chord)) ci++;
    const c = segs[ci];
    const vRun = segs.slice(i + 1, ci);
    const fl = flats(a.key);

    // ii–V–I and ii–♭II–I
    if (c && isMinorish(a.chord) && isTarget(c.chord)) {
      const ab = pc(bb.chord.root - a.chord.root);
      const bc = pc(c.chord.root - bb.chord.root);
      if (ab === 5 && isVLike(bb.chord) && bc === 5) {
        const targetKey: Key = { tonic: c.chord.root, mode: chordFamily(c.chord) === 'minor' ? 'minor' : 'major' };
        const home = targetKey.tonic === a.key.tonic;
        const minorVersion = targetKey.mode === 'minor' || a.chord.quality === 'm7b5';
        const gt = guideToneText(a.chord, bb.chord, a.symbol, bb.symbol, fl);
        const gt2 = guideToneText(bb.chord, c.chord, bb.symbol, c.symbol, fl);
        push(b, {
          conceptId: 'two-five-one',
          kind: 'progression',
          start: a.start,
          end: c.end,
          title: `${minorVersion ? 'Minor ii–V–i' : 'ii–V–I'} ${home ? `in ${keyName(a.key)}` : `into ${keyName(targetKey)}`}`,
          chords: arrow([a, ...vRun, c], 'symbol'),
          numerals: home ? arrow([a, ...vRun, c], 'roman') : `ii → V → ${targetKey.mode === 'minor' ? 'i' : 'I'} of ${pcName(targetKey.tonic, fl)}`,
          explanation: [
            `${a.symbol} (predominant) → ${bb.symbol} (dominant) → ${c.symbol} (tonic). The roots fall by 5ths: ${pcName(a.chord.root, fl)} → ${pcName(bb.chord.root, fl)} → ${pcName(c.chord.root, fl)}.`,
            ...(gt ? [gt] : []),
            ...(gt2 ? [gt2] : []),
            home
              ? 'Because it lands on the home chord, this is the song’s main cadence – the moment the harmony “arrives”.'
              : `Because it resolves to ${c.symbol} rather than the home chord, it briefly makes ${c.symbol} feel like a new tonic (a tonicization).`,
          ],
          tip: `Loop this at 50% speed and play just the 3rds and 7ths in your left hand.`,
          importance: home ? 0.95 : 0.85,
        });
        for (let k = i + 1; k < ci; k++) consumed.add(k);
        continue;
      }
      if (ab === 11 && isDominant(bb.chord) && bc === 11) {
        push(b, {
          conceptId: 'tritone-sub',
          kind: 'progression',
          start: a.start,
          end: c.end,
          title: `ii–♭II7–I with a tritone sub`,
          chords: arrow([a, bb, c], 'symbol'),
          numerals: arrow([a, bb, c], 'roman'),
          explanation: [
            `${bb.symbol} replaces the expected ${pcName(bb.chord.root + 6, fl)}7. Both dominants share the same tritone, so ${bb.symbol} still resolves to ${c.symbol} – but the bass now walks down chromatically: ${pcName(a.chord.root, fl)} → ${pcName(bb.chord.root, fl)} → ${pcName(c.chord.root, fl)}.`,
            'This slick half-step descent is a signature sound of jazz ballads, neo-soul and gospel.',
          ],
          tip: 'Keep the right hand voicing almost still; let the bass do the chromatic walking.',
          importance: 0.95,
        });
        consumed.add(i + 1);
        continue;
      }
      if (ab === 5 && isDominant(bb.chord) && !consumed.has(i + 1)) {
        push(b, {
          conceptId: 'two-five',
          kind: 'progression',
          start: a.start,
          end: bb.end,
          title: `ii–V that sidesteps its target`,
          chords: `${arrow([a, bb], 'symbol')} ⇢ ${c.symbol}`,
          numerals: arrow([a, bb, c], 'roman'),
          explanation: [
            `${a.symbol} → ${bb.symbol} is a ii–V pointing to ${pcName(bb.chord.root + 5, fl)}, but the music goes to ${c.symbol} instead. The unresolved expectation keeps the progression moving forward.`,
          ],
          importance: 0.6,
        });
        consumed.add(i + 1);
      }
    }

    // Standalone tritone substitution
    if (!consumed.has(i) && isDominant(a.chord) && pc(bb.chord.root - a.chord.root) === 11 && isTarget(bb.chord) && !isDiatonic(a.chord, a.key)) {
      push(b, {
        conceptId: 'tritone-sub',
        kind: 'chord',
        start: a.start,
        end: bb.end,
        title: `Tritone substitution: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `${a.symbol} stands in for ${pcName(a.chord.root + 6, fl)}7, the “real” dominant of ${bb.symbol}. They share the same tritone, so the resolution still works, while the bass slides down a half step.`,
        ],
        importance: 0.85,
      });
      consumed.add(i);
      continue;
    }

    const toTonic = bb.chord.root === a.key.tonic;
    const fifthDown = pc(bb.chord.root - a.chord.root) === 5;

    // Secondary dominants
    if (isDominant(a.chord) && fifthDown && isTarget(bb.chord) && !toTonic && !consumed.has(i) && secondaryCount < 4) {
      const label = `V7/${bb.roman.replace(/[^iIvV♭♯]/g, '') || bb.roman}`;
      push(b, {
        conceptId: 'secondary-dominant',
        kind: 'chord',
        start: a.start,
        end: bb.end,
        title: `Secondary dominant: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: `${label} → ${bb.roman}`,
        explanation: [
          `${a.symbol} is the dominant of ${bb.symbol} (${label}), not of the home key. Its 3rd (${pcName(a.chord.root + 4, fl)}) acts as a temporary leading tone, rising a half step to ${pcName(bb.chord.root, fl)}.`,
          `For a moment ${bb.symbol} feels like home – a classic way to add momentum without leaving ${keyName(a.key)}.`,
        ],
        importance: 0.8,
      });
      secondaryCount++;
      consumed.add(i);
      continue;
    }

    // Authentic cadence
    if (!consumed.has(i) && isVLike(a.chord) && pc(a.chord.root - a.key.tonic) === 7 && toTonic && isTarget(bb.chord) && cadenceCount < 2) {
      push(b, {
        conceptId: 'authentic-cadence',
        kind: 'progression',
        start: a.start,
        end: bb.end,
        title: `Authentic cadence: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `The dominant (${a.symbol}) resolves home to ${bb.symbol}. The leading tone ${pcName(a.key.tonic + 11, fl)} rises to the tonic ${pcName(a.key.tonic, fl)}.`,
          ...(guideToneText(a.chord, bb.chord, a.symbol, bb.symbol, fl) ? [guideToneText(a.chord, bb.chord, a.symbol, bb.symbol, fl)!] : []),
        ],
        importance: 0.55,
      });
      cadenceCount++;
      continue;
    }

    // Backdoor ♭VII7 → I
    if (a.key.mode === 'major' && isDominant(a.chord) && pc(a.chord.root - a.key.tonic) === 10 && toTonic) {
      push(b, {
        conceptId: 'backdoor',
        kind: 'progression',
        start: (i > 0 && isMinorish(segs[i - 1].chord) && pc(segs[i - 1].chord.root - a.key.tonic) === 5 ? segs[i - 1] : a).start,
        end: bb.end,
        title: `Backdoor resolution: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `Instead of arriving via V, the harmony slips home through ${a.symbol} (♭VII7). Its ♭7 and ♭6 (${pcName(a.key.tonic + 10, fl)}, ${pcName(a.key.tonic + 8, fl)}) resolve downward – a warm, soulful alternative to the leading tone.`,
        ],
        importance: 0.85,
      });
      continue;
    }

    // Deceptive cadence
    if (a.key.mode === 'major' && isVLike(a.chord) && pc(a.chord.root - a.key.tonic) === 7 && pc(bb.chord.root - a.key.tonic) === 9 && isMinorish(bb.chord)) {
      push(b, {
        conceptId: 'deceptive-cadence',
        kind: 'progression',
        start: a.start,
        end: bb.end,
        title: `Deceptive cadence: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `${a.symbol} sets up the home chord, but the music lands on ${bb.symbol} (vi). It shares two notes with the tonic, so it half-satisfies the ear while keeping the phrase open.`,
        ],
        importance: 0.75,
      });
      continue;
    }

    // Plagal & minor plagal
    if (toTonic && isTarget(bb.chord) && pc(a.chord.root - a.key.tonic) === 5) {
      const minorFour = isMinorish(a.chord) && a.key.mode === 'major';
      const prev = segs[i - 1];
      const withMajorFour = minorFour && prev && prev.chord.root === a.chord.root && isMajorish(prev.chord);
      push(b, {
        conceptId: minorFour ? 'minor-plagal' : 'plagal-cadence',
        kind: 'progression',
        start: withMajorFour ? prev.start : a.start,
        end: bb.end,
        title: minorFour
          ? `Minor plagal: ${withMajorFour ? `${prev.symbol} → ` : ''}${a.symbol} → ${bb.symbol}`
          : `Plagal “Amen” cadence: ${a.symbol} → ${bb.symbol}`,
        chords: withMajorFour ? arrow([prev, a, bb], 'symbol') : arrow([a, bb], 'symbol'),
        numerals: withMajorFour ? arrow([prev, a, bb], 'roman') : arrow([a, bb], 'roman'),
        explanation: minorFour
          ? [
              `${a.symbol} is borrowed from the parallel minor. Its ♭6 (${pcName(a.key.tonic + 8, fl)}) sinks a half step to ${pcName(a.key.tonic + 7, fl)}, the 5th of ${bb.symbol} – a bittersweet, churchy resolution.`,
              ...(withMajorFour
                ? [
                    `Going ${prev.symbol} → ${a.symbol} first lets one note slide down chromatically (${pcName(a.key.tonic + 9, fl)} → ${pcName(a.key.tonic + 8, fl)} → ${pcName(a.key.tonic + 7, fl)}).`,
                  ]
                : []),
            ]
          : [
              `IV → I resolves without a leading tone, so it feels like settling rather than arriving. The tonic note ${pcName(a.key.tonic, fl)} is held in common between both chords.`,
            ],
        importance: minorFour ? 0.9 : 0.5,
      });
      continue;
    }

    // Passing diminished
    if ((a.chord.quality === 'dim7' || a.chord.quality === 'dim') && i > 0) {
      const prev = segs[i - 1];
      const up = pc(bb.chord.root - a.chord.root) === 1 || pc(bb.chord.bass - a.chord.bass) === 1;
      if (up) {
        push(b, {
          conceptId: 'passing-diminished',
          kind: 'chord',
          start: prev.start,
          end: bb.end,
          title: `Passing diminished: ${prev.symbol} → ${a.symbol} → ${bb.symbol}`,
          chords: arrow([prev, a, bb], 'symbol'),
          numerals: arrow([prev, a, bb], 'roman'),
          explanation: [
            `${a.symbol} is a chromatic stepping stone: its bass ${pcName(a.chord.bass, fl)} rises a half step into ${bb.symbol}. A °7 chord works like a rootless dominant 7♭9 of the next chord (here ≈ ${pcName(bb.chord.root + 7, fl)}7♭9), so it pulls strongly forward.`,
          ],
          tip: 'Keep the right hand shape compact – most voices only move by a half step.',
          importance: 0.85,
        });
      }
    }

    // Sus resolution
    if (
      (a.chord.quality === 'sus4' || a.chord.quality === '7sus4' || a.chord.quality === '9sus4') &&
      bb.chord.root === a.chord.root &&
      !a.chord.quality.includes('sus2') &&
      chordFamily(bb.chord) !== 'suspended'
    ) {
      push(b, {
        conceptId: 'sus-resolution',
        kind: 'chord',
        start: a.start,
        end: bb.end,
        title: `Suspension resolves: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `The 4th (${pcName(a.chord.root + 5, fl)}) is held over the chord and then released down to the 3rd (${pcName(bb.chord.root + (chordFamily(bb.chord) === 'minor' ? 3 : 4), fl)}). Tension, then release.`,
        ],
        importance: 0.6,
      });
    }

    // Chromatic mediant
    if (
      isMajorish(a.chord) &&
      isMajorish(bb.chord) &&
      [3, 4, 8, 9].includes(pc(bb.chord.root - a.chord.root)) &&
      (!isDiatonic(a.chord, a.key) || !isDiatonic(bb.chord, a.key))
    ) {
      push(b, {
        conceptId: 'chromatic-mediant',
        kind: 'chord',
        start: a.start,
        end: bb.end,
        title: `Chromatic mediant: ${a.symbol} → ${bb.symbol}`,
        chords: arrow([a, bb], 'symbol'),
        numerals: arrow([a, bb], 'roman'),
        explanation: [
          `Two major chords a third apart. ${commonToneText(a.chord, bb.chord, fl) ?? 'They share little, so the shift is dramatic.'} The other voices shift chromatically, giving a cinematic lift.`,
        ],
        importance: 0.7,
      });
    }
  }
}

/** Root interval of a borrowed chord → the scale degrees it borrows from the parallel minor. */
const BORROWED_TONES: Record<number, number[]> = { 5: [8], 8: [8, 3], 10: [10], 3: [3, 10], 2: [8] };
const BORROWED_LABEL: Record<number, string> = { 3: '♭3', 8: '♭6', 10: '♭7' };

function detectBorrowed(b: Builder, segs: ChordSegment[]): void {
  const seen = new Map<string, ChordSegment[]>();
  for (const s of segs) {
    if (s.key.mode !== 'major') continue;
    const iv = pc(s.chord.root - s.key.tonic);
    const f = chordFamily(s.chord);
    const borrowed =
      (iv === 5 && f === 'minor') ||
      (iv === 8 && (f === 'major' || f === 'dominant')) ||
      (iv === 10 && f === 'major') ||
      (iv === 3 && f === 'major') ||
      (iv === 2 && f === 'half-diminished');
    if (!borrowed) continue;
    const key = s.roman.replace(/[⁶₄²]|\/.*$/g, '');
    if (!seen.has(key)) seen.set(key, []);
    seen.get(key)!.push(s);
  }
  for (const [numeral, list] of seen) {
    const s = list[0];
    const fl = keyUsesFlats(s.key);
    const parallel = `${pcName(s.key.tonic, fl)} minor`;
    push(b, {
      conceptId: 'modal-interchange',
      kind: 'chord',
      start: s.start,
      end: s.end,
      title: `Borrowed chord: ${s.symbol} (${numeral})`,
      chords: s.symbol,
      numerals: s.roman,
      explanation: [
        `${s.symbol} doesn’t belong to ${keyName(s.key)} – it’s borrowed from the parallel key, ${parallel}. The borrowed ${(BORROWED_TONES[pc(s.chord.root - s.key.tonic)] ?? [8]).map((iv) => `${BORROWED_LABEL[iv]} (${pcName(s.key.tonic + iv, fl)})`).join(' and ')} darkens the colour and gives the moment its emotional shift.`,
        list.length > 1 ? `It appears ${list.length} times in the song – a deliberate part of its sound.` : '',
      ].filter(Boolean),
      importance: 0.8,
    });
  }
}

function detectSequences(b: Builder, segs: ChordSegment[]): void {
  // Circle-of-fifths chains (≥ 4 chords)
  let i = 0;
  while (i < segs.length - 1) {
    let j = i;
    while (j + 1 < segs.length && pc(segs[j + 1].chord.root - segs[j].chord.root) === 5) j++;
    if (j - i + 1 >= 4) {
      const run = segs.slice(i, j + 1);
      push(b, {
        conceptId: 'circle-progression',
        kind: 'progression',
        start: run[0].start,
        end: run[run.length - 1].end,
        title: `Circle-of-fifths chain (${run.length} chords)`,
        chords: arrow(run, 'symbol'),
        numerals: arrow(run, 'roman'),
        explanation: [
          `Every root falls a 5th to the next: ${run.map((s) => pcName(s.chord.root, keyUsesFlats(s.key))).join(' → ')}. Each chord acts as the dominant of the following one, creating an unstoppable sense of momentum.`,
        ],
        importance: 0.85,
      });
      i = j;
    } else i++;
  }

  // Chromatic bass lines (≥ 3 consecutive half-step moves in one direction)
  i = 0;
  while (i < segs.length - 1) {
    const dir = pc(segs[i + 1].chord.bass - segs[i].chord.bass);
    if (dir !== 1 && dir !== 11) {
      i++;
      continue;
    }
    let j = i + 1;
    while (j + 1 < segs.length && pc(segs[j + 1].chord.bass - segs[j].chord.bass) === dir) j++;
    if (j - i >= 3) {
      const run = segs.slice(i, j + 1);
      const fl = keyUsesFlats(run[0].key);
      push(b, {
        conceptId: 'chromatic-bass',
        kind: 'progression',
        start: run[0].start,
        end: run[run.length - 1].end,
        title: `Chromatic bass ${dir === 1 ? 'walk-up' : 'walk-down'}`,
        chords: arrow(run, 'symbol'),
        numerals: arrow(run, 'roman'),
        explanation: [
          `The bass moves by half steps: ${run.map((s) => pcName(s.chord.bass, fl)).join(' → ')}. Slash chords and passing chords make the line possible, giving the harmony a strong sense of direction.`,
        ],
        importance: 0.8,
      });
      i = j;
    } else i = j;
  }

  // Pedal point (same bass, ≥ 3 different chords)
  i = 0;
  while (i < segs.length) {
    let j = i;
    while (j + 1 < segs.length && segs[j + 1].chord.bass === segs[i].chord.bass) j++;
    const run = segs.slice(i, j + 1);
    const distinct = new Set(run.map((s) => s.symbol)).size;
    const distinctRoots = new Set(run.map((s) => s.chord.root)).size;
    if (run.length >= 3 && distinct >= 3 && distinctRoots >= 2) {
      const fl = keyUsesFlats(run[0].key);
      push(b, {
        conceptId: 'pedal-point',
        kind: 'progression',
        start: run[0].start,
        end: run[run.length - 1].end,
        title: `Pedal point on ${pcName(run[0].chord.bass, fl)}`,
        chords: arrow(run, 'symbol'),
        numerals: arrow(run, 'roman'),
        explanation: [
          `The bass holds ${pcName(run[0].chord.bass, fl)} while ${distinct} different chords move above it, building tension against a fixed anchor.`,
        ],
        importance: 0.7,
      });
    }
    i = j + 1;
  }

  // Four-chord loop & turnaround
  const shape = (s: ChordSegment) => `${pc(s.chord.root - s.key.tonic)}${isMinorish(s.chord) ? 'm' : 'M'}`;
  const axisRotations = ['0M,7M,9m,5M', '7M,9m,5M,0M', '9m,5M,0M,7M', '5M,0M,7M,9m'];
  let axisCount = 0;
  let firstAxis = -1;
  let turnCount = 0;
  let firstTurn = -1;
  for (i = 0; i + 3 < segs.length; i++) {
    const sig = segs
      .slice(i, i + 4)
      .map(shape)
      .join(',');
    if (segs[i].key.mode === 'major' && axisRotations.includes(sig)) {
      axisCount++;
      if (firstAxis < 0) firstAxis = i;
    }
    const roots = segs.slice(i, i + 4).map((s) => pc(s.chord.root - s.key.tonic));
    if (roots.join(',') === '0,9,2,7') {
      turnCount++;
      if (firstTurn < 0) firstTurn = i;
    }
  }
  if (firstAxis >= 0) {
    const run = segs.slice(firstAxis, firstAxis + 4);
    push(b, {
      conceptId: 'pop-axis',
      kind: 'progression',
      start: run[0].start,
      end: run[3].end,
      title: `The four-chord loop${axisCount > 1 ? ` (×${axisCount})` : ''}`,
      chords: arrow(run, 'symbol'),
      numerals: arrow(run, 'roman'),
      explanation: [
        `I, V, vi and IV in rotation – the progression behind hundreds of hits. The order here starts on ${run[0].roman}, which ${run[0].roman.startsWith('vi') ? 'gives it a more melancholy feel' : 'keeps it bright and anthemic'}.`,
      ],
      importance: 0.75,
    });
  }
  if (firstTurn >= 0) {
    const run = segs.slice(firstTurn, firstTurn + 4);
    push(b, {
      conceptId: 'turnaround',
      kind: 'progression',
      start: run[0].start,
      end: run[3].end,
      title: `I–vi–ii–V turnaround${turnCount > 1 ? ` (×${turnCount})` : ''}`,
      chords: arrow(run, 'symbol'),
      numerals: arrow(run, 'roman'),
      explanation: [
        'A ii–V–I with a vi chord in front: a miniature circle of fifths that turns the music back around to the top.',
        isDominant(run[1].chord) ? `Making the vi a dominant (${run[1].symbol}) turns it into a secondary dominant of ii – extra pull.` : '',
      ].filter(Boolean),
      importance: 0.8,
    });
  }
}

function detectColourChords(b: Builder, segs: ChordSegment[]): void {
  const seen = new Set<string>();
  let ext = 0;
  let alt = 0;
  for (const s of segs) {
    const q = QUALITY_BY_ID[s.chord.quality];
    if (!q || q.intervals.length < 5 || seen.has(q.id)) continue;
    seen.add(q.id);
    const altered = q.family === 'dominant' && /[♭♯]/.test(q.symbol);
    if (altered ? alt >= 2 : ext >= 3) continue;
    if (altered) alt++;
    else ext++;
    const fl = keyUsesFlats(s.key);
    push(b, {
      conceptId: altered ? 'altered-dominant' : 'extended-chords',
      kind: 'chord',
      start: s.start,
      end: s.end,
      title: `${altered ? 'Altered dominant' : 'Extended chord'}: ${s.symbol}`,
      chords: s.symbol,
      numerals: s.roman,
      explanation: [
        `${s.symbol} = ${spellChord(s.chord, fl)}.`,
        altered
          ? 'The altered tension sits a half step from a note of the target chord, so it resolves with extra bite.'
          : 'The extension adds colour on top of the basic 7th chord without changing its function – this is the “expensive” sound of neo-soul and gospel.',
        describeVoicing(s.voicing, s.chord, fl),
      ].filter(Boolean),
      notes: s.voicing,
      importance: altered ? 0.75 : 0.6,
    });
  }
}

function detectVoicings(b: Builder, segs: ChordSegment[], notes: NoteEvent[]): void {
  const found: Record<string, number> = {};
  const limit = 2;
  const add = (type: string, s: ChordSegment, title: string, text: string[], voicing: number[], importance: number) => {
    found[type] = (found[type] ?? 0) + 1;
    if (found[type] > limit) return;
    push(b, {
      conceptId: type,
      kind: 'voicing',
      start: s.start,
      end: s.end,
      title,
      chords: s.symbol,
      numerals: s.roman,
      explanation: text,
      notes: voicing,
      importance,
    });
  };
  for (const s of segs) {
    if (s.end - s.start < 0.4) continue;
    const fl = keyUsesFlats(s.key);
    const struck = notes.filter((n) => n.start >= s.start - 0.06 && n.start <= s.start + 0.12);
    const lh = struck
      .filter((n) => n.hand === 'L')
      .map((n) => n.pitch)
      .sort((x, y) => x - y);
    const rh = struck
      .filter((n) => n.hand === 'R')
      .map((n) => n.pitch)
      .sort((x, y) => x - y);
    const all = [...lh, ...rh];
    const q = QUALITY_BY_ID[s.chord.quality];
    if (!q) continue;
    const rel = (m: number) => pc(m - s.chord.root);

    // Octave bass
    if (lh.length >= 2 && lh[1] - lh[0] === 12 && found['octave-bass'] === undefined) {
      add(
        'octave-bass',
        s,
        `Octave bass under ${s.symbol}`,
        [`The left hand doubles ${pcName(lh[0], fl)} in octaves (${midiName(lh[0], fl)} + ${midiName(lh[1], fl)}) for weight and drive.`],
        lh,
        0.4,
      );
    }
    // Shell voicing (LH root + 3rd/7th)
    if (lh.length >= 2 && lh.length <= 3 && rel(lh[0]) === 0 && (q.intervals.includes(10) || q.intervals.includes(11))) {
      const upper = lh.slice(1).map(rel);
      if (upper.every((u) => [3, 4, 10, 11].includes(u))) {
        add(
          'shell-voicing',
          s,
          `Shell voicing on ${s.symbol}`,
          [
            `Left hand: ${lh.map((m) => `${spellChordMidi(m, s.chord.root, q.symbol, fl)} (${degreeLabel(rel(m), q.symbol)})`).join(' + ')}. Just the root and guide tones – the right hand is free for melody and colour.`,
          ],
          lh,
          0.6,
        );
      }
    }
    // Rootless voicing (≥ 3 notes struck together, no root, contains 3rd & 7th)
    const handVoicing = rh.length >= 3 ? rh : lh.length >= 3 ? lh : [];
    if (handVoicing.length >= 3) {
      const rels = handVoicing.map(rel);
      const hasRoot = rels.includes(0);
      const has3 = rels.includes(3) || rels.includes(4);
      const has7 = rels.includes(10) || rels.includes(11);
      if (!hasRoot && has3 && has7) {
        add(
          'rootless-voicing',
          s,
          `Rootless voicing on ${s.symbol}`,
          [
            `${handVoicing.map((m) => `${spellChordMidi(m, s.chord.root, q.symbol, fl)} (${degreeLabel(rel(m), q.symbol)})`).join(' · ')} – no root in the hand. The bass covers it, leaving room for the 9th/13th colours.`,
          ],
          handVoicing,
          0.8,
        );
      }
      // Quartal (consecutive perfect 4ths)
      let fourths = 0;
      for (let k = 1; k < handVoicing.length; k++) if (handVoicing[k] - handVoicing[k - 1] === 5) fourths++;
      if (fourths >= 2) {
        add(
          'quartal-voicing',
          s,
          `Quartal voicing on ${s.symbol}`,
          [`Stacked 4ths: ${handVoicing.map((m) => midiName(m, fl)).join(' – ')}. Open and modern, without a strong major/minor colour.`],
          handVoicing,
          0.85,
        );
      }
      // Cluster (a 2nd inside a voicing spanning ≤ a 5th)
      const span = handVoicing[handVoicing.length - 1] - handVoicing[0];
      let seconds = 0;
      for (let k = 1; k < handVoicing.length; k++) if (handVoicing[k] - handVoicing[k - 1] <= 2) seconds++;
      if (seconds >= 1 && span <= 7 && handVoicing.length >= 3) {
        add(
          'cluster-voicing',
          s,
          `Cluster crunch on ${s.symbol}`,
          [`${handVoicing.map((m) => midiName(m, fl)).join(' · ')} – notes a 2nd apart rub against each other for a shimmering, “expensive” colour.`],
          handVoicing,
          0.65,
        );
      }
    }
    // Upper-structure triad over a dominant
    if (isDominant(s.chord) && rh.length >= 3 && lh.length >= 1) {
      const rhPcs = Array.from(new Set(rh.map((m) => pc(m))));
      if (rhPcs.length === 3) {
        for (const r of rhPcs) {
          const set = new Set(rhPcs.map((p) => pc(p - r)));
          if (set.has(0) && set.has(4) && set.has(7) && r !== s.chord.root) {
            const tens = rhPcs.map((p) => degreeLabel(p - s.chord.root, q.symbol)).join('-');
            add(
              'upper-structure',
              s,
              `Upper-structure triad: ${pcName(r, fl)}/${s.symbol}`,
              [`The right hand plays a plain ${pcName(r, fl)} major triad, but over ${s.symbol} it becomes the tensions ${tens}. Simple shape, complex sound.`],
              all,
              0.9,
            );
            break;
          }
        }
      }
    }
    // Inversions (only highlight when diatonic so it’s a bass-line choice)
    if (s.chord.bass !== s.chord.root && inversionName(s.chord) && (found['inversions'] ?? 0) < 1) {
      add(
        'inversions',
        s,
        `Inversion: ${s.symbol}`,
        [
          `${s.symbol} puts the ${degreeLabel(pc(s.chord.bass - s.chord.root), q.symbol)} in the bass (${inversionName(s.chord)}). That keeps the bass line moving by step instead of leaping between roots.`,
        ],
        all,
        0.5,
      );
    }
  }
}

interface MelodicNote {
  pitch: number;
  start: number;
  end: number;
}

function topLine(notes: NoteEvent[]): MelodicNote[] {
  const rh = notes.filter((n) => n.hand === 'R').sort((a, b) => a.start - b.start);
  const out: MelodicNote[] = [];
  for (const n of rh) {
    const last = out[out.length - 1];
    if (last && n.start - last.start < 0.025) {
      if (n.pitch > last.pitch) out[out.length - 1] = { pitch: n.pitch, start: last.start, end: n.end };
      continue;
    }
    out.push({ pitch: n.pitch, start: n.start, end: n.end });
  }
  return out;
}

const MAJOR_PENTA = [0, 2, 4, 7, 9];
const BLUES = [0, 3, 5, 6, 7, 10];

function subsetOf(pcs: Set<number>, root: number, scale: number[]): boolean {
  const s = new Set(scale.map((x) => pc(root + x)));
  for (const p of pcs) if (!s.has(p)) return false;
  return true;
}

function chordAt(segs: ChordSegment[], t: number): ChordSegment | undefined {
  return segs.find((s) => s.start <= t && s.end > t);
}

function detectLicks(b: Builder, notes: NoteEvent[], segs: ChordSegment[], key: Key): void {
  const line = topLine(notes);
  const runs: MelodicNote[][] = [];
  let cur: MelodicNote[] = [];
  for (const n of line) {
    const last = cur[cur.length - 1];
    if (last && n.start - last.start <= 0.16 && n.pitch !== last.pitch) cur.push(n);
    else {
      if (cur.length >= 6) runs.push(cur);
      cur = [n];
    }
  }
  if (cur.length >= 6) runs.push(cur);

  const candidates: Omit<Moment, 'id'>[] = [];
  for (const run of runs) {
    const pitches = run.map((r) => r.pitch);
    const span = Math.max(...pitches) - Math.min(...pitches);
    if (span < 5) continue;
    const pcs = new Set(pitches.map(pc));
    const seg = chordAt(segs, run[0].start);
    const localKey = seg?.key ?? key;
    const fl = keyUsesFlats(localKey);
    const dur = run[run.length - 1].end - run[0].start;
    const speed = run.length / Math.max(0.2, run[run.length - 1].start - run[0].start);
    let maxChrom = 0;
    let chrom = 0;
    for (let k = 1; k < pitches.length; k++) {
      if (Math.abs(pitches[k] - pitches[k - 1]) === 1) chrom++;
      else chrom = 0;
      maxChrom = Math.max(maxChrom, chrom);
    }
    const dir = pitches[pitches.length - 1] > pitches[0] ? 'ascending' : 'descending';
    const base = {
      kind: 'lick' as const,
      start: run[0].start,
      end: run[run.length - 1].end,
      chords: seg?.symbol,
      numerals: seg?.roman,
      notes: pitches,
      importance: Math.min(1, 0.45 + run.length * 0.03 + Math.min(0.2, speed / 60)),
    };
    const spelled = pitches
      .slice(0, 12)
      .map((p) => pcName(p, fl))
      .join(' ');
    const speedText = `${run.length} notes in ${dur.toFixed(1)} s (≈ ${Math.round(speed)} notes/sec)`;

    if (maxChrom >= 3) {
      candidates.push({
        ...base,
        conceptId: 'chromatic-run',
        title: `Chromatic ${dir} run`,
        explanation: [
          `${speedText}: ${spelled}${pitches.length > 12 ? ' …' : ''}.`,
          `At least ${maxChrom + 1} consecutive half steps – chromatic passing tones racing toward a target note${seg ? ` over ${seg.symbol}` : ''}.`,
        ],
        tip: 'Use 1-3 fingering for black/white pairs and 1-2 for E–F and B–C.',
      });
      continue;
    }
    const roots = [
      localKey.mode === 'major' ? localKey.tonic : pc(localKey.tonic + 3),
      ...(seg ? [seg.chord.root] : []),
      ...Array.from({ length: 12 }, (_, k) => k),
    ];
    let matched = false;
    if (pcs.size >= 4) {
      for (const r of roots) {
        if (pcs.size <= 5 && subsetOf(pcs, r, MAJOR_PENTA)) {
          const minorName = `${pcName(r + 9, fl)} minor`;
          const majorName = `${pcName(r, fl)} major`;
          const name = localKey.mode === 'minor' ? `${minorName} pentatonic` : `${majorName} pentatonic`;
          candidates.push({
            ...base,
            conceptId: 'pentatonic-lick',
            title: `${name[0].toUpperCase()}${name.slice(1)} lick`,
            explanation: [
              `${speedText}: ${spelled}${pitches.length > 12 ? ' …' : ''}.`,
              `Every note comes from the ${name} scale (${MAJOR_PENTA.map((x) => pcName(r + x, fl)).join('-')}). With no half steps, nothing clashes${seg ? ` against ${seg.symbol}` : ''} – which is why pentatonic runs are the go-to for fast fills.`,
            ],
            tip: 'Practise it in groups of 3 or 4 notes, slowly, then cascade it across octaves.',
          });
          matched = true;
          break;
        }
        if (pcs.has(pc(r + 6)) && subsetOf(pcs, r, BLUES)) {
          candidates.push({
            ...base,
            conceptId: 'blues-lick',
            title: `${pcName(r, fl)} blues-scale lick`,
            explanation: [
              `${speedText}: ${spelled}.`,
              `Built from the ${pcName(r, fl)} blues scale (${BLUES.map((x) => pcName(r + x, fl)).join('-')}), including the ♭5 “blue note” ${pcName(r + 6, fl)}.`,
            ],
          });
          matched = true;
          break;
        }
      }
    }
    if (matched) continue;
    if (seg) {
      const chordPcs = new Set(chordPitchClasses(seg.chord));
      const allChordTones = [...pcs].every((p) => chordPcs.has(p));
      let leaps = 0;
      for (let k = 1; k < pitches.length; k++) if (Math.abs(pitches[k] - pitches[k - 1]) >= 3) leaps++;
      if (allChordTones && leaps >= (pitches.length - 1) * 0.6) {
        candidates.push({
          ...base,
          conceptId: 'arpeggio-run',
          title: `${seg.symbol} arpeggio`,
          explanation: [
            `${speedText}: ${spelled}.`,
            `Every note is a chord tone of ${seg.symbol} (${spellChord(seg.chord, fl)}), spread across the keyboard to outline the harmony.`,
          ],
        });
        continue;
      }
    }
    const scale = scalePitchClasses(localKey);
    if ([...pcs].every((p) => scale.has(p))) {
      candidates.push({
        ...base,
        conceptId: 'scale-run',
        title: `${dir[0].toUpperCase()}${dir.slice(1)} ${keyName(localKey)} scale run`,
        explanation: [
          `${speedText}: ${spelled}${pitches.length > 12 ? ' …' : ''}.`,
          `A diatonic run in ${keyName(localKey)}, connecting two phrases. Aim for the chord tone it lands on – the notes in between are decoration.`,
        ],
      });
    }
  }
  candidates.sort((x, y) => y.importance - x.importance);
  for (const c of candidates.slice(0, 8)) push(b, c);

  // Grace notes / crushes
  const sorted = [...notes].sort((x, y) => x.start - y.start);
  const graces: { t: number; from: number; to: number }[] = [];
  for (let k = 0; k < sorted.length; k++) {
    const g = sorted[k];
    if (g.end - g.start > 0.11) continue;
    for (let m = k + 1; m < sorted.length && sorted[m].start - g.start <= 0.15; m++) {
      const t = sorted[m];
      const d = t.pitch - g.pitch;
      if (t.start - g.start >= 0.02 && (Math.abs(d) === 1 || Math.abs(d) === 2) && t.end - t.start > (g.end - g.start) * 1.5) {
        graces.push({ t: g.start, from: g.pitch, to: t.pitch });
        break;
      }
    }
  }
  if (graces.length >= 2) {
    const clusters: (typeof graces)[] = [];
    for (const g of graces) {
      const last = clusters[clusters.length - 1];
      if (last && g.t - last[last.length - 1].t < 6) last.push(g);
      else clusters.push([g]);
    }
    clusters.sort((x, y) => y.length - x.length);
    for (const cl of clusters.slice(0, 2)) {
      const first = cl[0];
      const fl = keyUsesFlats(chordAt(segs, first.t)?.key ?? key);
      const up = cl.filter((g) => g.to > g.from).length;
      push(b, {
        conceptId: 'grace-notes',
        kind: 'lick',
        start: first.t,
        end: cl[cl.length - 1].t + 0.5,
        title: `Grace-note slides${cl.length > 1 ? ` (×${cl.length})` : ''}`,
        explanation: [
          `Quick crushes into target notes – e.g. ${pcName(first.from, fl)} → ${pcName(first.to, fl)}. ${up >= cl.length / 2 ? 'Mostly sliding up from a half step below' : 'Often falling from above'}, imitating a vocal scoop.`,
          'This is a fingerprint of gospel, blues and R&B piano.',
        ],
        notes: [first.from, first.to],
        importance: 0.7,
      });
    }
  }

  // Trills & tremolos
  let k = 0;
  let trills = 0;
  while (k < line.length - 4 && trills < 2) {
    const a = line[k].pitch;
    const bb = line[k + 1].pitch;
    if (a === bb || Math.abs(a - bb) > 12) {
      k++;
      continue;
    }
    if (line[k + 1].start - line[k].start > 0.15) {
      k++;
      continue;
    }
    let m = k + 2;
    while (m < line.length) {
      const expected = (m - k) % 2 === 0 ? a : bb;
      if (line[m].pitch !== expected || line[m].start - line[m - 1].start > 0.15) break;
      m++;
    }
    if (m - k >= 5) {
      const interval = Math.abs(a - bb);
      const fl = keyUsesFlats(key);
      push(b, {
        conceptId: 'trill',
        kind: 'technique',
        start: line[k].start,
        end: line[m - 1].end,
        title: interval <= 2 ? `Trill on ${pcName(Math.min(a, bb), fl)}–${pcName(Math.max(a, bb), fl)}` : `Tremolo (${INTERVAL_NAMES[interval]})`,
        explanation: [`${m - k} rapid alternations between ${midiName(a, fl)} and ${midiName(bb, fl)} sustain the energy of the line.`],
        notes: [a, bb],
        importance: 0.6,
      });
      trills++;
      k = m;
    } else k++;
  }
}

function detectModulations(b: Builder, regions: KeyRegion[], globalKey: Key): void {
  for (let i = 1; i < regions.length; i++) {
    const prev = regions[i - 1];
    const r = regions[i];
    const up = pc(r.key.tonic - prev.key.tonic);
    const description =
      up === 1
        ? 'up a half step – the classic “truck-driver” lift for a final chorus'
        : up === 2
          ? 'up a whole step – a bright, energising lift'
          : r.key.mode !== prev.key.mode && pc(r.key.tonic - prev.key.tonic) === (prev.key.mode === 'major' ? 9 : 3)
            ? 'to the relative key – same notes, different centre'
            : r.key.tonic === prev.key.tonic
              ? 'to the parallel key – same tonic, opposite mode'
              : 'to a new tonal centre';
    push(b, {
      conceptId: 'modulation',
      kind: 'progression',
      start: r.start,
      end: Math.min(r.end, r.start + 8),
      title: `Key change: ${keyName(prev.key)} → ${keyName(r.key)}`,
      explanation: [
        `The music moves ${description}.`,
        r.key.tonic === globalKey.tonic && r.key.mode === globalKey.mode ? 'It returns to the home key here.' : '',
      ].filter(Boolean),
      importance: 0.9,
    });
  }
}

// ---------------------------------------------------------------------------
// Main entry
// ---------------------------------------------------------------------------

function refineKeyWithChords(key: KeyResult, segs: ChordSegment[]): KeyResult {
  if (segs.length < 3) return key;
  const relative: Key = key.mode === 'major' ? { tonic: pc(key.tonic + 9), mode: 'minor' } : { tonic: pc(key.tonic + 3), mode: 'major' };
  const weightFor = (k: Key) => {
    let w = 0;
    for (const s of segs) {
      if (s.chord.root !== k.tonic) continue;
      const minor = isMinorish(s.chord);
      if ((k.mode === 'minor') === minor) w += s.end - s.start;
    }
    const first = segs[0].chord;
    const last = segs[segs.length - 1].chord;
    if (first.root === k.tonic && isMinorish(first) === (k.mode === 'minor')) w += 4;
    if (last.root === k.tonic && isMinorish(last) === (k.mode === 'minor')) w += 6;
    return w;
  };
  const current = weightFor(key);
  const alt = weightFor(relative);
  if (alt > current * 1.6 + 2) {
    return {
      ...relative,
      confidence: key.confidence * 0.95,
      alternatives: [{ tonic: key.tonic, mode: key.mode, confidence: key.confidence }, ...key.alternatives],
    };
  }
  return key;
}

function keyRegionsFor(notes: NoteEvent[], tempo: TempoResult, duration: number, globalKey: Key): KeyRegion[] {
  const bar = tempo.beat * tempo.beatsPerBar;
  const win = bar * 8;
  const hop = bar * 4;
  if (duration < win * 2) return [{ start: 0, end: duration, key: globalKey }];
  const windows: { start: number; end: number; key: Key }[] = [];
  for (let t = 0; t < duration; t += hop) {
    const inWin = notes.filter((n) => n.start >= t && n.start < t + win);
    if (inWin.length < 12) {
      windows.push({ start: t, end: Math.min(duration, t + hop), key: windows[windows.length - 1]?.key ?? globalKey });
      continue;
    }
    const k = detectKey(histogram(inWin));
    windows.push({ start: t, end: Math.min(duration, t + hop), key: k.confidence > 0.6 ? k : (windows[windows.length - 1]?.key ?? globalKey) });
  }
  // Smooth: a key must persist ≥ 3 windows to count; otherwise inherit.
  const regions: KeyRegion[] = [];
  let i = 0;
  while (i < windows.length) {
    let j = i;
    while (j + 1 < windows.length && windows[j + 1].key.tonic === windows[i].key.tonic && windows[j + 1].key.mode === windows[i].key.mode) j++;
    const len = j - i + 1;
    const k = len >= 3 ? windows[i].key : (regions[regions.length - 1]?.key ?? globalKey);
    const last = regions[regions.length - 1];
    if (last && last.key.tonic === k.tonic && last.key.mode === k.mode) last.end = windows[j].end;
    else regions.push({ start: windows[i].start, end: windows[j].end, key: k });
    i = j + 1;
  }
  if (regions.length) {
    regions[0].start = 0;
    regions[regions.length - 1].end = duration;
  }
  // Relative-key wobbles are usually analysis noise – fold them into the global key.
  const cleaned = regions.map((r) => {
    const rel =
      (r.key.mode !== globalKey.mode && pc(r.key.tonic - globalKey.tonic) === (globalKey.mode === 'major' ? 9 : 3)) || r.key.tonic === globalKey.tonic;
    return rel ? { ...r, key: globalKey } : r;
  });
  const merged: KeyRegion[] = [];
  for (const r of cleaned) {
    const last = merged[merged.length - 1];
    if (last && last.key.tonic === r.key.tonic && last.key.mode === r.key.mode) last.end = r.end;
    else merged.push({ ...r });
  }
  return merged;
}

function computeStats(notes: NoteEvent[], duration: number, chords: ChordSegment[]): SongStats {
  if (notes.length === 0) {
    return {
      noteCount: 0,
      duration,
      lowest: 60,
      highest: 72,
      notesPerSecond: 0,
      polyphony: 0,
      uniqueChords: 0,
      difficulty: 'Beginner',
      difficultyScore: 0,
      leftHandShare: 0,
    };
  }
  let lo = 127;
  let hi = 0;
  let sounding = 0;
  let lh = 0;
  for (const n of notes) {
    lo = Math.min(lo, n.pitch);
    hi = Math.max(hi, n.pitch);
    sounding += n.end - n.start;
    if (n.hand === 'L') lh++;
  }
  const active = Math.max(1, duration);
  const nps = notes.length / active;
  const poly = sounding / active;
  const unique = new Set(chords.map((c) => c.symbol)).size;
  const complex = chords.filter((c) => (QUALITY_BY_ID[c.chord.quality]?.intervals.length ?? 3) >= 4).length / Math.max(1, chords.length);
  const score = Math.min(100, Math.min(40, nps * 5) + Math.min(8, poly) * 3 + complex * 15 + Math.min(10, (hi - lo) / 5) + (nps > 10 ? 10 : 0));
  const difficulty = score < 30 ? 'Beginner' : score < 55 ? 'Intermediate' : score < 75 ? 'Advanced' : 'Pro';
  return {
    noteCount: notes.length,
    duration,
    lowest: lo,
    highest: hi,
    notesPerSecond: nps,
    polyphony: poly,
    uniqueChords: unique,
    difficulty,
    difficultyScore: Math.round(score),
    leftHandShare: lh / notes.length,
  };
}

function summarize(analysis: Omit<SongAnalysis, 'summary'>): string[] {
  const { key, tempo, chords, moments, stats } = analysis;
  const out: string[] = [];
  const diatonic = chords.filter((c) => isDiatonic(c.chord, c.key)).length / Math.max(1, chords.length);
  const sevenths = chords.filter((c) => (QUALITY_BY_ID[c.chord.quality]?.intervals.length ?? 3) >= 4).length / Math.max(1, chords.length);
  out.push(
    `${keyName(key)} at about ${Math.round(tempo.bpm)} BPM. ${Math.round(diatonic * 100)}% of the chords are diatonic${diatonic < 0.7 ? ', so expect plenty of chromatic colour' : ', so the harmony stays close to home'}.`,
  );
  if (sevenths > 0.5) out.push('Most chords are 7ths or richer (9ths, 11ths, 13ths) – the harmonic language of jazz, neo-soul and gospel.');
  else if (sevenths > 0.2) out.push('A mix of plain triads and richer 7th/extended chords gives the harmony contrast.');
  else out.push('The harmony is built mostly on triads – clear, singable and great for learning voicings.');
  const ids = new Set(moments.map((m) => m.conceptId));
  const highlights: string[] = [];
  if (ids.has('two-five-one')) highlights.push('ii–V–Is');
  if (ids.has('tritone-sub')) highlights.push('tritone substitutions');
  if (ids.has('secondary-dominant')) highlights.push('secondary dominants');
  if (ids.has('modal-interchange') || ids.has('minor-plagal')) highlights.push('borrowed chords');
  if (ids.has('passing-diminished')) highlights.push('passing diminished chords');
  if (ids.has('grace-notes')) highlights.push('gospel-style grace notes');
  if (ids.has('pentatonic-lick') || ids.has('blues-lick')) highlights.push('pentatonic/blues licks');
  if (ids.has('rootless-voicing') || ids.has('upper-structure')) highlights.push('advanced voicings');
  if (highlights.length)
    out.push(`Listen for ${highlights.slice(0, -1).join(', ')}${highlights.length > 1 ? ' and ' : ''}${highlights[highlights.length - 1]}.`);
  out.push(
    `Difficulty: ${stats.difficulty} – about ${stats.notesPerSecond.toFixed(1)} notes per second with ${stats.polyphony.toFixed(1)} notes sounding on average.`,
  );
  return out;
}

export function analyzeSong(input: NoteEvent[]): SongAnalysis {
  const notes = [...input].sort((a, b) => a.start - b.start || a.pitch - b.pitch);
  const duration = notes.reduce((m, n) => Math.max(m, n.end), 0);
  const tempo = estimateTempo(notes);
  let key = detectKey(histogram(notes));

  const buildSegments = (k: Key, regions: KeyRegion[]): ChordSegment[] => {
    const keyAt = (t: number) => regions.find((r) => t >= r.start && t < r.end)?.key ?? k;
    const avgDensity = notes.reduce((s, n) => s + (n.end - n.start) * (0.5 + n.velocity), 0) / Math.max(1, duration);
    const minTotal = Math.max(0.02, avgDensity * tempo.beat * 0.08);
    let windows: Window[] = [];
    const firstBeat = Math.ceil((0 - tempo.offset) / tempo.beat - 1e-6);
    const lastBeat = Math.ceil((duration - tempo.offset) / tempo.beat);
    const t0 = tempo.offset + firstBeat * tempo.beat;
    if (t0 > 0.05) windows.push(chordFor(notes, 0, t0, tempo.beat, scalePitchClasses(keyAt(0)), minTotal, firstBeat - 1, 0));
    for (let kb = firstBeat; kb < lastBeat; kb++) {
      const a = Math.max(0, tempo.offset + kb * tempo.beat);
      const bnd = Math.min(duration, tempo.offset + (kb + 1) * tempo.beat);
      if (bnd - a < 0.02) continue;
      windows.push(chordFor(notes, a, bnd, tempo.beat, scalePitchClasses(keyAt(a)), minTotal, kb, 1));
    }
    const diat = scalePitchClasses(k);
    windows = mergeAligned(notes, windows, tempo.beat, diat, minTotal, 2, 0.04);
    windows = mergeAligned(notes, windows, tempo.beat, diat, minTotal, tempo.beatsPerBar, 0);
    const merged: Window[] = [];
    for (const w of windows) {
      const last = merged[merged.length - 1];
      if (last && sameChord(last.chord, w.chord)) {
        last.end = w.end;
        last.score = Math.max(last.score, w.score);
      } else merged.push({ ...w });
    }
    // Absorb very short blips (< 0.6 beat) into the previous chord.
    const cleaned: Window[] = [];
    for (const w of merged) {
      const last = cleaned[cleaned.length - 1];
      if (last && w.end - w.start < tempo.beat * 0.6) {
        last.end = w.end;
        continue;
      }
      if (last && sameChord(last.chord, w.chord)) {
        last.end = w.end;
        continue;
      }
      cleaned.push(w);
    }
    const segs: ChordSegment[] = [];
    for (const w of cleaned) {
      if (!w.chord) continue;
      const localKey = keyAt(w.start);
      const flats = keyUsesFlats(localKey);
      segs.push({
        index: segs.length,
        start: w.start,
        end: w.end,
        chord: w.chord,
        symbol: chordSymbol(w.chord, flats),
        roman: romanNumeral(w.chord, localKey),
        fn: harmonicFunction(w.chord, localKey),
        key: localKey,
        score: w.score,
        voicing: voicingAt(notes, w.start, w.end),
      });
    }
    return segs;
  };

  let chords = buildSegments(key, [{ start: 0, end: duration + 1, key }]);
  const refined = refineKeyWithChords(key, chords);
  if (refined.tonic !== key.tonic || refined.mode !== key.mode) key = refined;
  const regions = keyRegionsFor(notes, tempo, duration, key);
  chords = buildSegments(key, regions);

  const builder: Builder = { moments: [], used: new Set(), counter: 0 };
  detectProgressions(builder, chords, keyUsesFlats);
  detectBorrowed(builder, chords);
  detectSequences(builder, chords);
  detectColourChords(builder, chords);
  detectVoicings(builder, chords, notes);
  detectLicks(builder, notes, chords, key);
  detectModulations(builder, regions, key);
  const moments = builder.moments.sort((a, b) => a.start - b.start || b.importance - a.importance);

  const stats = computeStats(notes, duration, chords);
  const partial = { duration, key, tempo, chords, keyRegions: regions, moments, stats, useFlats: keyUsesFlats(key) };
  return { ...partial, summary: summarize(partial) };
}

/** Bar label like "Bar 12" for a time. */
export function barLabel(analysis: SongAnalysis, t: number): string {
  const { bar } = barBeatAt(analysis.tempo, t);
  return `Bar ${bar}`;
}

export function chordIndexAt(chords: ChordSegment[], t: number): number {
  let lo = 0;
  let hi = chords.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (chords[mid].start <= t) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  if (ans >= 0 && t >= chords[ans].end + 0.5) return -1;
  return ans;
}
