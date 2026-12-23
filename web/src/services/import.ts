'use client';

import { DEFAULT_SENSITIVITY } from '@/lib/transcription/pipeline';
import { enqueueTranscription } from '@/services/jobs';
import { requestPermission } from '@/services/notifications';
import { importAudio } from '@/services/song-files';
import { warmUp } from '@/services/transcriber';
import { libraryStore, newSongId, upsertSong } from '@/store/library';
import { settingsStore } from '@/store/settings';

/** Everything the browser's decoder can usually read: audio files, plus the soundtrack of common video files. */
export const IMPORT_ACCEPT = 'audio/*,video/mp4,video/quicktime,video/webm,.mp3,.m4a,.aac,.wav,.flac,.ogg,.opus,.aif,.aiff,.caf,.mp4,.m4v,.mov,.webm';
const MEDIA_EXTENSIONS = /\.(mp3|m4a|aac|wav|wave|flac|ogg|oga|opus|aif|aiff|caf|amr|wma|mp4|m4v|mov|3gp|webm|mkv)$/i;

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
    .replace(/\s*\(\d{1,2}\)$/, '')
    .replace(/\s*\[[^\]]*\]\s*/g, ' ')
    .replace(/([a-z])_s\b/gi, '$1\u2019s')
    .replace(/\s+_\s+/g, ' & ')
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
  if (settingsStore.get().notifyOnComplete) await requestPermission().catch(() => false);
}

/** Store a media file (audio or video) in the library and queue it for transcription. */
export async function importBlob(blob: Blob, name: string): Promise<string> {
  const id = newSongId();
  const fileName = await importAudio(id, blob, name);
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
  return id;
}

/** Import files chosen with an <input type="file" multiple>. Returns the new song ids. */
export async function importFiles(files: FileList | File[]): Promise<string[]> {
  const list = Array.from(files);
  if (!list.length) return [];
  warmUp(settingsStore.get().engine);
  const ids: string[] = [];
  for (const f of list) ids.push(await importBlob(f, f.name));
  void maybeAskForNotifications();
  return ids;
}

/** Open the browser's file picker (multiple files) and import the result. */
export function pickAndImportSongs(): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = IMPORT_ACCEPT;
    input.multiple = true;
    input.style.display = 'none';
    let settled = false;
    input.onchange = () => {
      settled = true;
      const files = input.files ? Array.from(input.files) : [];
      input.remove();
      importFiles(files).then(resolve, reject);
    };
    // Cancelled pickers fire 'cancel' in modern browsers; otherwise the promise just stays pending harmlessly.
    input.addEventListener('cancel', () => {
      if (!settled) resolve([]);
      input.remove();
    });
    document.body.appendChild(input);
    input.click();
  });
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export class LinkImportError extends Error {}

const STREAMING_HOSTS =
  /(^|\.)(youtube\.com|youtu\.be|spotify\.com|music\.apple\.com|soundcloud\.com|tiktok\.com|deezer\.com|tidal\.com|instagram\.com|music\.amazon\.)/i;

/** Turn common "share" links into direct-download links. */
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
      'Streaming services like YouTube, Spotify and Apple Music don’t allow their songs to be downloaded. Use a link to an audio file you have the rights to, or choose a file from your device.',
    );
  }
  if (/(^|\.)dropbox\.com$/i.test(url.hostname)) {
    url.searchParams.delete('dl');
    url.searchParams.set('raw', '1');
    return url.toString();
  }
  const drive = /^\/file\/d\/([^/]+)/.exec(url.pathname);
  if (/(^|\.)drive\.google\.com$/i.test(url.hostname) && drive) {
    return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(drive[1])}`;
  }
  return url.toString();
}

function nameFromUrl(url: string): string {
  try {
    const last = decodeURIComponent(new URL(url).pathname.split('/').filter(Boolean).pop() ?? '');
    return last || 'Linked song';
  } catch {
    return 'Linked song';
  }
}

function nameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*[^']*''([^;]+)/i.exec(header);
  if (star) return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ''));
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}

/**
 * Download an audio/video file from a direct link, then import it like any other file.
 * Browsers only allow this when the host permits cross-site downloads (CORS); many file hosts
 * do, some don't. When they don't, the message says to download the file and choose it instead.
 */
export async function importFromLink(raw: string): Promise<string> {
  const url = directDownloadUrl(raw);
  warmUp(settingsStore.get().engine);
  let res: Response;
  try {
    res = await fetch(url, { mode: 'cors', credentials: 'omit' });
  } catch {
    throw new LinkImportError(
      'That site doesn’t let browsers download its files directly. Download the file to your device first, then use Choose files.',
    );
  }
  if (!res.ok) throw new LinkImportError(`Couldn’t download that link (error ${res.status}). Check that the link is public.`);
  const type = res.headers.get('content-type') ?? '';
  const name = nameFromDisposition(res.headers.get('content-disposition')) ?? nameFromUrl(res.url || url);
  if (type.startsWith('text/html')) {
    throw new LinkImportError('That link opens a web page, not an audio file. Use a link that downloads an MP3, M4A, WAV or video file directly.');
  }
  const blob = await res.blob();
  const looksLikeMedia = type.startsWith('audio/') || type.startsWith('video/') || MEDIA_EXTENSIONS.test(name) || type === 'application/octet-stream';
  if (!looksLikeMedia) throw new LinkImportError('That link doesn’t point to an audio or video file.');
  if (blob.size < 4096) throw new LinkImportError('The downloaded file is empty or too small to be a song.');
  const id = await importBlob(blob, MEDIA_EXTENSIONS.test(name) ? name : `${name}.mp3`);
  void maybeAskForNotifications();
  return id;
}

// ---------------------------------------------------------------------------
// Demo
// ---------------------------------------------------------------------------

export const DEMO_TITLE = 'Sunday Glow';

export function hasDemo(): boolean {
  return libraryStore.get().songs.some((s) => s.isDemo);
}

/** Import the bundled original demo piece and transcribe it with the real in-browser pipeline. */
export async function importDemoSong(): Promise<string> {
  const existing = libraryStore.get().songs.find((s) => s.isDemo);
  if (existing) return existing.id;
  warmUp(settingsStore.get().engine);
  const blob = await (await fetch('/demo/sunday-glow.wav')).blob();
  const id = newSongId();
  const fileName = await importAudio(id, blob, 'sunday-glow.wav');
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
