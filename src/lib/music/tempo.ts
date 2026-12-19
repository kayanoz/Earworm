import type { NoteEvent } from './types';

export interface TempoResult {
  bpm: number;
  /** Seconds per beat. */
  beat: number;
  /** Time of the first downbeat (may be ≤ 0). */
  offset: number;
  beatsPerBar: number;
  /** Confidence 0..1 of the periodicity. */
  confidence: number;
}

const RES = 0.01; // 10 ms bins

/**
 * Estimate tempo and beat phase from note onsets using an onset-strength
 * autocorrelation, biased toward common tempi (≈ 70–140 BPM).
 */
export function estimateTempo(notes: NoteEvent[]): TempoResult {
  const fallback: TempoResult = { bpm: 90, beat: 60 / 90, offset: 0, beatsPerBar: 4, confidence: 0 };
  if (notes.length < 8) return fallback;
  const duration = notes.reduce((m, n) => Math.max(m, n.end), 0);
  const nBins = Math.ceil(duration / RES) + 1;
  const env = new Float32Array(nBins);
  for (const n of notes) {
    const b = Math.round(n.start / RES);
    const w = 0.4 + n.velocity;
    env[b] += w;
    if (b + 1 < nBins) env[b + 1] += w * 0.5;
    if (b > 0) env[b - 1] += w * 0.5;
  }

  const minLag = Math.round(60 / 200 / RES);
  const maxLag = Math.round(60 / 50 / RES);
  let bestLag = 0;
  let bestScore = -Infinity;
  let zeroLag = 0;
  for (let i = 0; i < nBins; i++) zeroLag += env[i] * env[i];
  const scores: number[] = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < nBins; i++) s += env[i] * env[i + lag];
    // Include the double lag to reward consistent pulse trains.
    for (let i = 0; i + 2 * lag < nBins; i++) s += 0.5 * env[i] * env[i + 2 * lag];
    s /= nBins - lag;
    const bpm = 60 / (lag * RES);
    const prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 100) / 0.6, 2));
    const score = s * prior;
    scores[lag] = score;
    if (score > bestScore) {
      bestScore = score;
      bestLag = lag;
    }
  }
  if (bestLag === 0) return fallback;

  // Joint fine search of period and phase: score how well onset clusters sit
  // on the grid. A coarse 10 ms lag drifts by a beat over a whole song, so the
  // period is refined to 0.5 ms.
  // Cap the work for very dense recordings: the strongest events define the grid.
  const allClusters = onsetClusters(notes);
  const clusters = allClusters.length > 700 ? [...allClusters].sort((a, b) => b.w - a.w).slice(0, 700) : allClusters;
  const coarse = bestLag * RES;
  let beat = coarse;
  let phase = 0;
  let bestFit = -Infinity;
  const width = 0.06; // seconds; Epanechnikov kernel (cheap on mobile CPUs)
  for (let p = coarse * 0.97; p <= coarse * 1.03; p += 0.0005) {
    for (let ph = 0; ph < p; ph += 0.006) {
      let s = 0;
      for (const c of clusters) {
        const x = (c.t - ph) / p;
        const d = (x - Math.round(x)) * p;
        const u = d / width;
        if (u > -1 && u < 1) s += c.w * (1 - u * u);
      }
      if (s > bestFit) {
        bestFit = s;
        beat = p;
        phase = ph;
      }
    }
  }

  // Downbeat: of the 4 beat positions, choose the one with most bass onsets.
  let bestDown = 0;
  let bestDownScore = -Infinity;
  for (let d = 0; d < 4; d++) {
    let s = 0;
    for (const c of clusters) {
      const x = (c.t - phase) / beat;
      const nearest = Math.round(x);
      if (Math.abs(x - nearest) * beat > 0.06) continue;
      if ((((nearest - d) % 4) + 4) % 4 === 0) s += c.bass + c.w * 0.2;
    }
    if (s > bestDownScore) {
      bestDownScore = s;
      bestDown = d;
    }
  }
  const offset = phase + bestDown * beat;
  const norm = zeroLag / nBins;
  const confidence = Math.max(0, Math.min(1, norm > 0 ? (bestScore / norm) * 1.5 : 0));
  return {
    bpm: Math.round(600 / beat) / 10,
    beat,
    offset: offset - Math.ceil(offset / (beat * 4)) * beat * 4,
    beatsPerBar: 4,
    confidence,
  };
}

interface OnsetCluster {
  t: number;
  w: number;
  bass: number;
}

/** Group near-simultaneous onsets (rolled chords) into weighted events. */
function onsetClusters(notes: NoteEvent[]): OnsetCluster[] {
  const sorted = [...notes].sort((a, b) => a.start - b.start);
  const out: OnsetCluster[] = [];
  for (const n of sorted) {
    const last = out[out.length - 1];
    const w = 0.4 + n.velocity;
    const bass = n.hand === 'L' ? w * (n.pitch < 52 ? 1.5 : 1) : 0;
    if (last && n.start - last.t < 0.05) {
      last.w += w;
      last.bass += bass;
    } else out.push({ t: n.start, w, bass });
  }
  // Compress so dense chords don't completely drown out single notes.
  for (const c of out) c.w = Math.sqrt(c.w);
  return out;
}

/** Beat times covering [0, duration]. */
export function beatGrid(tempo: TempoResult, duration: number): number[] {
  const out: number[] = [];
  for (let t = tempo.offset; t <= duration + tempo.beat; t += tempo.beat) if (t >= -1e-6) out.push(t);
  if (out.length === 0 || out[0] > 0.001) out.unshift(0);
  return out;
}

/** Bar number (1-based) and beat within bar (1-based) for a time. */
export function barBeatAt(tempo: TempoResult, time: number): { bar: number; beat: number } {
  const beats = Math.floor((time - tempo.offset) / tempo.beat + 1e-6);
  const bar = Math.floor(beats / tempo.beatsPerBar) + 1;
  const beat = (((beats % tempo.beatsPerBar) + tempo.beatsPerBar) % tempo.beatsPerBar) + 1;
  return { bar: Math.max(1, bar), beat };
}
