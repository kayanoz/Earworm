import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cancelAnimation, Easing, useSharedValue, withTiming } from 'react-native-reanimated';

import type { Hand, NoteEvent } from '@/lib/music/types';
import { synth } from '@/services/synth';
import type { PlaybackSource } from '@/store/settings';

export interface LoopRange {
  start: number;
  end: number;
}

export type MuteHand = 'none' | Hand;

interface Options {
  notes: NoteEvent[];
  audioUri: string | null;
  duration: number;
  initialRate: number;
  initialSource: PlaybackSource;
  initialPosition?: number;
}

const LOOKAHEAD = 0.25; // seconds of song time scheduled ahead for the synth
const MAX_NOTE_LEN = 12;

function lowerBound(notes: NoteEvent[], t: number): number {
  let lo = 0;
  let hi = notes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (notes[mid].start < t) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

export function activeNotesAt(notes: NoteEvent[], t: number): Map<number, Hand> {
  const active = new Map<number, Hand>();
  const upper = lowerBound(notes, t + 1e-4);
  for (let i = upper - 1; i >= 0; i--) {
    const n = notes[i];
    if (n.start < t - MAX_NOTE_LEN) break;
    if (n.end > t && n.start <= t) active.set(n.pitch, n.hand);
  }
  return active;
}

export function usePlayback({ notes, audioUri, duration, initialRate, initialSource, initialPosition = 0 }: Options) {
  const sorted = useMemo(() => [...notes].sort((a, b) => a.start - b.start), [notes]);
  const audioPlayer = useAudioPlayer(audioUri ? { uri: audioUri } : null, { updateInterval: 250 });
  const status = useAudioPlayerStatus(audioPlayer);
  // The native player is an imperative object; keep it in a ref so callbacks can drive it.
  const playerRef = useRef(audioPlayer);
  useEffect(() => {
    playerRef.current = audioPlayer;
  }, [audioPlayer]);
  const hasAudio = !!audioUri;

  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRateState] = useState(initialRate);
  const [source, setSourceState] = useState<PlaybackSource>(hasAudio ? initialSource : 'piano');
  const [loop, setLoopState] = useState<LoopRange | null>(null);
  const [muteHand, setMuteHand] = useState<MuteHand>('none');
  const [currentTime, setCurrentTime] = useState(initialPosition);
  const [activeNotes, setActiveNotes] = useState<Map<number, Hand>>(() => new Map());

  /** UI-thread playhead (seconds), animated linearly while playing. */
  const time = useSharedValue(initialPosition);

  // Mutable engine state (avoids re-renders on every tick).
  const clock = useRef({ base: initialPosition, wall: 0, playing: false, rate: initialRate });
  const nextNote = useRef(0);
  const sources = useRef({ source: hasAudio ? initialSource : 'piano', muteHand: 'none' as MuteHand, loop: null as LoopRange | null });
  const lastActiveKey = useRef('');
  const lastTimeUpdate = useRef(0);

  const effectiveDuration = Math.max(duration, status.duration || 0, sorted.length ? sorted[sorted.length - 1].end : 0);
  const durationRef = useRef(effectiveDuration);
  useEffect(() => {
    durationRef.current = effectiveDuration;
  }, [effectiveDuration]);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false, interruptionMode: 'doNotMix' }).catch(() => undefined);
  }, []);

  const now = () => performance.now() / 1000;

  const getTime = useCallback(() => {
    const c = clock.current;
    if (!c.playing) return c.base;
    return Math.min(durationRef.current, c.base + (now() - c.wall) * c.rate);
  }, []);

  const animateFrom = useCallback(
    (t: number) => {
      cancelAnimation(time);
      time.set(t);
      const c = clock.current;
      if (c.playing) {
        const remaining = Math.max(0, durationRef.current - t);
        time.set(withTiming(durationRef.current, { duration: (remaining / c.rate) * 1000, easing: Easing.linear }));
      }
    },
    [time],
  );

  const rebase = useCallback(
    (t: number) => {
      clock.current.base = t;
      clock.current.wall = now();
      animateFrom(t);
    },
    [animateFrom],
  );

  const wantsOriginal = useCallback(() => hasAudio && sources.current.source !== 'piano', [hasAudio]);
  const wantsSynth = () => sources.current.source !== 'original';

  const resetSynthPointer = useCallback(
    (t: number) => {
      synth.stopAll();
      nextNote.current = lowerBound(sorted, t - 0.02);
    },
    [sorted],
  );

  const pause = useCallback(() => {
    const t = getTime();
    clock.current.playing = false;
    clock.current.base = t;
    setIsPlaying(false);
    cancelAnimation(time);
    time.set(t);
    synth.stopAll();
    if (hasAudio) playerRef.current.pause();
    setCurrentTime(t);
  }, [getTime, hasAudio, time]);

  const play = useCallback(async () => {
    let t = getTime();
    if (t >= durationRef.current - 0.05) t = sources.current.loop?.start ?? 0;
    if (sources.current.loop && (t < sources.current.loop.start || t >= sources.current.loop.end)) t = sources.current.loop.start;
    resetSynthPointer(t);
    if (wantsSynth()) await synth.resume();
    if (hasAudio) {
      const p = playerRef.current;
      p.setPlaybackRate(clock.current.rate, 'high');
      p.muted = !wantsOriginal();
      await p.seekTo(t);
      p.play();
    }
    clock.current.playing = true;
    setIsPlaying(true);
    rebase(t);
  }, [getTime, hasAudio, rebase, resetSynthPointer, wantsOriginal]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(durationRef.current, t));
      resetSynthPointer(clamped);
      if (hasAudio) void playerRef.current.seekTo(clamped);
      rebase(clamped);
      setCurrentTime(clamped);
      setActiveNotes(activeNotesAt(sorted, clamped));
    },
    [hasAudio, rebase, resetSynthPointer, sorted],
  );

  const toggle = useCallback(() => {
    if (clock.current.playing) pause();
    else void play();
  }, [pause, play]);

  const setRate = useCallback(
    (r: number) => {
      const t = getTime();
      clock.current.rate = r;
      setRateState(r);
      if (hasAudio) playerRef.current.setPlaybackRate(r, 'high');
      resetSynthPointer(t);
      rebase(t);
    },
    [getTime, hasAudio, rebase, resetSynthPointer],
  );

  const setSource = useCallback(
    (s: PlaybackSource) => {
      const next = hasAudio ? s : 'piano';
      sources.current.source = next;
      setSourceState(next);
      if (hasAudio) playerRef.current.muted = next === 'piano';
      synth.setVolume(next === 'mix' ? 0.55 : 0.95);
      if (next === 'original') synth.stopAll();
      else if (clock.current.playing) {
        void synth.resume();
        resetSynthPointer(getTime());
      }
    },
    [getTime, hasAudio, resetSynthPointer],
  );

  const setLoop = useCallback(
    (l: LoopRange | null) => {
      sources.current.loop = l;
      setLoopState(l);
      if (l) {
        const t = getTime();
        if (t < l.start || t >= l.end) seek(l.start);
      }
    },
    [getTime, seek],
  );

  const updateMuteHand = useCallback((h: MuteHand) => {
    sources.current.muteHand = h;
    setMuteHand(h);
  }, []);

  // Apply initial source volume.
  useEffect(() => {
    synth.setVolume(source === 'mix' ? 0.55 : 0.95);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seek the audio to the saved position once it loads.
  const didInitialSeek = useRef(false);
  useEffect(() => {
    if (hasAudio && status.isLoaded && !didInitialSeek.current) {
      didInitialSeek.current = true;
      if (initialPosition > 0) void playerRef.current.seekTo(initialPosition);
    }
  }, [hasAudio, status.isLoaded, initialPosition]);

  // Main engine loop: synth scheduling, loop/end handling, drift correction, UI state.
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    let lastDriftCheck = 0;
    const loopFn = () => {
      const c = clock.current;
      if (!c.playing) return;
      let t = getTime();
      const loopRange = sources.current.loop;
      if (loopRange && t >= loopRange.end) {
        seek(loopRange.start);
        t = loopRange.start;
      } else if (t >= durationRef.current - 0.01) {
        pause();
        seek(loopRange?.start ?? durationRef.current);
        return;
      }

      // Drift correction against the real audio clock.
      const wall = now();
      const p = playerRef.current;
      if (wantsOriginal() && p.playing && wall - lastDriftCheck > 0.4) {
        lastDriftCheck = wall;
        const actual = p.currentTime;
        if (Number.isFinite(actual) && Math.abs(actual - t) > 0.09) {
          rebase(actual);
          t = actual;
        }
      }

      // Synth scheduling.
      if (wantsSynth()) {
        const ctxNow = synth.currentTime;
        const horizon = t + LOOKAHEAD * c.rate;
        while (nextNote.current < sorted.length && sorted[nextNote.current].start < horizon) {
          const n = sorted[nextNote.current++];
          if (n.end < t || sources.current.muteHand === n.hand) continue;
          const startIn = Math.max(0, (n.start - t) / c.rate);
          const dur = (n.end - Math.max(n.start, t)) / c.rate;
          synth.play(n.pitch, ctxNow + startIn + 0.03, dur, n.velocity);
        }
      }

      // React state (throttled).
      const active = activeNotesAt(sorted, t);
      let key = '';
      active.forEach((h, p) => (key += `${p}${h}`));
      if (key !== lastActiveKey.current) {
        lastActiveKey.current = key;
        setActiveNotes(active);
      }
      if (wall - lastTimeUpdate.current > 0.1) {
        lastTimeUpdate.current = wall;
        setCurrentTime(t);
      }
      raf = requestAnimationFrame(loopFn);
    };
    raf = requestAnimationFrame(loopFn);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, sorted]);

  // Stop everything when leaving the screen.
  useEffect(
    () => () => {
      clock.current.playing = false;
      synth.stopAll();
    },
    [],
  );

  return {
    isPlaying,
    play,
    pause,
    toggle,
    seek,
    rate,
    setRate,
    source,
    setSource,
    loop,
    setLoop,
    muteHand,
    setMuteHand: updateMuteHand,
    time,
    getTime,
    currentTime,
    activeNotes,
    duration: effectiveDuration,
    hasAudio,
    audioLoaded: !hasAudio || status.isLoaded,
  };
}

export type Playback = ReturnType<typeof usePlayback>;
