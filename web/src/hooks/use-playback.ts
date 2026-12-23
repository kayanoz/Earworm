'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { Hand, NoteEvent } from '@/lib/music/types';
import { getAudioBlob } from '@/services/song-files';
import { synth } from '@/services/synth';
import type { PlaybackSource } from '@/store/settings';

export interface LoopRange {
  start: number;
  end: number;
}

export type MuteHand = 'none' | Hand;

interface Options {
  notes: NoteEvent[];
  /** Song id whose original audio should be loaded from IndexedDB, or null when the song has no audio. */
  audioSongId: string | null;
  duration: number;
  initialRate: number;
  initialSource: PlaybackSource;
  initialPosition?: number;
}

const LOOKAHEAD = 0.25; // seconds of song time scheduled ahead for the synth
const MAX_NOTE_LEN = 12;
/** Re-sync the clock to the audio element when they disagree by more than this (s). */
const DRIFT = 0.06;

export function lowerBound(notes: NoteEvent[], t: number): number {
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

type AudioState = 'loading' | 'ready' | 'none';
type FrameListener = (t: number) => void;

const now = () => performance.now() / 1000;

/**
 * The player engine. The original recording plays through an <audio> element (pitch preserved
 * at every speed); the transcription plays through the sampled piano, scheduled ahead on the
 * AudioContext clock. The song clock follows the audio element while the recording is audible,
 * otherwise performance.now() × speed.
 *
 * Instead of a Reanimated shared value, per-frame consumers (falling notes, timeline playhead)
 * `subscribe` to frame ticks and read `getTime()`, so React never re-renders at 60 fps.
 */
export function usePlayback({ notes, audioSongId, duration, initialRate, initialSource, initialPosition = 0 }: Options) {
  const sorted = useMemo(() => [...notes].sort((a, b) => a.start - b.start), [notes]);

  const [audioState, setAudioState] = useState<AudioState>(audioSongId ? 'loading' : 'none');
  const [audioDuration, setAudioDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasAudio = audioState === 'ready';
  const hasAudioRef = useRef(false);
  useEffect(() => {
    hasAudioRef.current = hasAudio;
  }, [hasAudio]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [rate, setRateState] = useState(initialRate);
  const [source, setSourceState] = useState<PlaybackSource>(audioSongId ? initialSource : 'piano');
  const [loop, setLoopState] = useState<LoopRange | null>(null);
  const [muteHand, setMuteHand] = useState<MuteHand>('none');
  const [currentTime, setCurrentTime] = useState(initialPosition);
  const [activeNotes, setActiveNotes] = useState<Map<number, Hand>>(() => new Map());

  // Mutable engine state (avoids re-renders on every tick).
  /** `hold`: playing, but waiting for the audio element to actually start – the clock stays at `base`. */
  const clock = useRef({ base: initialPosition, wall: 0, playing: false, hold: false, rate: initialRate });
  const nextNote = useRef(0);
  const sources = useRef({ source: (audioSongId ? initialSource : 'piano') as PlaybackSource, muteHand: 'none' as MuteHand, loop: null as LoopRange | null });
  const lastActiveKey = useRef('');
  const lastTimeUpdate = useRef(0);
  const lastAudioReading = useRef(-1);
  /** Set while we pause the element ourselves, so its 'pause' event isn't treated as an outside interruption. */
  const selfPause = useRef(false);
  const frameListeners = useRef(new Set<FrameListener>());

  const effectiveDuration = Math.max(duration, audioDuration || 0, sorted.length ? sorted[sorted.length - 1].end : 0);
  const durationRef = useRef(effectiveDuration);
  useEffect(() => {
    durationRef.current = effectiveDuration;
  }, [effectiveDuration]);

  const getTime = useCallback(() => {
    const c = clock.current;
    if (!c.playing || c.hold) return c.base;
    return Math.min(durationRef.current, c.base + (now() - c.wall) * c.rate);
  }, []);

  const emitFrame = useCallback((t: number) => {
    frameListeners.current.forEach((l) => l(t));
  }, []);

  /** Per-frame consumers: called every animation frame while playing, and on every seek. */
  const subscribe = useCallback((l: FrameListener) => {
    frameListeners.current.add(l);
    return () => {
      frameListeners.current.delete(l);
    };
  }, []);

  const rebase = useCallback(
    (t: number) => {
      clock.current.base = t;
      clock.current.wall = now();
      emitFrame(t);
    },
    [emitFrame],
  );

  const wantsOriginal = () => hasAudioRef.current && sources.current.source !== 'piano';
  const wantsSynth = () => sources.current.source !== 'original';

  const resetSynthPointer = useCallback(
    (t: number) => {
      synth.stopAll();
      nextNote.current = lowerBound(sorted, t - 0.02);
    },
    [sorted],
  );

  // ── Original audio: Blob from IndexedDB → object URL → <audio>. ──
  useEffect(() => {
    if (!audioSongId) {
      setAudioState('none');
      return;
    }
    let alive = true;
    let url: string | null = null;
    let el: HTMLAudioElement | null = null;
    setAudioState('loading');
    getAudioBlob(audioSongId)
      .then((blob) => {
        if (!alive) return;
        if (!blob) {
          setAudioState('none');
          sources.current.source = 'piano';
          setSourceState('piano');
          return;
        }
        url = URL.createObjectURL(blob);
        el = new Audio();
        el.preload = 'auto';
        el.setAttribute('playsinline', '');
        const pitched = el as HTMLAudioElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
        pitched.preservesPitch = true;
        pitched.webkitPreservesPitch = true;
        pitched.mozPreservesPitch = true;
        el.src = url;
        el.playbackRate = clock.current.rate;
        el.defaultPlaybackRate = clock.current.rate;
        el.muted = sources.current.source === 'piano';
        const onMeta = () => {
          if (el && Number.isFinite(el.duration)) setAudioDuration(el.duration);
          // Seek the audio to the saved position once it loads.
          if (el && !clock.current.playing && clock.current.base > 0) el.currentTime = clock.current.base;
        };
        el.addEventListener('loadedmetadata', onMeta);
        audioRef.current = el;
        hasAudioRef.current = true;
        el.load();
        setAudioState('ready');
      })
      .catch(() => {
        if (!alive) return;
        setAudioState('none');
        sources.current.source = 'piano';
        setSourceState('piano');
      });
    return () => {
      alive = false;
      if (el) {
        el.pause();
        el.removeAttribute('src');
        el.load();
      }
      if (audioRef.current === el) audioRef.current = null;
      if (url) URL.revokeObjectURL(url);
    };
  }, [audioSongId]);

  const pauseElement = () => {
    const el = audioRef.current;
    if (el && !el.paused) {
      selfPause.current = true;
      el.pause();
    }
  };

  const pause = useCallback(() => {
    const t = getTime();
    clock.current.playing = false;
    clock.current.hold = false;
    clock.current.base = t;
    setIsPlaying(false);
    synth.stopAll();
    pauseElement();
    setCurrentTime(t);
    emitFrame(t);
  }, [getTime, emitFrame]);

  /** Must be called from a user gesture (tap / key press): starts audio output synchronously. */
  const play = useCallback(() => {
    let t = getTime();
    if (t >= durationRef.current - 0.05) t = sources.current.loop?.start ?? 0;
    if (sources.current.loop && (t < sources.current.loop.start || t >= sources.current.loop.end)) t = sources.current.loop.start;
    resetSynthPointer(t);
    // iOS: the AudioContext may only be resumed inside the gesture.
    void synth.resume();
    const c = clock.current;
    c.playing = true;
    c.base = t;
    c.wall = now();
    lastAudioReading.current = -1;
    setIsPlaying(true);

    const el = audioRef.current;
    if (el && hasAudioRef.current) {
      el.playbackRate = c.rate;
      el.muted = !wantsOriginal();
      if (Math.abs(el.currentTime - t) > 0.02) el.currentTime = t;
      // While the recording is audible, hold the clock until the element really starts, so the
      // falling notes and the piano don't run ahead of the sound.
      c.hold = wantsOriginal();
      const started = el.play();
      const release = () => {
        if (!c.playing || !c.hold) return;
        c.hold = false;
        rebase(el.currentTime || t);
        resetSynthPointer(el.currentTime || t);
      };
      if (started && typeof started.then === 'function') {
        started.then(release, () => {
          // Autoplay refused or decode error: carry on with the piano alone.
          c.hold = false;
          rebase(t);
        });
      } else release();
      // Never hold for long (e.g. a stalled element).
      setTimeout(release, 600);
    } else {
      c.hold = false;
    }
    emitFrame(t);
  }, [getTime, rebase, resetSynthPointer, emitFrame]);

  const seek = useCallback(
    (t: number) => {
      const clamped = Math.max(0, Math.min(durationRef.current, t));
      resetSynthPointer(clamped);
      const el = audioRef.current;
      if (el && hasAudioRef.current) {
        try {
          el.currentTime = clamped;
        } catch {
          // Not seekable yet – applied once metadata loads.
        }
      }
      lastAudioReading.current = -1;
      rebase(clamped);
      setCurrentTime(clamped);
      const active = activeNotesAt(sorted, clamped);
      let key = '';
      active.forEach((h, p) => (key += `${p}${h}`));
      lastActiveKey.current = key;
      setActiveNotes(active);
    },
    [rebase, resetSynthPointer, sorted],
  );

  const toggle = useCallback(() => {
    if (clock.current.playing) pause();
    else play();
  }, [pause, play]);

  const setRate = useCallback(
    (r: number) => {
      const t = getTime();
      clock.current.rate = r;
      setRateState(r);
      const el = audioRef.current;
      if (el) {
        el.playbackRate = r;
        el.defaultPlaybackRate = r;
      }
      resetSynthPointer(t);
      lastAudioReading.current = -1;
      rebase(t);
    },
    [getTime, rebase, resetSynthPointer],
  );

  const setSource = useCallback(
    (s: PlaybackSource) => {
      const next = hasAudioRef.current ? s : 'piano';
      sources.current.source = next;
      setSourceState(next);
      const el = audioRef.current;
      if (el) {
        // Bring the recording back in exactly where the song is.
        if (next !== 'piano' && el.muted && clock.current.playing) el.currentTime = getTime();
        el.muted = next === 'piano';
      }
      synth.setVolume(next === 'mix' ? 0.55 : 0.95);
      if (next === 'original') synth.stopAll();
      else if (clock.current.playing) {
        void synth.resume();
        resetSynthPointer(getTime());
      }
    },
    [getTime, resetSynthPointer],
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

  const updateMuteHand = useCallback(
    (h: MuteHand) => {
      sources.current.muteHand = h;
      setMuteHand(h);
      // Drop already-scheduled notes of the newly muted hand.
      if (clock.current.playing && h !== 'none') resetSynthPointer(getTime());
    },
    [getTime, resetSynthPointer],
  );

  // Apply initial source volume.
  useEffect(() => {
    synth.setVolume(sources.current.source === 'mix' ? 0.55 : 0.95);
  }, []);

  // The element can be paused or finish behind our back (headphones unplugged, lock screen, end of file).
  useEffect(() => {
    const el = audioRef.current;
    if (!el || audioState !== 'ready') return;
    const onPause = () => {
      if (selfPause.current) {
        selfPause.current = false;
        return;
      }
      if (el.ended) return;
      if (clock.current.playing && wantsOriginal()) pause();
    };
    const onPlay = () => {
      selfPause.current = false;
    };
    const onEnded = () => {
      // The recording ran out. The clock carries on if the notes last longer; otherwise end/loop now.
      if (!clock.current.playing) return;
      const loopRange = sources.current.loop;
      if (loopRange) seek(loopRange.start);
      else if (getTime() >= durationRef.current - 0.3) {
        pause();
        seek(durationRef.current);
      }
    };
    el.addEventListener('pause', onPause);
    el.addEventListener('play', onPlay);
    el.addEventListener('ended', onEnded);
    return () => {
      el.removeEventListener('pause', onPause);
      el.removeEventListener('play', onPlay);
      el.removeEventListener('ended', onEnded);
    };
  }, [audioState, pause, seek, getTime]);

  // Main engine loop: synth scheduling, loop/end handling, audio clock sync, UI state.
  useEffect(() => {
    if (!isPlaying) return;
    let raf = 0;
    const loopFn = () => {
      const c = clock.current;
      if (!c.playing) return;
      let t = getTime();
      const loopRange = sources.current.loop;
      if (loopRange && t >= loopRange.end) {
        seek(loopRange.start);
        t = loopRange.start;
        const el = audioRef.current;
        if (el && hasAudioRef.current && el.paused) void el.play().catch(() => undefined);
      } else if (t >= durationRef.current - 0.01) {
        pause();
        seek(loopRange?.start ?? durationRef.current);
        return;
      }

      // Follow the real audio clock while the recording is audible.
      const wall = now();
      const el = audioRef.current;
      if (!c.hold && el && wantsOriginal() && !el.paused && !el.seeking && !el.ended) {
        const actual = el.currentTime;
        // Only trust a fresh reading (some browsers update currentTime coarsely).
        if (actual !== lastAudioReading.current) {
          const first = lastAudioReading.current < 0;
          lastAudioReading.current = actual;
          if (!first && Number.isFinite(actual) && Math.abs(actual - t) > DRIFT) {
            c.base = actual;
            c.wall = wall;
            t = actual;
          }
        }
      }

      // Synth scheduling.
      if (!c.hold && wantsSynth()) {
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

      emitFrame(t);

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
    getTime,
    subscribe,
    currentTime,
    activeNotes,
    duration: effectiveDuration,
    hasAudio,
    audioLoaded: audioState !== 'loading',
  };
}

export type Playback = ReturnType<typeof usePlayback>;
