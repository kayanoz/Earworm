import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';

import { analyzeSong } from '@/lib/music/analysis';
import { keyName } from '@/lib/music/key';
import { notesFromPosteriorgram } from '@/lib/transcription/pipeline';
import { notifyTranscriptionFailed, notifyTranscriptionReady } from '@/services/notifications';
import { audioFileFor, readPosteriorgram, writeNotes, writePosteriorgram } from '@/services/song-files';
import { runPianoModel, runTranscriptionModel } from '@/services/transcriber';
import { getSong, updateSong } from '@/store/library';
import { settingsStore, type EngineChoice } from '@/store/settings';
import { yieldToUI } from '@/services/yield-to-ui';
import { backgroundWork } from '../../modules/earworm-work';

export type JobStage = 'queued' | 'decoding' | 'listening' | 'notes' | 'theory' | 'done' | 'error';

export interface Job {
  songId: string;
  stage: JobStage;
  /** Overall progress 0..1. */
  progress: number;
  startedAt: number;
  error?: string;
}

type Listener = () => void;
let jobs: Record<string, Job> = {};
const listeners = new Set<Listener>();
const queue: string[] = [];
let running = false;
const cancelled = new Set<string>();
const completionListeners = new Set<(songId: string, ok: boolean) => void>();

function emit() {
  listeners.forEach((l) => l());
}

function setJob(songId: string, patch: Partial<Job>) {
  const prev = jobs[songId];
  const next = { ...(prev ?? { songId, stage: 'queued' as JobStage, progress: 0, startedAt: Date.now() }), ...patch };
  jobs = { ...jobs, [songId]: next };
  emit();
  reportProgress(next);
}

const STAGE_TEXT: Partial<Record<JobStage, string>> = {
  decoding: 'Reading the audio…',
  listening: 'Listening for every note…',
  notes: 'Writing out the notes…',
  theory: 'Working out the theory…',
};
let lastReported = { songId: '', percent: -1, at: 0 };

/** Mirror progress into the foreground-service notification (throttled – it's a system call). */
function reportProgress(job: Job) {
  const text = STAGE_TEXT[job.stage];
  if (!text || !running) return;
  const percent = Math.floor(job.progress * 100);
  const now = Date.now();
  if (job.songId === lastReported.songId && percent === lastReported.percent) return;
  if (job.songId === lastReported.songId && now - lastReported.at < 1000 && percent - lastReported.percent < 5) return;
  lastReported = { songId: job.songId, percent, at: now };
  const title = getSong(job.songId)?.title ?? 'your song';
  const waiting = queue.length ? ` · ${queue.length} more queued` : '';
  backgroundWork.update(`Transcribing “${title}”`, `${text} ${percent}%${waiting}`, percent);
}

export function useJob(songId: string | undefined): Job | undefined {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => (songId ? jobs[songId] : undefined),
  );
}

export function useActiveJobs(): Job[] {
  const snapshot = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => jobs,
  );
  return Object.values(snapshot).filter((j) => j.stage !== 'done' && j.stage !== 'error');
}

export function onJobComplete(listener: (songId: string, ok: boolean) => void) {
  completionListeners.add(listener);
  return () => completionListeners.delete(listener);
}

/** Stage weights for an honest overall progress bar. */
const STAGE_SPAN: Record<JobStage, [number, number]> = {
  queued: [0, 0],
  decoding: [0, 0.08],
  listening: [0.08, 0.9],
  notes: [0.9, 0.96],
  theory: [0.96, 1],
  done: [1, 1],
  error: [0, 0],
};

function stageProgress(stage: JobStage, p: number) {
  const [a, b] = STAGE_SPAN[stage];
  return a + (b - a) * p;
}

const engineFor = new Map<string, EngineChoice>();

/** Queue a song. `engine` overrides the default engine from Settings for this run. */
export function enqueueTranscription(songId: string, engine?: EngineChoice) {
  cancelled.delete(songId);
  if (engine) engineFor.set(songId, engine);
  else engineFor.delete(songId);
  if (!queue.includes(songId)) queue.push(songId);
  updateSong(songId, { status: 'queued', error: undefined });
  setJob(songId, { stage: 'queued', progress: 0, startedAt: Date.now(), error: undefined });
  void pump();
}

export function cancelTranscription(songId: string) {
  cancelled.add(songId);
  const i = queue.indexOf(songId);
  if (i >= 0) queue.splice(i, 1);
}

async function pump() {
  if (running) return;
  running = true;
  try {
    await activateKeepAwakeAsync('transcription').catch(() => undefined);
    while (queue.length) {
      const id = queue.shift()!;
      await runJob(id);
    }
  } finally {
    deactivateKeepAwake('transcription');
    running = false;
    lastReported = { songId: '', percent: -1, at: 0 };
    if (holds === 0) backgroundWork.stop();
  }
}

const tick = () => yieldToUI(16);

let holds = 0;

/**
 * Run user-started prep work (e.g. downloading a link) inside the foreground service.
 * Android only lets an app start a foreground service while it's visible, so the service
 * must start when the user taps Import – not later, when the download finishes and the
 * user may already have switched apps. The transcription queue then takes it over.
 */
export async function withForegroundWork<T>(title: string, text: string, fn: () => Promise<T>): Promise<T> {
  holds++;
  if (!running) backgroundWork.update(title, text, null);
  try {
    return await fn();
  } finally {
    holds--;
    if (!running && holds === 0) backgroundWork.stop();
  }
}

async function runJob(songId: string) {
  const song = getSong(songId);
  if (!song || !song.audioFile) return;
  updateSong(songId, { status: 'processing' });
  setJob(songId, { stage: 'decoding', progress: 0, startedAt: Date.now() });
  try {
    const file = audioFileFor(songId, song.audioFile);
    const engine = engineFor.get(songId) ?? settingsStore.get().engine;
    engineFor.delete(songId);
    const run = engine === 'piano' ? runPianoModel : runTranscriptionModel;
    const { posteriorgram, duration } = await run(
      file.uri,
      ({ stage, progress }) => setJob(songId, { stage, progress: stageProgress(stage, progress) }),
      () => cancelled.has(songId),
    );
    setJob(songId, { stage: 'notes', progress: stageProgress('notes', 0) });
    await tick();
    await writePosteriorgram(songId, posteriorgram);
    const notes = notesFromPosteriorgram(posteriorgram, song.sensitivity);
    await writeNotes(songId, notes);
    setJob(songId, { stage: 'theory', progress: stageProgress('theory', 0) });
    await tick();
    const analysis = analyzeSong(notes);
    const k = keyName(analysis.key);
    updateSong(songId, {
      status: 'ready',
      engine,
      duration,
      noteCount: notes.length,
      keyName: k,
      bpm: Math.round(analysis.tempo.bpm),
      difficulty: analysis.stats.difficulty,
      concepts: conceptsOf(analysis),
      error: undefined,
      errorDetail: undefined,
    });
    settingsStore.set((s) => ({ ...s, transcriptions: s.transcriptions + 1 }));
    setJob(songId, { stage: 'done', progress: 1 });
    completionListeners.forEach((l) => l(songId, true));
    if (AppState.currentState !== 'active') await notifyTranscriptionReady(songId, song.title, k);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    const wasCancelled = message === 'cancelled';
    if (!wasCancelled) console.error('[earworm] transcription failed:', message, e instanceof Error ? e.stack : '');
    updateSong(songId, {
      status: 'failed',
      error: wasCancelled ? 'Cancelled.' : friendlyError(message),
      errorDetail: wasCancelled ? undefined : message.slice(0, 500),
    });
    setJob(songId, { stage: 'error', progress: 0, error: message });
    completionListeners.forEach((l) => l(songId, false));
    if (!wasCancelled && AppState.currentState !== 'active') await notifyTranscriptionFailed(song.title);
  }
}

function conceptsOf(analysis: ReturnType<typeof analyzeSong>): string[] {
  const best = new Map<string, number>();
  for (const m of analysis.moments) best.set(m.conceptId, Math.max(best.get(m.conceptId) ?? 0, m.importance));
  return [...best.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

function friendlyError(message: string): string {
  if (/decode|format|unsupported/i.test(message)) return 'This audio format couldn’t be decoded. Try an MP3, M4A, WAV or MP4 file.';
  if (/short/i.test(message)) return message;
  return 'Something went wrong while transcribing. Tap to retry.';
}

/** Re-create notes from the stored model output with a new sensitivity (no re-listening needed). */
export async function retuneTranscription(songId: string, sensitivity: number): Promise<boolean> {
  const post = await readPosteriorgram(songId);
  if (!post) return false;
  const notes = notesFromPosteriorgram(post, sensitivity);
  await writeNotes(songId, notes);
  const analysis = analyzeSong(notes);
  updateSong(songId, {
    sensitivity,
    noteCount: notes.length,
    keyName: keyName(analysis.key),
    bpm: Math.round(analysis.tempo.bpm),
    difficulty: analysis.stats.difficulty,
    concepts: conceptsOf(analysis),
  });
  return true;
}
