import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';

import { asciiName } from '@/lib/music/notes';
import { notesToMidi } from '@/lib/music/midi-file';
import { cancelTranscription } from '@/services/jobs';
import { deleteSongFiles, readNotes } from '@/services/song-files';
import { removeSongFromLibrary, type Song } from '@/store/library';

export async function exportMidi(song: Song): Promise<boolean> {
  const notes = await readNotes(song.id);
  if (!notes?.length) return false;
  const bytes = notesToMidi(notes, song.bpm ?? 120, asciiName(song.title));
  const safe =
    asciiName(song.title)
      .replace(/[^a-z0-9 _-]/gi, '')
      .trim() || 'earworm';
  const file = new File(Paths.cache, `${safe}.mid`);
  if (file.exists) file.delete();
  file.create();
  await file.write(bytes);
  if (!(await Sharing.isAvailableAsync())) return false;
  await Sharing.shareAsync(file.uri, { mimeType: 'audio/midi', dialogTitle: `Export “${song.title}” as MIDI`, UTI: 'public.midi-audio' });
  return true;
}

export function confirmDelete(song: Song, onDeleted?: () => void) {
  Alert.alert(
    `Delete “${song.title}”?`,
    'The transcription and the copy of the audio stored in Earworm will be removed. The original file on your phone is not affected.',
    [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          cancelTranscription(song.id);
          removeSongFromLibrary(song.id);
          try {
            deleteSongFiles(song.id);
          } catch {
            // Files may already be gone.
          }
          onDeleted?.();
        },
      },
    ],
  );
}
