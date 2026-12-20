import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { dropOvertoneGhosts, mergeHeldFragments } from '../src/lib/transcription/notes-from-raw';

import {
  ANNOT_N_FRAMES,
  AUDIO_N_SAMPLES,
  fillWindow,
  frameToTime,
  HOP_SIZE,
  N_PITCHES,
  outputToNotes,
  quantize,
  dequantize,
  unwrapWindows,
  windowCount,
} from '../src/lib/transcription/basic-pitch';
import { assignHands } from '../src/lib/transcription/hands';
import { rawToNoteEvents } from '../src/lib/transcription/notes-from-raw';

function posteriorgram(nFrames: number, notes: { pitch: number; from: number; to: number; amp?: number }[]) {
  const frames = new Float32Array(nFrames * N_PITCHES);
  const onsets = new Float32Array(nFrames * N_PITCHES);
  for (const n of notes) {
    const p = n.pitch - 21;
    for (let t = n.from; t < n.to; t++) frames[t * N_PITCHES + p] = n.amp ?? 0.8;
    onsets[n.from * N_PITCHES + p] = 0.9;
  }
  return { nFrames, frames, onsets };
}

describe('basic pitch windowing', () => {
  it('computes window counts and fills windows with front padding', () => {
    const audio = new Float32Array(SAMPLE_RATE_SECONDS(5)).map((_, i) => (i % 100) / 100);
    const n = windowCount(audio.length);
    assert.equal(n, Math.ceil((audio.length + 3840) / HOP_SIZE));
    const w = new Float32Array(AUDIO_N_SAMPLES);
    fillWindow(audio, 0, w);
    assert.equal(w[0], 0); // padded
    assert.equal(w[3840], audio[0]);
    fillWindow(audio, 1, w);
    assert.equal(w[0], audio[HOP_SIZE - 3840]);
  });

  it('unwraps overlapping windows', () => {
    const bins = 2;
    const win = (v: number) => new Float32Array(ANNOT_N_FRAMES * bins).fill(v);
    const out = unwrapWindows([win(1), win(2)], bins, HOP_SIZE * 2);
    assert.equal(out.length, 142 * 2 * bins);
    assert.equal(out[0], 1);
    assert.equal(out[out.length - 1], 2);
  });

  it('maps frames to seconds', () => {
    assert.ok(Math.abs(frameToTime(86) - 86 * (256 / 22050)) < 1e-9);
  });
});

function SAMPLE_RATE_SECONDS(s: number) {
  return Math.round(s * 22050);
}

describe('note creation', () => {
  it('extracts notes with onsets and lengths', () => {
    const post = posteriorgram(200, [
      { pitch: 60, from: 10, to: 60 },
      { pitch: 64, from: 10, to: 60 },
      { pitch: 67, from: 100, to: 180 },
    ]);
    const notes = outputToNotes(post).sort((a, b) => a.startFrame - b.startFrame || a.pitch - b.pitch);
    assert.deepEqual(
      notes.map((n) => n.pitch),
      [60, 64, 67],
    );
    assert.equal(notes[0].startFrame, 10);
    assert.ok(Math.abs(notes[0].endFrame - 60) <= 1);
  });

  it('drops notes shorter than the minimum length', () => {
    const post = posteriorgram(100, [{ pitch: 60, from: 10, to: 18 }]);
    assert.equal(outputToNotes(post).length, 0);
  });

  it('recovers onset-less sustained energy via the melodia pass', () => {
    const post = posteriorgram(100, [{ pitch: 72, from: 20, to: 70 }]);
    post.onsets.fill(0);
    const notes = outputToNotes(post, { inferOnsets: false });
    assert.equal(notes.length, 1);
    assert.equal(notes[0].pitch, 72);
  });

  it('round-trips quantisation within 1/255', () => {
    const m = Float32Array.from([0, 0.25, 0.5, 1]);
    const back = dequantize(quantize(m));
    for (let i = 0; i < m.length; i++) assert.ok(Math.abs(back[i] - m[i]) <= 1 / 255);
  });

  it('converts raw notes to timed, hand-assigned events', () => {
    const events = rawToNoteEvents([
      { startFrame: 10, endFrame: 60, pitch: 36, amplitude: 0.7 },
      { startFrame: 10, endFrame: 60, pitch: 64, amplitude: 0.7 },
      { startFrame: 10, endFrame: 60, pitch: 67, amplitude: 0.7 },
    ]);
    assert.equal(events.length, 3);
    assert.equal(events.find((e) => e.pitch === 36)?.hand, 'L');
    assert.equal(events.find((e) => e.pitch === 67)?.hand, 'R');
  });
});

describe('hand assignment', () => {
  it('splits a wide chord at its largest gap', () => {
    const mk = (pitch: number) => ({ pitch, start: 0, end: 1, velocity: 0.7, hand: 'R' as const });
    const out = assignHands([mk(43), mk(50), mk(62), mk(65), mk(69)]);
    const lh = out.filter((n) => n.hand === 'L').map((n) => n.pitch);
    assert.deepEqual(lh, [43, 50]);
  });
});

describe('note cleanup', () => {
  const raw = (pitch: number, startFrame: number, endFrame: number, amplitude: number, onset: number) => ({ pitch, startFrame, endFrame, amplitude, onset });

  it('merges a weak-attack fragment back into the held note it continues', () => {
    const out = mergeHeldFragments([raw(60, 0, 80, 0.6, 0.9), raw(60, 82, 150, 0.4, 0.4)]);
    assert.equal(out.length, 1);
    assert.equal(out[0].endFrame, 150);
  });

  it('keeps a real re-strike of the same pitch', () => {
    const out = mergeHeldFragments([raw(60, 0, 40, 0.6, 0.9), raw(60, 42, 80, 0.6, 0.88)]);
    assert.equal(out.length, 2);
  });

  it('drops a quiet octave-plus-fifth ghost but keeps octaves and loud upper notes', () => {
    const out = dropOvertoneGhosts([
      raw(48, 0, 100, 0.8, 0.9), // fundamental
      raw(67, 1, 90, 0.35, 0.85), // +19, much quieter → ghost
      raw(60, 0, 100, 0.3, 0.6), // +12 octave → always kept
      raw(72, 2, 100, 0.7, 0.9), // +24 but nearly as loud → real
    ]);
    assert.deepEqual(out.map((n) => n.pitch).sort(), [48, 60, 72]);
  });
});
