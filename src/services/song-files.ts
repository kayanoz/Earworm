import { Directory, File, Paths } from 'expo-file-system';

import type { NoteEvent } from '@/lib/music/types';
import type { Posteriorgram } from '@/lib/transcription/basic-pitch';
import { dequantize, N_PITCHES, quantize } from '@/lib/transcription/basic-pitch';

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

/** Store the model output (onsets + frames) quantised to bytes so sensitivity can be changed later without re-running the model. */
export async function writePosteriorgram(id: string, post: Posteriorgram): Promise<void> {
  const f = new File(songDir(id), 'posteriorgram.bin');
  const header = new Uint8Array(new Uint32Array([post.nFrames]).buffer);
  const body = new Uint8Array(4 + post.nFrames * N_PITCHES * 2);
  body.set(header, 0);
  body.set(quantize(post.onsets), 4);
  body.set(quantize(post.frames), 4 + post.nFrames * N_PITCHES);
  if (!f.exists) f.create();
  await f.write(body);
}

export async function readPosteriorgram(id: string): Promise<Posteriorgram | null> {
  const f = new File(songDir(id), 'posteriorgram.bin');
  if (!f.exists) return null;
  const bytes = await f.bytes();
  const nFrames = new Uint32Array(bytes.slice(0, 4).buffer)[0];
  const size = nFrames * N_PITCHES;
  if (bytes.length < 4 + size * 2) return null;
  return {
    nFrames,
    onsets: dequantize(bytes.subarray(4, 4 + size)),
    frames: dequantize(bytes.subarray(4 + size, 4 + size * 2)),
  };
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
