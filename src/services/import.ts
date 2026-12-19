import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';

import { DEFAULT_SENSITIVITY } from '@/lib/transcription/pipeline';
import { enqueueTranscription } from '@/services/jobs';
import { requestPermission } from '@/services/notifications';
import { importAudio } from '@/services/song-files';
import { libraryStore, newSongId, upsertSong } from '@/store/library';
import { settingsStore } from '@/store/settings';

/** "02 - Artist_Name - Song Title (Live).mp3" → { title: "Song Title (Live)", artist: "Artist Name" } */
export function titleFromFileName(name: string): { title: string; artist?: string } {
  const base = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/^\d{1,3}\s*[-.]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = base.split(/\s+-\s+/);
  if (parts.length >= 2) return { artist: parts[0].trim(), title: parts.slice(1).join(' - ').trim() || base };
  return { title: base || 'Untitled song' };
}

async function maybeAskForNotifications() {
  // Ask at a meaningful moment: right after the first upload, when the value is obvious.
  if (settingsStore.get().notifyOnComplete) await requestPermission().catch(() => false);
}

export async function pickAndImportSong(): Promise<string | null> {
  const res = await DocumentPicker.getDocumentAsync({ type: ['audio/*'], copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return null;
  const asset = res.assets[0];
  const id = newSongId();
  const fileName = await importAudio(id, asset.uri, asset.name, asset.mimeType);
  const { title, artist } = titleFromFileName(asset.name);
  upsertSong({
    id,
    title,
    artist,
    createdAt: Date.now(),
    duration: 0,
    audioFile: fileName,
    status: 'queued',
    sensitivity: DEFAULT_SENSITIVITY,
  });
  enqueueTranscription(id);
  void maybeAskForNotifications();
  return id;
}

export const DEMO_TITLE = 'Sunday Glow';

export function hasDemo(): boolean {
  return libraryStore.get().songs.some((s) => s.isDemo);
}

/** Import the bundled original demo piece and transcribe it with the real on-device pipeline. */
export async function importDemoSong(): Promise<string> {
  const existing = libraryStore.get().songs.find((s) => s.isDemo);
  if (existing) return existing.id;
  const asset = Asset.fromModule(require('../../assets/demo/sunday-glow.wav'));
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const id = newSongId();
  const fileName = await importAudio(id, uri, 'sunday-glow.wav', 'audio/wav');
  upsertSong({
    id,
    title: DEMO_TITLE,
    artist: 'Earworm demo · neo-soul piano',
    createdAt: Date.now(),
    duration: 49,
    audioFile: fileName,
    status: 'queued',
    sensitivity: DEFAULT_SENSITIVITY,
    isDemo: true,
  });
  enqueueTranscription(id);
  return id;
}
