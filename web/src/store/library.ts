'use client';

import { createPersistedStore } from './create-store';

export type SongStatus = 'queued' | 'processing' | 'ready' | 'failed';

export interface Song {
  id: string;
  title: string;
  artist?: string;
  createdAt: number;
  duration: number;
  /** File name of the copied audio inside the song folder, or null if audio was removed. */
  audioFile: string | null;
  status: SongStatus;
  error?: string;
  /** Raw technical error, kept for the “Error details” view and bug reports. */
  errorDetail?: string;
  noteCount?: number;
  keyName?: string;
  bpm?: number;
  difficulty?: string;
  /** Transcription sensitivity 0..1 (maps to onset/frame thresholds). */
  sensitivity: number;
  /** Engine that produced the current notes (absent: Basic Pitch, songs from before 1.2). */
  engine?: 'piano' | 'basic';
  lastPlayedAt?: number;
  lastPosition?: number;
  favorite?: boolean;
  /** Concept ids detected by the theory engine, most important first. */
  concepts?: string[];
  isDemo?: boolean;
}

interface LibraryState {
  songs: Song[];
}

export const libraryStore = createPersistedStore<LibraryState>('earworm.library.v1', { songs: [] }, (raw) => ({
  songs: Array.isArray(raw?.songs)
    ? raw.songs.map((s: Song) =>
        // A song left "processing" by a killed app can't resume – mark it failed so the user can retry.
        s.status === 'processing' || s.status === 'queued' ? { ...s, status: 'failed', error: 'Interrupted – tap to retry.' } : s,
      )
    : [],
}));

export function useSongs() {
  return libraryStore.useSelect((s) => s.songs);
}

export function useSong(id: string | undefined) {
  return libraryStore.useSelect((s) => s.songs.find((x) => x.id === id));
}

export function getSong(id: string) {
  return libraryStore.get().songs.find((s) => s.id === id);
}

export function upsertSong(song: Song) {
  libraryStore.set((s) => {
    const exists = s.songs.some((x) => x.id === song.id);
    return { songs: exists ? s.songs.map((x) => (x.id === song.id ? song : x)) : [song, ...s.songs] };
  });
}

export function updateSong(id: string, patch: Partial<Song>) {
  libraryStore.set((s) => ({ songs: s.songs.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
}

export function removeSongFromLibrary(id: string) {
  libraryStore.set((s) => ({ songs: s.songs.filter((x) => x.id !== id) }));
}

export function newSongId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}
