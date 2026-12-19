import type { NoteEvent } from './types';

const PPQ = 480;

function vlq(n: number): number[] {
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) {
    bytes.unshift((n & 0x7f) | 0x80);
    n >>= 7;
  }
  return bytes;
}

function str(s: string): number[] {
  return Array.from(s).map((c) => c.charCodeAt(0) & 0x7f);
}

function u32(n: number): number[] {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function chunk(type: string, data: number[]): number[] {
  return [...str(type), ...u32(data.length), ...data];
}

function track(name: string, notes: NoteEvent[], bpm: number, channel: number, withTempo: boolean): number[] {
  const secToTick = (s: number) => Math.max(0, Math.round((s * bpm * PPQ) / 60));
  const events: { tick: number; data: number[]; order: number }[] = [];
  const nameBytes = str(name);
  events.push({ tick: 0, data: [0xff, 0x03, ...vlq(nameBytes.length), ...nameBytes], order: 0 });
  if (withTempo) {
    const mpq = Math.round(60_000_000 / bpm);
    events.push({ tick: 0, data: [0xff, 0x51, 0x03, (mpq >> 16) & 0xff, (mpq >> 8) & 0xff, mpq & 0xff], order: 0 });
    events.push({ tick: 0, data: [0xff, 0x58, 0x04, 4, 2, 24, 8], order: 0 });
  }
  events.push({ tick: 0, data: [0xc0 | channel, 0], order: 1 }); // Acoustic Grand Piano
  for (const n of notes) {
    const vel = Math.max(1, Math.min(127, Math.round(20 + n.velocity * 100)));
    events.push({ tick: secToTick(n.start), data: [0x90 | channel, n.pitch, vel], order: 3 });
    events.push({ tick: secToTick(n.end), data: [0x80 | channel, n.pitch, 0], order: 2 });
  }
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const bytes: number[] = [];
  let last = 0;
  for (const e of events) {
    bytes.push(...vlq(e.tick - last), ...e.data);
    last = e.tick;
  }
  bytes.push(0x00, 0xff, 0x2f, 0x00);
  return chunk('MTrk', bytes);
}

/** Standard MIDI File (type 1): tempo map + right hand + left hand. */
export function notesToMidi(notes: NoteEvent[], bpm: number, title: string): Uint8Array {
  const safeBpm = bpm > 20 && bpm < 300 ? bpm : 120;
  const rh = notes.filter((n) => n.hand === 'R');
  const lh = notes.filter((n) => n.hand === 'L');
  const header = chunk('MThd', [0, 1, 0, 2, (PPQ >> 8) & 0xff, PPQ & 0xff]);
  const t1 = track(`${title} – Right hand`, rh, safeBpm, 0, true);
  const t2 = track(`${title} – Left hand`, lh, safeBpm, 1, false);
  return Uint8Array.from([...header, ...t1, ...t2]);
}
