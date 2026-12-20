import { Asset } from 'expo-asset';
import { decodeAudioData } from 'react-native-audio-api';
import { loadTensorflowModel, type TfliteModel } from 'react-native-fast-tflite';

import {
  ANNOT_N_FRAMES,
  AUDIO_N_SAMPLES,
  fillWindow,
  N_PITCHES,
  SAMPLE_RATE,
  unwrapWindows,
  windowCount,
  type Posteriorgram,
} from '@/lib/transcription/basic-pitch';
import { segmentLogMel } from '@/lib/transcription/piano-frontend';
import {
  PIANO_SAMPLE_RATE,
  pianoSegmentCount,
  pianoSegmentStart,
  placeSegment,
  SEGMENT_FRAMES,
  type PianoPosteriorgram,
} from '@/lib/transcription/piano-regress';
import { yieldToUI } from '@/services/yield-to-ui';

let modelPromise: Promise<TfliteModel> | null = null;

/**
 * Load (once) the Basic Pitch network bundled with the app.
 *
 * fast-tflite's Android loader reads the model with `URL(path).readBytes()`, which only
 * understands real URLs. In release builds a bundled asset resolves to a bare resource
 * name, so we let expo-asset materialise it as a `file://` copy first.
 */
export function getModel(): Promise<TfliteModel> {
  if (!modelPromise) {
    modelPromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset reference
      const asset = await Asset.fromModule(require('../../assets/models/basic-pitch.tflite')).downloadAsync();
      const url = asset.localUri ?? asset.uri;
      return loadTensorflowModel({ url }, []);
    })().catch((e) => {
      modelPromise = null;
      throw e;
    });
  }
  return modelPromise;
}

let pianoPromise: Promise<TfliteModel[]> | null = null;

/**
 * Number of piano-network instances run side by side. Measured on a Galaxy A17 (8 cores):
 * two instances were no faster than one (memory bandwidth, not cores, is the limit) and used
 * ~300 MB more RAM, so one it is. The worker structure stays for phones where that differs.
 */
const PIANO_WORKERS = 1;

/** Load (once) the piano transcription network (ByteDance, Kong et al. 2020; weights CC-BY-4.0). */
function getPianoModels(): Promise<TfliteModel[]> {
  if (!pianoPromise) {
    pianoPromise = (async () => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset reference
      const asset = await Asset.fromModule(require('../../assets/models/piano.tflite')).downloadAsync();
      const url = asset.localUri ?? asset.uri;
      const models: TfliteModel[] = [];
      for (let i = 0; i < PIANO_WORKERS; i++) models.push(await loadTensorflowModel({ url }, []));
      return models;
    })().catch((e) => {
      pianoPromise = null;
      throw e;
    });
  }
  return pianoPromise;
}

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


/** Decode a file to mono at `rate`. */
async function decodeMono(fileUri: string, rate: number): Promise<Float32Array> {
  const buffer = await decodeAudioData(fileUri, rate);
  const channels = buffer.numberOfChannels;
  const length = buffer.length;
  const mono = new Float32Array(length);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
  }
  // If the decoder could not honour the requested rate, resample linearly.
  return buffer.sampleRate === rate ? mono : resample(mono, buffer.sampleRate, rate);
}

/**
 * Run the piano network over a file in overlapping 10 s segments. Slower than Basic Pitch but
 * far more precise on piano: ~1 ms onset timing, offsets and velocities, and few ghost notes.
 */
export async function runPianoModel(
  fileUri: string,
  onProgress: (p: ModelProgress) => void,
  isCancelled: () => boolean = () => false,
): Promise<ModelResult> {
  onProgress({ stage: 'decoding', progress: 0 });
  const [audio, models] = await Promise.all([decodeMono(fileUri, PIANO_SAMPLE_RATE), getPianoModels()]);
  const duration = audio.length / PIANO_SAMPLE_RATE;
  if (duration < 1) throw new Error('This file is too short to transcribe.');
  onProgress({ stage: 'decoding', progress: 1 });
  await yieldToUI();

  const n = pianoSegmentCount(audio.length);
  const nFrames = Math.ceil(audio.length / 160);
  const mats = [0, 1, 2, 3].map(() => new Float32Array(nFrames * N_PITCHES));
  const segSize = SEGMENT_FRAMES * N_PITCHES;
  let next = 0;
  let done = 0;
  // Each worker takes the next segment, computes its features on the JS thread (in slices, so the
  // UI stays responsive) and runs it through its own network instance on a native thread.
  const worker = async (model: TfliteModel) => {
    const mel = new Float32Array(SEGMENT_FRAMES * 229);
    for (;;) {
      const i = next++;
      if (i >= n) return;
      if (isCancelled()) throw new Error('cancelled');
      for (let f = 0; f < SEGMENT_FRAMES; f += 250) {
        segmentLogMel(audio, pianoSegmentStart(i), mel, f, f + 250);
        await yieldToUI();
      }
      const outputs = await model.run([mel.buffer as ArrayBuffer]);
      // Output order: frame, onset (regression), offset (regression), velocity — each [1001 × 88].
      if (outputs.length < 4 || outputs.some((o) => o.byteLength !== segSize * 4)) throw new Error('Unexpected piano model output shape.');
      for (let k = 0; k < 4; k++) placeSegment(new Float32Array(outputs[k]), i, n, mats[k], nFrames);
      done++;
      onProgress({ stage: 'listening', progress: done / n });
    }
  };
  await Promise.all(models.map(worker));
  const [frames, onsets, offsets, velocities] = mats;
  return { posteriorgram: { engine: 'piano', nFrames, frames, onsets, offsets, velocities }, duration };
}

/**
 * Decode an audio file and run the Basic Pitch network over it in 2-second
 * windows. Runs entirely on-device; nothing is uploaded.
 */
export async function runTranscriptionModel(
  fileUri: string,
  onProgress: (p: ModelProgress) => void,
  isCancelled: () => boolean = () => false,
): Promise<ModelResult> {
  onProgress({ stage: 'decoding', progress: 0 });
  const [audio, model] = await Promise.all([decodeMono(fileUri, SAMPLE_RATE), getModel()]);
  const duration = audio.length / SAMPLE_RATE;
  if (duration < 1) throw new Error('This file is too short to transcribe.');
  onProgress({ stage: 'decoding', progress: 1 });

  const n = windowCount(audio.length);
  const input = new Float32Array(AUDIO_N_SAMPLES);
  const onsetWindows: Float32Array[] = [];
  const noteWindows: Float32Array[] = [];
  const noteSize = ANNOT_N_FRAMES * N_PITCHES;

  for (let w = 0; w < n; w++) {
    if (isCancelled()) throw new Error('cancelled');
    fillWindow(audio, w, input);
    const outputs = await model.run([input.buffer as ArrayBuffer]);
    // Output order for nmp.tflite: [onset (172×88), note (172×88), contour (172×264)].
    const small = outputs.filter((o) => o.byteLength === noteSize * 4);
    if (small.length < 2) throw new Error('Unexpected model output shape.');
    onsetWindows.push(new Float32Array(small[0].slice(0)));
    noteWindows.push(new Float32Array(small[1].slice(0)));
    onProgress({ stage: 'listening', progress: (w + 1) / n });
    if (w % 3 === 2) await yieldToUI();
  }

  let onsets = unwrapWindows(onsetWindows, N_PITCHES, audio.length);
  let frames = unwrapWindows(noteWindows, N_PITCHES, audio.length);
  // Safety net: sustained note activations always outweigh sparse onsets.
  if (sum(onsets) > sum(frames) * 1.2) [onsets, frames] = [frames, onsets];
  return { posteriorgram: { nFrames: frames.length / N_PITCHES, frames, onsets }, duration };
}

function sum(a: Float32Array): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i];
  return s;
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
