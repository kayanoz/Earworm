import { Asset } from 'expo-asset';
import * as DocumentPicker from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';

import { DEFAULT_SENSITIVITY } from '@/lib/transcription/pipeline';
import { enqueueTranscription, withForegroundWork } from '@/services/jobs';
import { requestPermission } from '@/services/notifications';
import { importAudio } from '@/services/song-files';
import { libraryStore, newSongId, upsertSong } from '@/store/library';
import { settingsStore } from '@/store/settings';

/** Everything the decoder can read: audio files, plus the soundtrack of common video files. */
export const IMPORT_MIME_TYPES = ['audio/*', 'video/mp4', 'video/quicktime', 'video/3gpp', 'video/webm', 'video/x-matroska'];
const MEDIA_EXTENSIONS = /\.(mp3|m4a|aac|wav|wave|flac|ogg|oga|opus|aif|aiff|caf|amr|wma|mp4|m4v|mov|3gp|webm|mkv)$/i;

/** "02 - Artist_Name - Song Title (Live).mp3" → { title: "Song Title (Live)", artist: "Artist Name" } */
/** Download-site and upload decorations that aren't part of a song's name. */
const NOISE =
  /\s*\((?:[^()]*\b(?:official|lyrics?|video|audio|visuali[sz]er|version|remaster(?:ed)?|mp3|m4a|kbps|\d{2,3}k|hd|hq|4k)\b[^()]*)\)\s*/gi;
/** A part made only of performance words ("Cello & Piano", "Piano Cover") isn't an artist. */
const PERFORMANCE =
  /^(?:(?:solo|piano|cello|violin|viola|flute|sax(?:ophone)?|guitar|organ|keys|strings|orchestra|choir|cover|instrumental|karaoke|acoustic|version|duet|and|&|\/|\+|x)\s*)+$/i;

/**
 * Guess title and artist from a file name. "Artist - Title" is the usual convention, but plenty
 * of files are "Title - Artist" or "Title - Piano Cover". Read it the other way round when the
 * right-hand part is an artist already in the library, or describes the performance.
 */
export function titleFromFileName(name: string, knownArtists: readonly string[] = []): { title: string; artist?: string } {
  const base = name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/\s*\(\d{1,2}\)$/, '') // "song (1).mp3": a second download of the same file
    .replace(/\s*\[[^\]]*\]\s*/g, ' ') // [BEST WEDDING VERSION], [Lyrics], [4K]…
    .replace(/([a-z])_s\b/gi, '$1\u2019s') // downloaders turn ' into _: Pachelbel_s → Pachelbel’s
    .replace(/\s+_\s+/g, ' & ') // and & or / into a spaced _: Cello _ Piano
    .replace(/[_]+/g, ' ')
    .replace(NOISE, ' ')
    .replace(/^\d{1,3}\s*[-.]\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const parts = base.split(/\s+[-–—]\s+/);
  if (parts.length >= 2) {
    const known = new Set(knownArtists.map((a) => a.trim().toLowerCase()));
    const first = parts[0].trim();
    const last = parts[parts.length - 1].trim();
    const lastIsArtist = known.has(last.toLowerCase()) && !known.has(first.toLowerCase());
    const bare = (x: string) => x.replace(/\([^()]*\)/g, '').trim();
    const lastIsPerformance = PERFORMANCE.test(bare(last)) && !PERFORMANCE.test(bare(first));
    if (lastIsArtist || lastIsPerformance) {
      return { artist: last, title: parts.slice(0, -1).join(' - ').trim() };
    }
    return { artist: first, title: parts.slice(1).join(' - ').trim() || base };
  }
  return { title: base || 'Untitled song' };
}

async function maybeAskForNotifications() {
  // Ask at a meaningful moment: right after the first upload, when the value is obvious.
  if (settingsStore.get().notifyOnComplete) await requestPermission().catch(() => false);
}

/** Android refuses writes when storage is nearly full, so check first and say so plainly. */
const MIN_FREE_BYTES = 300 * 1024 * 1024;

function freeSpaceBytes(): number | null {
  try {
    const free = Paths.availableDiskSpace;
    return Number.isFinite(free) && free > 0 ? free : null;
  } catch {
    return null;
  }
}

function assertEnoughSpace() {
  const free = freeSpaceBytes();
  if (free != null && free < MIN_FREE_BYTES) throw new StorageFullError();
}

/** Copy a local media file (audio or video) into the library and queue it for transcription. */
export async function importFromUri(uri: string, name: string, mimeType?: string | null): Promise<string> {
  // Start the background service now, while Earworm is on screen – Android won't allow it later.
  return withForegroundWork('Adding a song to Earworm', 'Getting ready…', () => copyAndQueue(uri, name, mimeType));
}

async function copyAndQueue(uri: string, name: string, mimeType?: string | null): Promise<string> {
  assertEnoughSpace();
  const id = newSongId();
  const fileName = await importAudio(id, uri, name, mimeType);
  const known = libraryStore.get().songs.map((x) => x.artist).filter((a): a is string => !!a);
  const { title, artist } = titleFromFileName(name, known);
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

/** Pick one or more files and queue them all. Returns the new song ids (empty if cancelled). */
export async function pickAndImportSongs(): Promise<string[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: IMPORT_MIME_TYPES, copyToCacheDirectory: true, multiple: true });
  if (res.canceled || !res.assets?.length) return [];
  const ids: string[] = [];
  for (const asset of res.assets) ids.push(await importFromUri(asset.uri, asset.name, asset.mimeType));
  return ids;
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export class LinkImportError extends Error {}

const STREAMING_HOSTS =
  /(^|\.)(youtube\.com|youtu\.be|spotify\.com|music\.apple\.com|soundcloud\.com|tiktok\.com|deezer\.com|tidal\.com|instagram\.com|music\.amazon\.)/i;

/** Turn common "share" links into direct-download links. Returns null for links we can't use. */
export function directDownloadUrl(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new LinkImportError('That doesn’t look like a link. Paste a full address starting with https://');
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new LinkImportError('Only web links (https://…) can be imported.');
  if (STREAMING_HOSTS.test(url.hostname)) {
    throw new LinkImportError(
      'Streaming services like YouTube, Spotify and Apple Music don’t allow their songs to be downloaded. Use a link to an audio file you have the rights to, or share a file from your phone.',
    );
  }
  // Dropbox: force the raw file instead of the preview page.
  if (/(^|\.)dropbox\.com$/i.test(url.hostname)) {
    url.searchParams.delete('dl');
    url.searchParams.set('raw', '1');
    return url.toString();
  }
  // Google Drive: /file/d/<id>/view → direct download.
  const drive = /^\/file\/d\/([^/]+)/.exec(url.pathname);
  if (/(^|\.)drive\.google\.com$/i.test(url.hostname) && drive) {
    return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(drive[1])}`;
  }
  return url.toString();
}

export class StorageFullError extends LinkImportError {
  constructor() {
    const free = freeSpaceBytes();
    super(
      `Your phone is almost out of storage${free != null ? ` (${Math.round(free / 1024 / 1024)} MB free)` : ''}. Free up some space, then try again.`,
    );
  }
}

function nameFromUrl(url: string): string {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '');
    return last || 'Linked song';
  } catch {
    return 'Linked song';
  }
}

/** Download an audio/video file from a direct link, then import it like any other file. */
export async function importFromLink(raw: string): Promise<string> {
  const url = directDownloadUrl(raw);
  return withForegroundWork('Adding a song to Earworm', 'Downloading…', () => downloadAndImport(url));
}

async function downloadAndImport(url: string): Promise<string> {
  assertEnoughSpace();
  const dir = new Directory(Paths.cache, `link-${Date.now()}`);
  dir.create({ intermediates: true, idempotent: true });
  try {
    let file: File;
    try {
      file = await File.downloadFileAsync(url, dir);
    } catch {
      throw new LinkImportError('Couldn’t download that link. Check your connection and that the link is public.');
    }
    const type = file.type ?? '';
    const looksLikeMedia = type.startsWith('audio/') || type.startsWith('video/') || MEDIA_EXTENSIONS.test(file.name);
    if (!looksLikeMedia || type.startsWith('text/html')) {
      throw new LinkImportError('That link opens a web page, not an audio file. Use a link that downloads an MP3, M4A, WAV or video file directly.');
    }
    if (file.size < 4096) {
      // An empty download on a nearly full phone means Android refused to write it.
      const free = freeSpaceBytes();
      if (free != null && free < MIN_FREE_BYTES * 4) throw new StorageFullError();
      throw new LinkImportError('The downloaded file is empty or too small to be a song.');
    }
    const name = MEDIA_EXTENSIONS.test(file.name) ? file.name : nameFromUrl(url);
    return await importFromUri(file.uri, name, type || null);
  } finally {
    try {
      dir.delete();
    } catch {
      // Cache is cleaned by the OS eventually.
    }
  }
}

// ---------------------------------------------------------------------------
// Demo
// ---------------------------------------------------------------------------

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
