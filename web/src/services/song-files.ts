'use client';

import type { NoteEvent } from '@/lib/music/types';
import type { Posteriorgram } from '@/lib/transcription/basic-pitch';
import { dequantize, N_PITCHES, quantize } from '@/lib/transcription/basic-pitch';
import type { PianoPosteriorgram } from '@/lib/transcription/piano-regress';

/**
 * Per-song files, kept in IndexedDB (the browser's on-device database): the audio itself,
 * the notes, and the model output (so sensitivity can be retuned without re-listening).
 * Keys are `${songId}/${name}`.
 */
const DB_NAME = 'earworm';
const STORE = 'files';
let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    // Ask the browser not to evict the library under storage pressure (best effort).
    void navigator.storage?.persist?.().catch(() => false);
  }
  return dbPromise;
}

function tx<T>(mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(STORE, mode);
        const req = run(t.objectStore(STORE));
        t.oncomplete = () => resolve(req.result);
        t.onerror = () => reject(t.error ?? req.error);
        t.onabort = () => reject(t.error ?? new Error('Storage write aborted'));
      }),
  );
}

async function put(key: string, value: unknown) {
  try {
    await tx('readwrite', (s) => s.put(value, key));
  } catch (e) {
    if (e instanceof DOMException && e.name === 'QuotaExceededError') throw new StorageFullError();
    throw e;
  }
}

function get<T>(key: string): Promise<T | undefined> {
  return tx<T | undefined>('readonly', (s) => s.get(key) as IDBRequest<T | undefined>);
}

export class StorageFullError extends Error {
  constructor() {
    super('Your browser is out of storage for Earworm. Delete a few songs (or free up space on your device), then try again.');
  }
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
  if (mimeType?.includes('webm')) return 'webm';
  return 'audio';
}

/** Store a picked/downloaded file as the song's audio. Returns the stored file name. */
export async function importAudio(id: string, blob: Blob, originalName: string): Promise<string> {
  const name = `audio.${safeExtension(originalName, blob.type)}`;
  await put(`${id}/audio`, blob);
  return name;
}

export async function getAudioBlob(id: string): Promise<Blob | null> {
  return (await get<Blob>(`${id}/audio`)) ?? null;
}

export async function writeNotes(id: string, notes: NoteEvent[]): Promise<void> {
  const compact = notes.map((n) => [n.pitch, Math.round(n.start * 1000), Math.round(n.end * 1000), Math.round(n.velocity * 100), n.hand === 'L' ? 0 : 1]);
  await put(`${id}/notes`, JSON.stringify({ v: 1, notes: compact }));
}

export async function readNotes(id: string): Promise<NoteEvent[] | null> {
  const raw = await get<string>(`${id}/notes`);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as { v: number; notes: number[][] };
  return parsed.notes.map(([pitch, s, e, v, h]) => ({ pitch, start: s / 1000, end: e / 1000, velocity: v / 100, hand: h === 0 ? 'L' : 'R' }));
}

export type StoredPosteriorgram = Posteriorgram | PianoPosteriorgram;

/** Model output quantised to bytes (same layout as the mobile app's piano.bin / posteriorgram.bin). */
export async function writePosteriorgram(id: string, post: StoredPosteriorgram): Promise<void> {
  const piano = 'engine' in post && post.engine === 'piano';
  const mats = piano ? [post.frames, post.onsets, post.offsets, post.velocities] : [post.onsets, post.frames];
  const size = post.nFrames * N_PITCHES;
  const body = new Uint8Array(4 + size * mats.length);
  body.set(new Uint8Array(new Uint32Array([post.nFrames]).buffer), 0);
  mats.forEach((m, i) => body.set(quantize(m), 4 + i * size));
  await put(`${id}/post`, { piano, bytes: body.buffer });
}

export async function readPosteriorgram(id: string): Promise<StoredPosteriorgram | null> {
  const rec = await get<{ piano: boolean; bytes: ArrayBuffer }>(`${id}/post`);
  if (!rec) return null;
  const bytes = new Uint8Array(rec.bytes);
  const nFrames = new Uint32Array(bytes.slice(0, 4).buffer)[0];
  const size = nFrames * N_PITCHES;
  const count = rec.piano ? 4 : 2;
  if (bytes.length < 4 + size * count) return null;
  const mat = (i: number) => dequantize(bytes.subarray(4 + i * size, 4 + (i + 1) * size));
  if (rec.piano) return { engine: 'piano', nFrames, frames: mat(0), onsets: mat(1), offsets: mat(2), velocities: mat(3) };
  return { nFrames, onsets: mat(0), frames: mat(1) };
}

export async function deleteSongFiles(id: string): Promise<void> {
  await tx('readwrite', (s) => s.delete(IDBKeyRange.bound(`${id}/`, `${id}/\uffff`)));
}

export async function songStorageBytes(id: string): Promise<number> {
  const blob = await getAudioBlob(id);
  const post = await get<{ bytes: ArrayBuffer }>(`${id}/post`);
  const notes = await get<string>(`${id}/notes`);
  return (blob?.size ?? 0) + (post?.bytes.byteLength ?? 0) + (notes?.length ?? 0);
}
