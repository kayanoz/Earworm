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

export type ModelStage = 'decoding' | 'listening';

export interface ModelProgress {
  stage: ModelStage;
  /** 0..1 within the stage. */
  progress: number;
}

export interface ModelResult {
  posteriorgram: Posteriorgram;
  duration: number;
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
  const [buffer, model] = await Promise.all([decodeAudioData(fileUri, SAMPLE_RATE), getModel()]);
  const channels = buffer.numberOfChannels;
  const length = buffer.length;
  const mono = new Float32Array(length);
  for (let c = 0; c < channels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) mono[i] += data[i] / channels;
  }
  // If the decoder could not honour the requested rate, resample linearly.
  const audio = buffer.sampleRate === SAMPLE_RATE ? mono : resample(mono, buffer.sampleRate, SAMPLE_RATE);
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
