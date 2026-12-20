import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { melBands, segmentLogMel, N_MELS } from '../src/lib/transcription/piano-frontend';
import {
  decodePianoNotes,
  pianoSegmentCount,
  pianoSegmentStart,
  pianoThresholdsFor,
  placeSegment,
  SEGMENT_FRAMES,
  type PianoPosteriorgram,
} from '../src/lib/transcription/piano-regress';

const K = 88;

function blank(nFrames: number): PianoPosteriorgram {
  const z = () => new Float32Array(nFrames * K);
  return { engine: 'piano', nFrames, frames: z(), onsets: z(), offsets: z(), velocities: z() };
}

/** Write a regression bump (peak 1 at `center`, falling 0.2/frame) for `key`. */
function bump(m: Float32Array, key: number, center: number) {
  for (let d = -4; d <= 4; d++) m[(center + d) * K + key] = Math.max(m[(center + d) * K + key], 1 - Math.abs(d) * 0.2);
}

describe('piano decoder', () => {
  it('turns onset/offset peaks into a timed note', () => {
    const p = blank(300);
    const key = 39; // C4
    bump(p.onsets, key, 50);
    bump(p.offsets, key, 150);
    for (let f = 50; f < 152; f++) p.frames[f * K + key] = 0.9;
    p.velocities[50 * K + key] = 0.7;
    const notes = decodePianoNotes(p, pianoThresholdsFor(0.5));
    assert.equal(notes.length, 1);
    assert.equal(notes[0].pitch, 60);
    assert.ok(Math.abs(notes[0].start - 0.5) < 0.006);
    assert.ok(Math.abs(notes[0].end - 1.5) < 0.03, `end ${notes[0].end}`);
    assert.ok(Math.abs(notes[0].velocity - 0.7) < 1e-6);
  });

  it('recovers sub-frame onset timing from an asymmetric peak', () => {
    const p = blank(100);
    const v = [0.2, 0.5, 0.9, 0.7, 0.3];
    v.forEach((x, i) => (p.onsets[(30 + i) * K] = x));
    for (let f = 32; f < 60; f++) p.frames[f * K] = 0.8;
    const [n] = decodePianoNotes(p, pianoThresholdsFor(0.5));
    // peak at frame 32, leaning towards 33: shift = (0.7-0.5)/(0.9-0.5)/2 = 0.25
    assert.ok(Math.abs(n.start - 0.3225) < 1e-6, `start ${n.start}`);
  });

  it('splits a re-struck held key into two notes', () => {
    const p = blank(300);
    bump(p.onsets, 10, 40);
    bump(p.onsets, 10, 120);
    for (let f = 40; f < 200; f++) p.frames[f * K + 10] = 0.9;
    const notes = decodePianoNotes(p, pianoThresholdsFor(0.5));
    assert.equal(notes.length, 2);
    assert.ok(notes[0].end <= notes[1].start);
  });

  it('ignores weak onsets unless sensitivity is raised', () => {
    const p = blank(200);
    [0.05, 0.12, 0.2, 0.12, 0.05].forEach((x, i) => (p.onsets[(60 + i) * K + 5] = x));
    for (let f = 62; f < 90; f++) p.frames[f * K + 5] = 0.5;
    assert.equal(decodePianoNotes(p, pianoThresholdsFor(0.5)).length, 0);
    assert.equal(decodePianoNotes(p, pianoThresholdsFor(0.9)).length, 1);
  });
});

describe('piano segmenting', () => {
  it('covers every frame exactly once', () => {
    for (const seconds of [3, 10, 10.5, 17, 61.3, 240]) {
      const samples = Math.round(seconds * 16000);
      const total = Math.ceil(samples / 160);
      const n = pianoSegmentCount(samples);
      const dest = new Float32Array(total * K).fill(-1);
      for (let i = 0; i < n; i++) {
        const seg = new Float32Array(SEGMENT_FRAMES * K);
        for (let f = 0; f < SEGMENT_FRAMES; f++) seg[f * K] = pianoSegmentStart(i) / 160 + f; // absolute frame
        placeSegment(seg, i, n, dest, total);
      }
      for (let f = 0; f < total; f++) assert.equal(dest[f * K], f, `${seconds}s frame ${f}`);
      assert.ok(pianoSegmentStart(n - 1) < samples || n === 1);
    }
  });
});

describe('piano front-end', () => {
  it('builds 229 normalised mel bands', () => {
    const b = melBands();
    assert.equal(b.length, N_MELS);
    assert.ok(b.every((x) => x.weights.length > 0));
  });

  it('puts a 440 Hz tone in the right band', () => {
    const sr = 16000;
    const audio = new Float32Array(sr * 2);
    for (let i = 0; i < audio.length; i++) audio[i] = 0.5 * Math.sin((2 * Math.PI * 440 * i) / sr);
    const mel = segmentLogMel(audio, 0);
    const row = 100 * N_MELS;
    let best = 0;
    for (let m = 1; m < N_MELS; m++) if (mel[row + m] > mel[row + best]) best = m;
    const bands = melBands();
    const bin = Math.round((440 * 2048) / sr);
    const { first, weights } = bands[best];
    assert.ok(bin >= first && bin < first + weights.length, `band ${best} [${first}, ${first + weights.length})`);
    // silence after the audio ends sits at the floor
    assert.equal(mel[900 * N_MELS + best], -100);
  });
});

describe('piano note filtering', () => {
  it('drops quiet blips but keeps short loud notes', async () => {
    const { pianoNotesToEvents } = await import('../src/lib/transcription/piano-regress');
    const p = blank(300);
    for (const [key, at, len, vel] of [[20, 40, 4, 0.25], [30, 40, 4, 0.8], [40, 100, 60, 0.25]] as const) {
      bump(p.onsets, key, at);
      for (let f = at; f < at + len; f++) p.frames[f * K + key] = 0.9;
      p.velocities[at * K + key] = vel;
    }
    const kept = pianoNotesToEvents(p, 0.5).map((n) => n.pitch).sort();
    assert.deepEqual(kept, [51, 61]);
  });
});
