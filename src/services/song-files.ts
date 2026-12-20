import { Directory, File, Paths } from 'expo-file-system';

import type { NoteEvent } from '@/lib/music/types';
import type { Posteriorgram } from '@/lib/transcription/basic-pitch';
import { dequantize, N_PITCHES, quantize } from '@/lib/transcription/basic-pitch';
import type { PianoPosteriorgram } from '@/lib/transcription/piano-regress';

/** Root folder holding one sub-folder per song. */
function songsRoot(): Directory {
  const dir = new Directory(Paths.document, 'songs');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function songDir(id: string): Directory {
  const dir = new Directory(songsRoot(), id);
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function audioFileFor(id: string, fileName: string): File {
  return new File(songDir(id), fileName);
}

export function safeExtension(name: string, mimeType?: string | null): string {
  const m = /\.([a-z0-9]{2,5})$/i.exec(name);
  if (m) return m[1].toLowerCase();
  if (mimeType?.includes('mpeg')) return 'mp3';
  if (mimeType?.includes('wav')) return 'wav';
  if (mimeType?.includes('aac') || mimeType?.includes('mp4') || mimeType?.includes('m4a')) return 'm4a';
  if (mimeType?.includes('flac')) return 'flac';
  if (mimeType?.includes('ogg')) return 'ogg';
  if (mimeType?.includes('quicktime')) return 'mov';
  if (mimeType?.includes('3gpp')) return '3gp';
  if (mimeType?.includes('webm')) return 'webm';
  if (mimeType?.includes('matroska')) return 'mkv';
  return 'audio';
}

/** Copy a picked/bundled file into the song folder. Returns the stored file name. */
export async function importAudio(id: string, sourceUri: string, originalName: string, mimeType?: string | null): Promise<string> {
  const ext = safeExtension(originalName, mimeType);
  const name = `audio.${ext}`;
  const dest = audioFileFor(id, name);
  if (dest.exists) dest.delete();
  await new File(sourceUri).copy(dest);
  return name;
}

export async function writeNotes(id: string, notes: NoteEvent[]): Promise<void> {
  const f = new File(songDir(id), 'notes.json');
  // Round to milliseconds to keep files small.
  const compact = notes.map((n) => [n.pitch, Math.round(n.start * 1000), Math.round(n.end * 1000), Math.round(n.velocity * 100), n.hand === 'L' ? 0 : 1]);
  if (!f.exists) f.create();
  await f.write(JSON.stringify({ v: 1, notes: compact }));
}

export async function readNotes(id: string): Promise<NoteEvent[] | null> {
  const f = new File(songDir(id), 'notes.json');
  if (!f.exists) return null;
  const parsed = JSON.parse(await f.text()) as { v: number; notes: number[][] };
  return parsed.notes.map(([pitch, s, e, v, h]) => ({ pitch, start: s / 1000, end: e / 1000, velocity: v / 100, hand: h === 0 ? 'L' : 'R' }));
}

/** Any engine's stored model output. */
export type StoredPosteriorgram = Posteriorgram | PianoPosteriorgram;

/**
 * Store the model output quantised to bytes so sensitivity can be changed later without
 * re-running the model. Basic Pitch keeps onsets + frames in posteriorgram.bin; the piano engine
 * keeps frames, onsets, offsets and velocities in piano.bin. Only the latest engine's file is kept.
 */
export async function writePosteriorgram(id: string, post: StoredPosteriorgram): Promise<void> {
  const piano = 'engine' in post && post.engine === 'piano';
  const f = new File(songDir(id), piano ? 'piano.bin' : 'posteriorgram.bin');
  const other = new File(songDir(id), piano ? 'posteriorgram.bin' : 'piano.bin');
  if (other.exists) other.delete();
  const mats = piano ? [post.frames, post.onsets, post.offsets, post.velocities] : [post.onsets, post.frames];
  const size = post.nFrames * N_PITCHES;
  const body = new Uint8Array(4 + size * mats.length);
  body.set(new Uint8Array(new Uint32Array([post.nFrames]).buffer), 0);
  mats.forEach((m, i) => body.set(quantize(m), 4 + i * size));
  if (!f.exists) f.create();
  await f.write(body);
}

export async function readPosteriorgram(id: string): Promise<StoredPosteriorgram | null> {
  const piano = new File(songDir(id), 'piano.bin');
  const f = piano.exists ? piano : new File(songDir(id), 'posteriorgram.bin');
  if (!f.exists) return null;
  const bytes = await f.bytes();
  const nFrames = new Uint32Array(bytes.slice(0, 4).buffer)[0];
  const size = nFrames * N_PITCHES;
  const count = piano.exists ? 4 : 2;
  if (bytes.length < 4 + size * count) return null;
  const mat = (i: number) => dequantize(bytes.subarray(4 + i * size, 4 + (i + 1) * size));
  if (piano.exists) return { engine: 'piano', nFrames, frames: mat(0), onsets: mat(1), offsets: mat(2), velocities: mat(3) };
  return { nFrames, onsets: mat(0), frames: mat(1) };
}

export function deleteSongFiles(id: string): void {
  const dir = new Directory(songsRoot(), id);
  if (dir.exists) dir.delete();
}

export function songStorageBytes(id: string): number {
  const dir = new Directory(songsRoot(), id);
  if (!dir.exists) return 0;
  let total = 0;
  for (const item of dir.list()) if (item instanceof File) total += item.size ?? 0;
  return total;
}
