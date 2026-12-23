/// <reference lib="webworker" />
/**
 * Transcription worker: runs the same TensorFlow Lite networks as the mobile app (via LiteRT.js,
 * Google's WebAssembly runtime for .tflite), off the main thread so the UI stays smooth.
 *
 * In:  { type: 'run', id, engine, audio }  audio = mono Float32Array at the engine's sample rate
 *      { type: 'cancel', id }
 * Out: { type: 'progress', id, progress }  { type: 'done', id, posteriorgram }  { type: 'error', id, message }
 */
import { loadAndCompile, loadLiteRt, Tensor, type CompiledModel } from '@litertjs/core';

import {
  ANNOT_N_FRAMES,
  AUDIO_N_SAMPLES,
  fillWindow,
  N_PITCHES,
  unwrapWindows,
  windowCount,
  type Posteriorgram,
} from '@/lib/transcription/basic-pitch';
import { segmentLogMel } from '@/lib/transcription/piano-frontend';
import {
  pianoSegmentCount,
  pianoSegmentStart,
  placeSegment,
  SEGMENT_FRAMES,
  type PianoPosteriorgram,
} from '@/lib/transcription/piano-regress';

declare const self: DedicatedWorkerGlobalScope;

type Engine = 'piano' | 'basic';
type InMsg = { type: 'run'; id: string; engine: Engine; audio: Float32Array } | { type: 'cancel'; id: string } | { type: 'warmup'; engine: Engine };

const ENABLE_THREADS = false;
const cancelled = new Set<string>();
let runtime: Promise<{ threads: number }> | null = null;
const models = new Map<Engine, Promise<CompiledModel>>();

/** Load the WebAssembly runtime once: the multi-threaded build when the page is cross-origin isolated. */
function getRuntime() {
  if (!runtime) {
    runtime = (async () => {
      const cores = self.navigator.hardwareConcurrency || 2;
      // LiteRT.js's threaded build deadlocked on the first inference in testing (headless Chrome), so it is
      // opt-in only. The single-threaded build is reliable: ~5x real time for the piano model on a laptop.
      const threads = ENABLE_THREADS && self.crossOriginIsolated && cores >= 4 ? Math.min(4, cores - 1) : 1;
      // Emscripten looks for the .wasm next to the running script (this bundled worker), so point it
      // at /litert/ explicitly; threaded builds also re-load their loader script in each thread.
      const locate = (main: string) => {
        (self as unknown as { Module: object }).Module = {
          locateFile: (f: string) => new URL(`/litert/${f}`, self.location.origin).href,
          mainScriptUrlOrBlob: new URL(`/litert/${main}`, self.location.origin).href,
        };
      };
      if (threads > 1) {
        try {
          locate('litert_wasm_threaded_internal.js');
          await loadLiteRt('/litert/', { threads: true });
          return { threads };
        } catch {
          // No relaxed SIMD / threads here: fall back to the single-threaded build.
        }
      }
      locate('litert_wasm_internal.js');
      await loadLiteRt('/litert/');
      return { threads: 1 };
    })().catch((e) => {
      runtime = null;
      throw e;
    });
  }
  return runtime;
}

function getModel(engine: Engine): Promise<CompiledModel> {
  let p = models.get(engine);
  if (!p) {
    p = (async () => {
      const { threads } = await getRuntime();
      const url = engine === 'piano' ? '/models/piano.tflite' : '/models/basic-pitch-web.tflite';
      return loadAndCompile(url, { accelerator: 'wasm', cpuOptions: { numThreads: threads } });
    })().catch((e) => {
      models.delete(engine);
      throw e;
    });
    models.set(engine, p);
  }
  return p;
}

async function runOnce(model: CompiledModel, input: Float32Array, shape: number[]): Promise<Float32Array[]> {
  const t = new Tensor(input, shape);
  try {
    const outs = await model.run(t);
    const arrays: Float32Array[] = [];
    for (const o of outs) {
      const cpu = await o.moveTo('wasm');
      arrays.push(new Float32Array(cpu.toTypedArray() as Float32Array));
      cpu.delete();
      if (cpu !== o) o.delete();
    }
    return arrays;
  } finally {
    t.delete();
  }
}

async function runPiano(id: string, audio: Float32Array): Promise<PianoPosteriorgram> {
  const model = await getModel('piano');
  const n = pianoSegmentCount(audio.length);
  const nFrames = Math.ceil(audio.length / 160);
  const mats = [0, 1, 2, 3].map(() => new Float32Array(nFrames * N_PITCHES));
  const segSize = SEGMENT_FRAMES * N_PITCHES;
  const mel = new Float32Array(SEGMENT_FRAMES * 229);
  for (let i = 0; i < n; i++) {
    if (cancelled.has(id)) throw new Error('cancelled');
    segmentLogMel(audio, pianoSegmentStart(i), mel);
    const outputs = await runOnce(model, mel, [1, SEGMENT_FRAMES, 229]);
    // Output order: frame, onset (regression), offset (regression), velocity — each [1001 × 88].
    if (outputs.length < 4 || outputs.some((o) => o.length !== segSize)) throw new Error('Unexpected piano model output shape.');
    for (let k = 0; k < 4; k++) placeSegment(outputs[k], i, n, mats[k], nFrames);
    self.postMessage({ type: 'progress', id, progress: (i + 1) / n });
  }
  const [frames, onsets, offsets, velocities] = mats;
  return { engine: 'piano', nFrames, frames, onsets, offsets, velocities };
}

async function runBasic(id: string, audio: Float32Array): Promise<Posteriorgram> {
  const model = await getModel('basic');
  const n = windowCount(audio.length);
  const input = new Float32Array(AUDIO_N_SAMPLES);
  const onsetWindows: Float32Array[] = [];
  const noteWindows: Float32Array[] = [];
  const noteSize = ANNOT_N_FRAMES * N_PITCHES;
  for (let w = 0; w < n; w++) {
    if (cancelled.has(id)) throw new Error('cancelled');
    fillWindow(audio, w, input);
    const outputs = await runOnce(model, input, [1, AUDIO_N_SAMPLES, 1]);
    const small = outputs.filter((o) => o.length === noteSize);
    if (small.length < 2) throw new Error('Unexpected model output shape.');
    onsetWindows.push(small[0]);
    noteWindows.push(small[1]);
    if (w % 4 === 3 || w === n - 1) self.postMessage({ type: 'progress', id, progress: (w + 1) / n });
  }
  let onsets = unwrapWindows(onsetWindows, N_PITCHES, audio.length);
  let frames = unwrapWindows(noteWindows, N_PITCHES, audio.length);
  // Sustained note activations always outweigh sparse onsets; fix the order if the runtime swapped them.
  if (sum(onsets) > sum(frames) * 1.2) [onsets, frames] = [frames, onsets];
  return { nFrames: frames.length / N_PITCHES, frames, onsets };
}

function sum(a: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
}

function transferables(post: Posteriorgram | PianoPosteriorgram): ArrayBuffer[] {
  const mats = 'engine' in post ? [post.frames, post.onsets, post.offsets, post.velocities] : [post.frames, post.onsets];
  return mats.map((m) => m.buffer as ArrayBuffer);
}

self.onmessage = async (e: MessageEvent<InMsg>) => {
  const msg = e.data;
  if (msg.type === 'cancel') {
    cancelled.add(msg.id);
    return;
  }
  if (msg.type === 'warmup') {
    getModel(msg.engine).catch(() => undefined);
    return;
  }
  const { id, engine, audio } = msg;
  cancelled.delete(id);
  try {
    const started = performance.now();
    const posteriorgram = engine === 'piano' ? await runPiano(id, audio) : await runBasic(id, audio);
    const { threads } = await getRuntime();
    self.postMessage({ type: 'done', id, posteriorgram, ms: performance.now() - started, threads }, transferables(posteriorgram));
  } catch (err) {
    self.postMessage({ type: 'error', id, message: err instanceof Error ? err.message : String(err) });
  } finally {
    cancelled.delete(id);
  }
};
