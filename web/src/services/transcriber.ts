'use client';

import { SAMPLE_RATE, type Posteriorgram } from '@/lib/transcription/basic-pitch';
import { PIANO_SAMPLE_RATE, type PianoPosteriorgram } from '@/lib/transcription/piano-regress';

export type TranscriptionEngine = 'piano' | 'basic';
export type ModelStage = 'decoding' | 'listening';

export interface ModelProgress {
  stage: ModelStage;
  /** 0..1 within the stage. */
  progress: number;
}

export interface ModelResult {
  posteriorgram: Posteriorgram | PianoPosteriorgram;
  duration: number;
}

/**
 * Decode any audio (or video soundtrack) the browser understands to mono at `rate`.
 * Decoding into an OfflineAudioContext at the target rate makes the browser resample for us.
 */
export async function decodeMono(data: Blob | ArrayBuffer, rate: number): Promise<Float32Array> {
  const bytes = data instanceof Blob ? await data.arrayBuffer() : data;
  const Ctx = window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new Ctx(1, 1, rate);
  let buffer: AudioBuffer;
  try {
    buffer = await ctx.decodeAudioData(bytes);
  } catch {
    throw new Error('decode: this format could not be decoded');
  }
  const channels = buffer.numberOfChannels;
  const mono = new Float32Array(buffer.length);
  for (let c = 0; c < channels; c++) {
    const d = buffer.getChannelData(c);
    for (let i = 0; i < d.length; i++) mono[i] += d[i] / channels;
  }
  return buffer.sampleRate === rate ? mono : resample(mono, buffer.sampleRate, rate);
}

function resample(input: Float32Array, from: number, to: number): Float32Array {
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const x = i * ratio;
    const i0 = Math.floor(x);
    const f = x - i0;
    out[i] = input[i0] * (1 - f) + (input[i0 + 1] ?? input[i0]) * f;
  }
  return out;
}

let worker: Worker | null = null;
type Pending = {
  onProgress: (p: ModelProgress) => void;
  resolve: (r: Posteriorgram | PianoPosteriorgram) => void;
  reject: (e: Error) => void;
};
const pending = new Map<string, Pending>();

function getWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/transcribe.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (e: MessageEvent) => {
    const m = e.data as { type: string; id: string; progress?: number; posteriorgram?: Posteriorgram | PianoPosteriorgram; message?: string; ms?: number; threads?: number };
    const p = pending.get(m.id);
    if (!p) return;
    if (m.type === 'progress') p.onProgress({ stage: 'listening', progress: m.progress ?? 0 });
    else if (m.type === 'done') {
      pending.delete(m.id);
      if (m.ms) console.info(`[earworm] model ran in ${(m.ms / 1000).toFixed(1)} s on ${m.threads} thread(s)`);
      p.resolve(m.posteriorgram!);
    } else if (m.type === 'error') {
      pending.delete(m.id);
      p.reject(new Error(m.message));
    }
  };
  worker.onerror = (e) => {
    const err = new Error(e.message || 'The transcription worker crashed.');
    for (const p of pending.values()) p.reject(err);
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Start downloading and compiling a model in the background (e.g. while the user picks a file). */
export function warmUp(engine: TranscriptionEngine) {
  getWorker().postMessage({ type: 'warmup', engine });
}

export function cancelModel(id: string) {
  worker?.postMessage({ type: 'cancel', id });
}

/** Decode `audio` and run the chosen network over it in the worker. */
export async function runModel(
  id: string,
  engine: TranscriptionEngine,
  audio: Blob,
  onProgress: (p: ModelProgress) => void,
): Promise<ModelResult> {
  onProgress({ stage: 'decoding', progress: 0 });
  const w = getWorker();
  w.postMessage({ type: 'warmup', engine });
  const rate = engine === 'piano' ? PIANO_SAMPLE_RATE : SAMPLE_RATE;
  const samples = await decodeMono(audio, rate);
  const duration = samples.length / rate;
  if (duration < 1) throw new Error('This file is too short to transcribe.');
  onProgress({ stage: 'decoding', progress: 1 });
  const posteriorgram = await new Promise<Posteriorgram | PianoPosteriorgram>((resolve, reject) => {
    pending.set(id, { onProgress, resolve, reject });
    w.postMessage({ type: 'run', id, engine, audio: samples }, [samples.buffer]);
  });
  return { posteriorgram, duration };
}
