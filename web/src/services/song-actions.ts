'use client';

import { notesToMidi } from '@/lib/music/midi-file';
import { asciiName } from '@/lib/music/notes';
import { cancelTranscription } from '@/services/jobs';
import { deleteSongFiles, readNotes } from '@/services/song-files';
import { removeSongFromLibrary, type Song } from '@/store/library';

/**
 * Export the transcription as a standard MIDI file: through the share sheet where the browser
 * supports sharing files (iPhone, Android), otherwise as a download.
 * Returns 'shared' | 'downloaded' | false (no notes / cancelled).
 */
export async function exportMidi(song: Song): Promise<'shared' | 'downloaded' | false> {
  const notes = await readNotes(song.id);
  if (!notes?.length) return false;
  const bytes = notesToMidi(notes, song.bpm ?? 120, asciiName(song.title));
  const safe =
    asciiName(song.title)
      .replace(/[^a-z0-9 _-]/gi, '')
      .trim() || 'earworm';
  const file = new File([bytes as BlobPart], `${safe}.mid`, { type: 'audio/midi' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (coarse && nav.share && nav.canShare?.({ files: [file] })) {
    try {
      await nav.share({ files: [file], title: `${song.title} (MIDI)` });
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false;
      // Fall through to a download.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}

/** Remove a song and everything stored for it. Ask the user first (the UI shows a confirm sheet). */
export async function deleteSong(song: Song): Promise<void> {
  cancelTranscription(song.id);
  removeSongFromLibrary(song.id);
  try {
    await deleteSongFiles(song.id);
  } catch {
    // Files may already be gone.
  }
}
