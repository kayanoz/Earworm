import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';

import { analyzeSong, chordIndexAt, explainChord } from '../src/lib/music/analysis';
import { chordSymbol, identifyChord } from '../src/lib/music/chords';
import { detectKey, keyName, romanNumeral } from '../src/lib/music/key';
import { midiName, pc } from '../src/lib/music/notes';
import { estimateTempo } from '../src/lib/music/tempo';
import type { NoteEvent } from '../src/lib/music/types';

const fixture = JSON.parse(readFileSync(new URL('./fixtures/sunday-glow.json', import.meta.url), 'utf8')) as {
  bpm: number;
  notes: NoteEvent[];
};

function weights(midis: number[], bass?: number) {
  const w = new Array(12).fill(0);
  for (const m of midis) w[pc(m)] += 1;
  return { w, bass: bass === undefined ? pc(Math.min(...midis)) : pc(bass) };
}

function name(midis: number[]) {
  const { w, bass } = weights(midis);
  const g = identifyChord(w, bass);
  assert.ok(g);
  assert.ok(g, 'chord not identified');
  return chordSymbol(g, true);
}

describe('notes', () => {
  it('names MIDI notes', () => {
    assert.equal(midiName(60), 'C4');
    assert.equal(midiName(61, true), 'D♭4');
    assert.equal(midiName(61, false), 'C♯4');
  });
});

describe('chord identification', () => {
  it('recognises triads and sevenths', () => {
    assert.equal(name([48, 52, 55]), 'C');
    assert.equal(name([57, 60, 64]), 'Am');
    assert.equal(name([43, 47, 50, 53]), 'G7');
    assert.equal(name([50, 53, 57, 60]), 'Dm7');
    assert.equal(name([48, 52, 55, 59]), 'Cmaj7');
    assert.equal(name([47, 50, 53, 57]), 'Bm7♭5');
  });
  it('recognises extended chords with the bass as root', () => {
    assert.equal(name([38, 53, 57, 60, 64]), 'Dm9');
    assert.equal(name([43, 53, 57, 59, 64]), 'G13');
    assert.equal(name([36, 52, 55, 59, 62]), 'Cmaj9');
  });
  it('labels inversions as slash chords', () => {
    assert.equal(name([52, 55, 60]), 'C/E');
  });
});

describe('keys & numerals', () => {
  it('detects C major from a scale-weighted histogram', () => {
    const h = [5, 0, 3, 0, 4, 3, 0, 4, 0, 3, 0, 2];
    const k = detectKey(h);
    assert.equal(keyName(k), 'C major');
  });
  it('writes roman numerals', () => {
    const key = { tonic: 0, mode: 'major' as const };
    assert.equal(romanNumeral({ root: 2, quality: 'm7', bass: 2 }, key), 'ii7');
    assert.equal(romanNumeral({ root: 7, quality: '7', bass: 7 }, key), 'V7');
    assert.equal(romanNumeral({ root: 10, quality: 'maj', bass: 10 }, key), '♭VII');
    assert.equal(romanNumeral({ root: 11, quality: 'm7b5', bass: 11 }, key), 'viiø7');
  });
});

describe('tempo', () => {
  it('finds the tempo and downbeat of the demo', () => {
    const t = estimateTempo(fixture.notes);
    assert.ok(Math.abs(t.bpm - fixture.bpm) < 1.5, `bpm ${t.bpm}`);
    const barLen = t.beat * 4;
    const phase = ((t.offset % barLen) + barLen) % barLen;
    assert.ok(phase < 0.08 || barLen - phase < 0.08, `downbeat phase ${phase}`);
  });
});

describe('song analysis (Sunday Glow ground truth)', () => {
  const a = analyzeSong(fixture.notes);
  const concepts = new Set(a.moments.map((m) => m.conceptId));

  it('finds the key', () => {
    assert.equal(keyName(a.key), 'E♭ major');
  });

  it('labels the opening ii–V–I correctly', () => {
    const symbols = a.chords.map((c) => c.symbol);
    const i = symbols.indexOf('Fm9');
    assert.ok(i >= 0);
    assert.equal(symbols[i + 1], 'B♭13');
    assert.equal(symbols[i + 2], 'E♭maj9');
  });

  for (const id of [
    'two-five-one',
    'secondary-dominant',
    'minor-plagal',
    'passing-diminished',
    'tritone-sub',
    'backdoor',
    'pentatonic-lick',
    'grace-notes',
    'rootless-voicing',
  ]) {
    it(`detects ${id}`, () => assert.ok(concepts.has(id), `missing ${id}; got ${[...concepts].join(', ')}`));
  }

  it('does not invent a pedal point over a single sustained chord', () => {
    assert.ok(!concepts.has('pedal-point'));
  });

  it('explains chords in context', () => {
    const idx = chordIndexAt(a.chords, 7);
    const ex = explainChord(a, idx);
    assert.ok(ex);
    assert.ok(ex && ex.lines.length >= 3);
    assert.ok(ex.headline.includes(a.chords[idx].symbol));
  });

  it('rates difficulty sensibly', () => {
    assert.ok(['Intermediate', 'Advanced'].includes(a.stats.difficulty), a.stats.difficulty);
  });
});

it('chord tones are spelled by letter from the root, not by key signature', async () => {
  const { spellChordTone, spellChordMidi } = await import('../src/lib/music/notes');
  // E9 inside a flat key: E–G♯–B–D–F♯, not E–A♭–B–D–G♭
  assert.deepEqual(
    [0, 4, 7, 10, 2].map((iv) => spellChordTone(4, iv, '9', true)),
    ['E', 'G♯', 'B', 'D', 'F♯'],
  );
  // Fm7 in a sharp key: F–A♭–C–E♭
  assert.deepEqual(
    [0, 3, 7, 10].map((iv) => spellChordTone(5, iv, 'm7', false)),
    ['F', 'A♭', 'C', 'E♭'],
  );
  // B♭13: the 13th is G, the 3rd is D
  assert.equal(spellChordTone(10, 9, '13', true), 'G');
  // C♯ major's 3rd crosses into the next octave-safe spelling: E♯ stays E♯
  assert.equal(spellChordTone(1, 4, '', false), 'E♯');
  // Octave follows the letter: B♯ sounding as C5 is B♯4
  assert.equal(spellChordMidi(72, 8, '', false), 'B♯4');
});

it('chromatic diminished chords are numbered as raised degrees', () => {
  const dim7 = (root: number) => ({ root, bass: root, quality: 'dim7' }) as Parameters<typeof romanNumeral>[0];
  // E°7 in E♭ major is ♯i°7 (E♮ leads up to F), not ♭ii°7
  assert.equal(romanNumeral(dim7(4), { tonic: 3, mode: 'major' }), '♯i°7');
  assert.equal(romanNumeral(dim7(1), { tonic: 0, mode: 'major' }), '♯i°7');
  assert.equal(romanNumeral(dim7(6), { tonic: 0, mode: 'major' }), '♯iv°7');
  // Diatonic vii°7 is untouched
  assert.equal(romanNumeral(dim7(11), { tonic: 0, mode: 'major' }), 'vii°7');
});
