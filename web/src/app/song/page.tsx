'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { PianoKeyboard, type KeyHighlight } from '@/components/piano/keyboard';
import { MiniKeyboard } from '@/components/piano/mini-keyboard';
import { EmptyRollHint, PianoRoll } from '@/components/piano/piano-roll';
import {
  ChordChip,
  FUNCTION_LABEL,
  functionVar,
  MomentBanner,
  MomentCard,
  NowChord,
  PlayButton,
  SegmentedPill,
  StatTile,
  Timeline,
} from '@/components/player/player-parts';
import { TourTarget, useTour, type TourStep } from '@/components/tour/tour';
import { Button, haptic, IconButton, Spinner } from '@/components/ui/button';
import { Sheet, SheetRow } from '@/components/ui/sheet';
import { Card, Chip, ProgressBar, SectionHeader } from '@/components/ui/surface';
import { showToast } from '@/components/ui/toast';
import { Text } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { usePlayback, type LoopRange, type MuteHand } from '@/hooks/use-playback';
import { fitRange, layoutKeyboard } from '@/lib/keyboard-layout';
import { analyzeSong, chordIndexAt, explainChord, type Moment, type MomentKind, type SongAnalysis } from '@/lib/music/analysis';
import { CONCEPT_BY_ID } from '@/lib/music/concepts';
import { keyName } from '@/lib/music/key';
import { formatTime } from '@/lib/music/notes';
import { barBeatAt } from '@/lib/music/tempo';
import type { NoteEvent } from '@/lib/music/types';
import { enqueueTranscription, retuneTranscription, useJob, type JobStage } from '@/services/jobs';
import { deleteSong, exportMidi } from '@/services/song-actions';
import { readNotes } from '@/services/song-files';
import { synth } from '@/services/synth';
import { getSong, updateSong, useSong, type Song } from '@/store/library';
import { settingsStore, useSettings, type PlaybackSource } from '@/store/settings';

import s from './song.module.css';

type Tab = 'play' | 'theory';
type SheetName = 'more' | 'speed' | 'loop' | 'chord' | 'sensitivity' | 'rename' | 'delete' | null;

const SPEEDS = [0.25, 0.4, 0.5, 0.6, 0.75, 0.85, 1, 1.25];
const SOURCE_META: Record<PlaybackSource, { label: string; icon: IconName; detail: string }> = {
  mix: { label: 'Mix', icon: 'headphones', detail: 'Original recording with the transcribed piano on top' },
  original: { label: 'Original', icon: 'waveform', detail: 'Just the recording – watch the notes fall' },
  piano: { label: 'Piano', icon: 'piano', detail: 'Only the transcription, played by the built-in piano' },
};
const HAND_META: Record<MuteHand, { label: string; detail: string }> = {
  none: { label: 'Both hands', detail: 'Hear and see everything' },
  L: { label: 'Practise left hand', detail: 'Left hand is muted and greyed out – you play it' },
  R: { label: 'Practise right hand', detail: 'Right hand is muted and greyed out – you play it' },
};
/** Falling-notes zoom presets (seconds of look-ahead), same as Settings. */
const ZOOMS: { value: number; label: string; detail: string }[] = [
  { value: 2, label: 'Close', detail: 'Zoomed in – notes fall slower and bigger' },
  { value: 3, label: 'Normal', detail: 'Normal zoom' },
  { value: 5, label: 'Far', detail: 'Zoomed out – see further ahead' },
];
const KIND_FILTERS: { value: MomentKind | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'progression', label: 'Progressions' },
  { value: 'chord', label: 'Chords' },
  { value: 'voicing', label: 'Voicings' },
  { value: 'lick', label: 'Licks & runs' },
  { value: 'technique', label: 'Technique' },
];
const STAGE_LABEL: Partial<Record<JobStage, string>> = {
  queued: 'Waiting in the queue',
  decoding: 'Reading the audio',
  listening: 'Listening for notes',
  notes: 'Writing notes',
  theory: 'Analysing the theory',
};

const PLAYER_TOUR: TourStep[] = [
  { title: 'Your transcription', body: 'Every note the piano plays falls towards the keyboard. Left hand is teal, right hand is orange.', icon: 'piano' },
  {
    target: 'chord',
    title: 'Live chord & numeral',
    body: 'The chord under the playhead, its Roman numeral and what it’s doing. Tap it to ask “why?”.',
    icon: 'bulb',
  },
  {
    target: 'roll',
    title: 'Drag to scrub',
    body: 'Drag the falling notes up or down to move through the song – great for finding a tricky passage.',
    icon: 'tap',
  },
  {
    target: 'timeline',
    title: 'Song map',
    body: 'Coloured blocks show chord function: teal tonic (home), blue predominant, orange dominant (tension), amber for colour chords. Dots mark highlights.',
    icon: 'queue',
  },
  { target: 'speed', title: 'Slow it down', body: 'Practise at 25–125% speed. Pitch stays the same.', icon: 'speed' },
  { target: 'loop', title: 'Loop a passage', body: 'Loop a bar, a phrase or any highlight until it’s under your fingers.', icon: 'loop' },
  { target: 'source', title: 'Choose what you hear', body: 'The original recording, the clean piano transcription, or both mixed.', icon: 'headphones' },
  { target: 'hands', title: 'Hands-separate practice', body: 'Mute one hand and play it yourself while Earworm plays the other.', icon: 'hand' },
  {
    target: 'theory-tab',
    title: 'The theory, explained',
    body: 'Every progression, chord, voicing and lick we found – with a lesson for each.',
    icon: 'learn',
  },
];

/** Back to wherever the user came from; straight to the library when the player was opened directly. */
function useGoBack() {
  const router = useRouter();
  return useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.replace('/');
  }, [router]);
}

export default function SongPage() {
  return (
    <Suspense
      fallback={
        <div className={s.center}>
          <Spinner size={22} color="var(--accent)" />
        </div>
      }
    >
      <SongScreen />
    </Suspense>
  );
}

function SongScreen() {
  const params = useSearchParams();
  const id = params.get('id') ?? '';
  const tabParam = params.get('tab');
  const concept = params.get('concept') ?? undefined;
  const tParam = params.get('t');
  const song = useSong(id);
  const job = useJob(id);
  const goBack = useGoBack();
  const [showDetail, setShowDetail] = useState(false);

  const [version, setVersion] = useState(0);
  const loadKey = `${id}:${version}`;
  const [loaded, setLoaded] = useState<{ key: string; notes: NoteEvent[] | null } | null>(null);
  const notes = loaded?.key === loadKey ? loaded.notes : null;
  const loadError = loaded?.key === loadKey && loaded.notes === null;

  // Re-transcribed (e.g. with the other engine): load the new notes once it's ready again.
  const status = song?.status;
  const wasReady = useRef(status === 'ready');
  useEffect(() => {
    if (status === 'ready' && !wasReady.current) setVersion((v) => v + 1);
    wasReady.current = status === 'ready';
  }, [status]);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    readNotes(id)
      .then((n) => alive && setLoaded({ key: loadKey, notes: n }))
      .catch(() => alive && setLoaded({ key: loadKey, notes: null }));
    return () => {
      alive = false;
    };
  }, [id, loadKey]);

  if (!song || (loadError && song.status === 'ready')) {
    return (
      <div className={s.center}>
        <Icon name="error" size={36} color="var(--textTertiary)" />
        <Text variant="headline">{song ? 'Couldn’t open this transcription' : 'Song not found'}</Text>
        <Button title="Back to library" variant="secondary" onPress={goBack} />
      </div>
    );
  }

  if (song.status !== 'ready') {
    const failed = song.status === 'failed';
    return (
      <div className={s.center}>
        {failed ? <Icon name="error" size={36} color="var(--danger)" /> : <Spinner size={26} color="var(--accent)" />}
        <Text variant="headline">{failed ? 'Transcription didn’t finish' : 'Still transcribing…'}</Text>
        <Text variant="callout" color="textSecondary" numberOfLines={2} style={{ maxWidth: 360 }}>
          {song.title}
        </Text>
        {!failed && job && job.stage !== 'queued' ? (
          <div style={{ width: 240, display: 'flex', flexDirection: 'column', gap: 6 }}>
            <ProgressBar value={job.progress} />
            <Text variant="caption" color="textSecondary">
              {`${STAGE_LABEL[job.stage] ?? 'Working'} · ${Math.round(job.progress * 100)}%`}
            </Text>
          </div>
        ) : !failed ? (
          <Text variant="caption" color="textSecondary">
            {STAGE_LABEL.queued}
          </Text>
        ) : null}
        {failed ? (
          <>
            <Text variant="callout" color="textSecondary" style={{ maxWidth: 380 }}>
              {song.error ?? 'Transcription failed – tap to retry.'}
            </Text>
            <div className={s.buttonRow} style={{ marginTop: Spacing.sm }}>
              <Button
                title="Retry transcription"
                icon="refresh"
                onPress={() => {
                  enqueueTranscription(song.id);
                  setShowDetail(false);
                  showToast('Retrying transcription…', { icon: 'refresh' });
                }}
              />
              {song.errorDetail ? (
                <Button title="Error details" icon="info" variant="ghost" onPress={() => setShowDetail((v) => !v)} />
              ) : null}
            </div>
            {showDetail && song.errorDetail ? (
              <>
                <div className={`${s.detailBox} ew-fade-in`}>{song.errorDetail}</div>
                <Button
                  title="Copy"
                  size="sm"
                  variant="secondary"
                  icon="share"
                  onPress={() => {
                    const text = `Earworm error: ${song.errorDetail}`;
                    navigator.clipboard?.writeText(text).then(
                      () => showToast('Copied', { icon: 'check' }),
                      () => showToast('Couldn’t copy', { icon: 'error', tone: 'error' }),
                    );
                  }}
                />
              </>
            ) : null}
          </>
        ) : null}
        <Button title="Back to library" variant="ghost" onPress={goBack} style={{ marginTop: Spacing.sm }} />
      </div>
    );
  }

  if (!notes) {
    return (
      <div className={s.center}>
        <Spinner size={26} color="var(--accent)" />
      </div>
    );
  }

  return (
    <Player
      key={`${id}:${version}`}
      songId={id}
      notes={notes}
      initialTab={tabParam === 'theory' ? 'theory' : 'play'}
      focusConcept={concept}
      initialTime={tParam ? Number(tParam) : undefined}
      onReload={() => setVersion((v) => v + 1)}
    />
  );
}

/** Keep the screen on while the player is open (Screen Wake Lock, re-acquired when the tab returns). */
function useKeepAwake() {
  useEffect(() => {
    type Sentinel = { release(): Promise<void> };
    const nav = navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } };
    if (!nav.wakeLock) return;
    let sentinel: Sentinel | null = null;
    let alive = true;
    const acquire = () => {
      if (document.visibilityState !== 'visible') return;
      nav.wakeLock
        ?.request('screen')
        .then((s) => {
          if (alive) sentinel = s;
          else void s.release();
        })
        .catch(() => undefined);
    };
    acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', acquire);
      void sentinel?.release().catch(() => undefined);
    };
  }, []);
}

function useWindowHeight() {
  const [h, setH] = useState(() => (typeof window === 'undefined' ? 800 : window.innerHeight));
  useEffect(() => {
    const on = () => setH(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return h;
}

function Player({
  songId,
  notes,
  initialTab,
  focusConcept,
  initialTime,
  onReload,
}: {
  songId: string;
  notes: NoteEvent[];
  initialTab: Tab;
  focusConcept?: string;
  initialTime?: number;
  onReload: () => void;
}) {
  useKeepAwake();
  const song = useSong(songId)!;
  const router = useRouter();
  const goBack = useGoBack();
  const tour = useTour();
  const noteLabels = useSettings((st) => st.noteLabels);
  const rollWindow = useSettings((st) => st.rollWindow);
  const winH = useWindowHeight();

  const [tab, setTab] = useState<Tab>(initialTab);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [analysis, setAnalysis] = useState<SongAnalysis | null>(null);
  const [explainIndex, setExplainIndex] = useState(-1);
  const [focusMoment, setFocusMoment] = useState<string | undefined>(undefined);

  // Width available for the keyboard / falling notes.
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageW, setStageW] = useState(0);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    setStageW(el.clientWidth);
    const ro = new ResizeObserver(() => setStageW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, [tab]);

  const pb = usePlayback({
    notes,
    audioSongId: song.audioFile ? songId : null,
    duration: song.duration,
    initialRate: settingsStore.get().defaultSpeed,
    initialSource: settingsStore.get().playbackSource,
    initialPosition:
      initialTime != null && Number.isFinite(initialTime)
        ? initialTime
        : song.lastPosition && song.lastPosition < song.duration - 2
          ? song.lastPosition
          : 0,
  });

  // Analyse after first paint so the screen appears instantly.
  useEffect(() => {
    const handle = setTimeout(() => setAnalysis(analyzeSong(notes)), 60);
    return () => clearTimeout(handle);
  }, [notes]);

  // Remember where the user was – on leaving the screen, and when the tab is hidden.
  const { getTime, pause } = pb;
  useEffect(() => {
    updateSong(songId, { lastPlayedAt: Date.now() });
    const save = () => {
      if (getSong(songId)) updateSong(songId, { lastPosition: getTime() });
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden') {
        pause();
        save();
      }
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', save);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', save);
      pause();
      save();
    };
  }, [songId, getTime, pause]);

  // First-run player tour.
  useEffect(() => {
    if (settingsStore.get().toursSeen.includes('player') || initialTab !== 'play') return;
    const h = setTimeout(() => tour.start('player', PLAYER_TOUR), 700);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const contentW = Math.min(stageW, 1100);
  const { low, high } = useMemo(() => {
    if (!notes.length) return fitRange(48, 72);
    let lo = 127;
    let hi = 0;
    for (const n of notes) {
      if (n.pitch < lo) lo = n.pitch;
      if (n.pitch > hi) hi = n.pitch;
    }
    return fitRange(lo, hi, contentW > 600 ? 36 : 24);
  }, [notes, contentW]);

  const layout = useMemo(() => layoutKeyboard(low, high, Math.max(1, contentW)), [low, high, contentW]);
  const keyboardHeight = Math.round(Math.min(120, Math.max(72, winH * 0.11)));

  const chordIdx = analysis ? chordIndexAt(analysis.chords, pb.currentTime + 0.02) : -1;
  const current = analysis && chordIdx >= 0 ? analysis.chords[chordIdx] : null;
  const next = analysis && chordIdx + 1 < analysis.chords.length ? analysis.chords[chordIdx + 1] : null;
  const liveMoment = useMemo(() => {
    if (!analysis) return null;
    const t = pb.currentTime;
    let best: Moment | null = null;
    for (const m of analysis.moments) {
      if (m.start <= t + 0.05 && m.end >= t && (!best || m.importance > best.importance)) best = m;
    }
    return best;
  }, [analysis, pb.currentTime]);

  const active = useMemo(() => {
    const m = new Map<number, KeyHighlight>();
    for (const [pitch, hand] of pb.activeNotes) m.set(pitch, pb.muteHand === hand ? 'muted' : hand);
    return m;
  }, [pb.activeNotes, pb.muteHand]);

  // Scrubbing (roll drag + timeline) pauses and resumes.
  const scrubState = useRef({ wasPlaying: false, base: 0 });
  const onScrubStart = useCallback(() => {
    scrubState.current = { wasPlaying: pb.isPlaying, base: pb.getTime() };
    if (pb.isPlaying) pb.pause();
  }, [pb]);
  const onRollScrub = useCallback((delta: number) => pb.seek(scrubState.current.base + delta), [pb]);
  const onScrubEnd = useCallback(() => {
    if (scrubState.current.wasPlaying) pb.play();
  }, [pb]);

  const setZoom = useCallback((v: number) => settingsStore.set({ rollWindow: v }), []);
  const cycleZoom = () => {
    const i = ZOOMS.findIndex((z) => z.value === rollWindow);
    const n = ZOOMS[(i + 1) % ZOOMS.length];
    setZoom(n.value);
    haptic('selection');
    showToast(n.detail, { icon: 'search' });
  };
  const onWheelZoom = useCallback(
    (dir: 1 | -1) => {
      const i = ZOOMS.findIndex((z) => z.value === settingsStore.get().rollWindow);
      const n = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, (i < 0 ? 1 : i) + dir))];
      setZoom(n.value);
    },
    [setZoom],
  );
  const onWheelSeek = useCallback((d: number) => pb.seek(pb.getTime() + d), [pb]);

  const playMoment = (m: Moment) => {
    setTab('play');
    pb.seek(Math.max(0, m.start - 0.3));
    pb.play();
  };
  const loopMoment = (m: Moment) => {
    setTab('play');
    pb.setLoop({ start: Math.max(0, m.start - 0.1), end: Math.min(pb.duration, m.end + 0.1) });
    pb.play();
    showToast('Looping this passage', { icon: 'loop' });
  };

  const loopBars = (bars: number) => {
    if (!analysis) return;
    const { tempo } = analysis;
    const barLen = tempo.beat * tempo.beatsPerBar;
    const { bar } = barBeatAt(tempo, pb.getTime());
    const start = Math.max(0, tempo.offset + (bar - 1) * barLen);
    const end = Math.min(pb.duration, start + bars * barLen);
    pb.setLoop({ start, end });
    setSheet(null);
    haptic('selection');
    showToast(`Looping ${bars === 1 ? `bar ${bar}` : `bars ${bar}–${bar + bars - 1}`}`, { icon: 'loop' });
  };

  const loopChord = () => {
    if (!current) return;
    pb.setLoop({ start: current.start, end: current.end });
    setSheet(null);
    showToast(`Looping ${current.symbol}`, { icon: 'loop' });
  };

  // Desktop shortcuts: Space play/pause, ←/→ ±5 s.
  const sheetOpen = sheet !== null;
  const tourActive = tour.active;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sheetOpen || tourActive || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        if (e.repeat || !pb.audioLoaded) return;
        pb.toggle();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        pb.seek(pb.getTime() - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        pb.seek(pb.getTime() + 5);
      }
    };
    // A focused button would otherwise also be "clicked" by the Space key on keyup.
    const onKeyUp = (e: KeyboardEvent) => {
      if (sheetOpen || tourActive || (e.code !== 'Space' && e.key !== ' ')) return;
      const target = e.target as HTMLElement | null;
      if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [pb, sheetOpen, tourActive]);

  const confirmDelete = async () => {
    setSheet(null);
    pb.pause();
    const target = song;
    router.replace('/');
    await deleteSong(target);
  };

  const onExport = async () => {
    setSheet(null);
    if (!notes.length) {
      showToast('There are no notes to export yet', { icon: 'info' });
      return;
    }
    try {
      const res = await exportMidi(song);
      if (res === 'shared') showToast('MIDI file shared', { icon: 'checkCircle', tone: 'success' });
      else if (res === 'downloaded') showToast('MIDI file saved to Downloads', { icon: 'download', tone: 'success' });
    } catch {
      showToast('Couldn’t export this song', { icon: 'error', tone: 'error' });
    }
  };

  const speedLabel = `${Math.round(pb.rate * 100)}%`;
  const loopLabel = pb.loop && analysis ? loopText(pb.loop, analysis) : 'Loop';
  const zoomMeta = ZOOMS.find((z) => z.value === rollWindow);

  return (
    <div className={s.root}>
      <div className={s.topBar}>
        {/* Header */}
        <div className={s.header}>
          <IconButton icon="back" label="Back" onPress={goBack} />
          <div className={s.headerText}>
            <Text variant="headline" as="h1" numberOfLines={1}>
              {song.title}
            </Text>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {[
                analysis ? keyName(analysis.key) : song.keyName,
                analysis ? `${Math.round(analysis.tempo.bpm)} BPM` : song.bpm ? `${song.bpm} BPM` : null,
                song.artist,
              ]
                .filter(Boolean)
                .join('  ·  ')}
            </Text>
          </div>
          <IconButton icon="help" label="Show player tips" onPress={() => (setTab('play'), tour.start('player', PLAYER_TOUR))} />
          <IconButton icon="more" label="More options" onPress={() => setSheet('more')} />
        </div>

        <div className={s.tabs}>
          <TourTarget id="theory-tab">
            <SegmentedPill
              label="View"
              value={tab}
              onChange={(v) => (haptic('selection'), setFocusMoment(undefined), setTab(v))}
              options={[
                { value: 'play', label: 'Play', icon: 'piano' },
                { value: 'theory', label: 'Theory', icon: 'bulb' },
              ]}
            />
          </TourTarget>
        </div>
      </div>

      {tab === 'play' ? (
        <div className={s.play}>
          <div className={s.top}>
            <TourTarget id="chord">
              <NowChord current={current} next={next} onPress={() => (setExplainIndex(chordIdx), setSheet('chord'))} />
            </TourTarget>
            <div style={{ marginTop: Spacing.sm }}>
              <MomentBanner moment={liveMoment} onPress={(m) => (setTab('theory'), setFocusMoment(m.id))} />
            </div>
          </div>

          <div ref={stageRef} className={s.stage}>
            <TourTarget id="roll" className={s.rollBox} style={{ width: contentW || '100%' }}>
              {contentW > 0 && notes.length > 0 ? (
                <PianoRoll
                  notes={notes}
                  layout={layout}
                  width={contentW}
                  duration={pb.duration}
                  window={rollWindow}
                  getTime={pb.getTime}
                  subscribe={pb.subscribe}
                  tempo={analysis?.tempo}
                  loop={pb.loop}
                  muteHand={pb.muteHand}
                  labels={noteLabels}
                  useFlats={analysis?.useFlats ?? true}
                  onScrubStart={onScrubStart}
                  onScrub={onRollScrub}
                  onScrubEnd={onScrubEnd}
                  onWheelSeek={onWheelSeek}
                  onZoom={onWheelZoom}
                  style={{ position: 'absolute', inset: 0, width: 'auto', height: 'auto' }}
                />
              ) : notes.length === 0 ? (
                <EmptyRollHint text="No piano notes were found. Try a higher sensitivity from the ••• menu." />
              ) : null}
            </TourTarget>
            {contentW > 0 ? (
              <TourTarget id="keyboard" style={{ display: 'flex', justifyContent: 'center', width: '100%', flexShrink: 0 }}>
                <PianoKeyboard
                  layout={layout}
                  height={keyboardHeight}
                  active={active}
                  labels={noteLabels}
                  useFlats={analysis?.useFlats ?? true}
                  onKeyPress={(m) => synth.playNow(m, 0.9, 0.75)}
                />
              </TourTarget>
            ) : null}
          </div>

          {/* Transport */}
          <div className={s.transport}>
            <div className={s.inner}>
              <TourTarget id="timeline">
                <Timeline
                  duration={pb.duration}
                  chords={analysis?.chords ?? []}
                  moments={analysis?.moments ?? []}
                  getTime={pb.getTime}
                  subscribe={pb.subscribe}
                  loop={pb.loop}
                  onSeek={pb.seek}
                  onScrubStart={onScrubStart}
                  onScrubEnd={onScrubEnd}
                />
              </TourTarget>
              <div className={s.timeRow}>
                <Text variant="mono" color="textSecondary">
                  {formatTime(pb.currentTime)}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {analysis
                    ? (() => {
                        const { bar, beat } = barBeatAt(analysis.tempo, pb.currentTime);
                        return `Bar ${bar} · beat ${beat}`;
                      })()
                    : '\u00a0'}
                </Text>
                <Text variant="mono" color="textSecondary">
                  {formatTime(pb.duration)}
                </Text>
              </div>

              <div className={s.controls}>
                <IconButton icon="restart" label="Back to start" onPress={() => pb.seek(pb.loop?.start ?? 0)} />
                <IconButton icon="back5" label="Back 5 seconds" onPress={() => pb.seek(pb.getTime() - 5)} />
                <TourTarget id="play">
                  <PlayButton playing={pb.isPlaying} onPress={() => (haptic(), pb.toggle())} disabled={!pb.audioLoaded} />
                </TourTarget>
                <IconButton icon="fwd5" label="Forward 5 seconds" onPress={() => pb.seek(pb.getTime() + 5)} />
                <IconButton icon="loop" label="Loop" tone={pb.loop ? 'accent' : 'plain'} onPress={() => setSheet('loop')} />
              </div>

              <div className={s.pills}>
                <TourTarget id="speed">
                  <Chip label={speedLabel} icon="speed" selected={pb.rate !== 1} onPress={() => setSheet('speed')} />
                </TourTarget>
                <TourTarget id="loop">
                  <Chip
                    label={loopLabel}
                    icon="loop"
                    selected={!!pb.loop}
                    onPress={() => (pb.loop ? (pb.setLoop(null), showToast('Loop cleared', { icon: 'loop' })) : setSheet('loop'))}
                  />
                </TourTarget>
                <TourTarget id="source">
                  <Chip
                    label={SOURCE_META[pb.source].label}
                    icon={SOURCE_META[pb.source].icon}
                    onPress={() => {
                      if (!pb.hasAudio) return showToast('The original audio isn’t available for this song', { icon: 'info' });
                      const order: PlaybackSource[] = ['mix', 'original', 'piano'];
                      const n = order[(order.indexOf(pb.source) + 1) % order.length];
                      pb.setSource(n);
                      haptic('selection');
                      showToast(SOURCE_META[n].detail, { icon: SOURCE_META[n].icon });
                    }}
                  />
                </TourTarget>
                <TourTarget id="hands">
                  <Chip
                    label={pb.muteHand === 'none' ? 'Both hands' : pb.muteHand === 'L' ? 'You: left' : 'You: right'}
                    icon="hand"
                    selected={pb.muteHand !== 'none'}
                    onPress={() => {
                      const order: MuteHand[] = ['none', 'L', 'R'];
                      const n = order[(order.indexOf(pb.muteHand) + 1) % order.length];
                      pb.setMuteHand(n);
                      haptic('selection');
                      showToast(HAND_META[n].detail, { icon: 'hand' });
                    }}
                  />
                </TourTarget>
                <Chip label={zoomMeta ? `Zoom: ${zoomMeta.label}` : 'Zoom'} icon="search" selected={rollWindow !== 3} onPress={cycleZoom} />
              </div>
            </div>
          </div>
        </div>
      ) : (
        <TheoryTab
          analysis={analysis}
          focusConcept={focusConcept}
          focusMoment={focusMoment}
          currentIndex={chordIdx}
          onPlayMoment={playMoment}
          onLoopMoment={loopMoment}
          onSeekChord={(t) => (pb.seek(t), setTab('play'))}
          onExplainChord={(i) => (setExplainIndex(i), setSheet('chord'))}
          onLearn={(cid) => router.push(`/concept?id=${encodeURIComponent(cid)}`)}
        />
      )}

      {/* Sheets */}
      <Sheet visible={sheet === 'speed'} onClose={() => setSheet(null)} title="Playback speed" subtitle="Pitch stays the same at every speed.">
        <div className={s.speedGrid}>
          {SPEEDS.map((sp) => (
            <Chip
              key={sp}
              label={`${Math.round(sp * 100)}%`}
              selected={Math.abs(pb.rate - sp) < 0.001}
              onPress={() => {
                pb.setRate(sp);
                haptic('selection');
                setSheet(null);
              }}
            />
          ))}
        </div>
        <Text variant="caption" color="textSecondary" style={{ marginTop: Spacing.md }}>
          Tip: learn a passage at 50–60%, then step up by 10% each time you can play it cleanly three times in a row.
        </Text>
      </Sheet>

      <Sheet
        visible={sheet === 'loop'}
        onClose={() => setSheet(null)}
        title="Loop"
        subtitle={analysis ? `Starts at the bar you’re in (bar ${barBeatAt(analysis.tempo, pb.currentTime).bar})` : undefined}
      >
        <SheetRow icon="loop" label="This bar" onPress={() => loopBars(1)} />
        <SheetRow icon="loop" label="2 bars" onPress={() => loopBars(2)} />
        <SheetRow icon="loop" label="4 bars" onPress={() => loopBars(4)} />
        <SheetRow icon="loop" label="8 bars" onPress={() => loopBars(8)} />
        {current ? <SheetRow icon="piano" label={`Current chord (${current.symbol})`} onPress={loopChord} /> : null}
        {pb.loop ? <SheetRow icon="close" label="Clear loop" onPress={() => (pb.setLoop(null), setSheet(null))} destructive /> : null}
      </Sheet>

      <ChordSheet
        visible={sheet === 'chord'}
        analysis={analysis}
        index={explainIndex}
        onClose={() => setSheet(null)}
        onLearn={(cid) => (setSheet(null), router.push(`/concept?id=${encodeURIComponent(cid)}`))}
      />

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} title={song.title}>
        <SheetRow icon="tune" label="Transcription sensitivity" detail={`${Math.round(song.sensitivity * 100)}%`} onPress={() => setSheet('sensitivity')} />
        <SheetRow icon="download" label="Export MIDI" onPress={() => void onExport()} />
        <SheetRow icon="edit" label="Rename" onPress={() => setSheet('rename')} />
        {song.artist && !song.isDemo ? (
          <SheetRow
            icon="swap"
            label="Swap title and artist"
            onPress={() => (updateSong(songId, { title: song.artist!, artist: song.title }), setSheet(null))}
          />
        ) : null}
        {song.audioFile ? (
          <SheetRow
            icon="waveform"
            label={song.engine === 'piano' ? 'Re-transcribe with Fast engine' : 'Re-transcribe with Piano engine'}
            detail={song.engine === 'piano' ? 'Any instrument' : 'More accurate'}
            onPress={() => {
              setSheet(null);
              pb.pause();
              enqueueTranscription(songId, song.engine === 'piano' ? 'basic' : 'piano');
              showToast('Re-transcribing – this song will update when it’s done', { icon: 'waveform' });
            }}
          />
        ) : null}
        <SheetRow
          icon="heart"
          label={song.favorite ? 'Remove from favourites' : 'Add to favourites'}
          onPress={() => (updateSong(songId, { favorite: !song.favorite }), setSheet(null))}
        />
        <SheetRow
          icon="help"
          label="Replay player tips"
          onPress={() => (setSheet(null), setTab('play'), setTimeout(() => tour.start('player', PLAYER_TOUR), 350))}
        />
        <SheetRow icon="trash" label="Delete song" destructive onPress={() => setSheet('delete')} />
      </Sheet>

      <DeleteSheet visible={sheet === 'delete'} song={song} onClose={() => setSheet(null)} onConfirm={() => void confirmDelete()} />

      <SensitivitySheet
        visible={sheet === 'sensitivity'}
        value={song.sensitivity}
        onClose={() => setSheet(null)}
        onApply={async (v) => {
          setSheet(null);
          pb.pause();
          const ok = await retuneTranscription(songId, v);
          if (ok) {
            showToast(`Re-transcribed at ${Math.round(v * 100)}% sensitivity`, { icon: 'checkCircle', tone: 'success' });
            onReload();
          } else showToast('Couldn’t re-tune this song', { icon: 'error', tone: 'error' });
        }}
      />

      <RenameSheet
        key={sheet === 'rename' ? 'open' : 'closed'}
        visible={sheet === 'rename'}
        title={song.title}
        onClose={() => setSheet(null)}
        onSave={(t) => (updateSong(songId, { title: t }), setSheet(null))}
      />
    </div>
  );
}

function loopText(loop: LoopRange, analysis: SongAnalysis): string {
  const a = barBeatAt(analysis.tempo, loop.start + 0.01).bar;
  const b = barBeatAt(analysis.tempo, loop.end - 0.01).bar;
  return a === b ? `Bar ${a}` : `Bars ${a}–${b}`;
}

function ChordSheet({
  visible,
  analysis,
  index,
  onClose,
  onLearn,
}: {
  visible: boolean;
  analysis: SongAnalysis | null;
  index: number;
  onClose: () => void;
  onLearn: (conceptId: string) => void;
}) {
  const seg = analysis?.chords[index];
  const ex = analysis && index >= 0 ? explainChord(analysis, index) : null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={seg ? seg.symbol : 'Chord'}
      subtitle={seg ? `${seg.roman} · ${FUNCTION_LABEL[seg.fn]} · in ${keyName(seg.key)}` : undefined}
    >
      {seg && ex ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md }}>
          <MiniKeyboard notes={seg.voicing} height={70} useFlats={analysis?.useFlats} />
          <Text variant="body" style={{ fontWeight: 600 }}>
            {ex.headline}
          </Text>
          {ex.lines.map((l, i) => (
            <div key={i} className={s.bullet}>
              <span className={s.dot} style={{ background: functionVar(seg.fn) }} />
              <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
                {l}
              </Text>
            </div>
          ))}
          {ex.conceptIds.length ? (
            <div className={s.wrap}>
              {ex.conceptIds
                .filter((cid) => CONCEPT_BY_ID[cid])
                .map((cid) => (
                  <Chip key={cid} label={CONCEPT_BY_ID[cid].title} icon="learn" onPress={() => onLearn(cid)} />
                ))}
            </div>
          ) : null}
        </div>
      ) : (
        <Text variant="callout" color="textSecondary">
          Press play – the chord under the playhead will appear here.
        </Text>
      )}
    </Sheet>
  );
}

function SensitivitySheet({ visible, value, onClose, onApply }: { visible: boolean; value: number; onClose: () => void; onApply: (v: number) => void }) {
  const options = [
    { v: 0.25, label: 'Clean', detail: 'Only clear, confident notes. Best for busy mixes.' },
    { v: 0.5, label: 'Balanced', detail: 'Recommended for most recordings.' },
    { v: 0.75, label: 'Detailed', detail: 'Catches soft notes and fast runs; may add some ghost notes.' },
  ];
  return (
    <Sheet visible={visible} onClose={onClose} title="Sensitivity" subtitle="Re-reads the saved model output – takes a second, no re-listening needed.">
      {options.map((o) => (
        <SheetRow key={o.v} icon="tune" label={o.label} detail={o.detail} selected={Math.abs(o.v - value) < 0.01} onPress={() => onApply(o.v)} />
      ))}
    </Sheet>
  );
}

function RenameSheet({ visible, title, onClose, onSave }: { visible: boolean; title: string; onClose: () => void; onSave: (t: string) => void }) {
  const [text, setText] = useState(title);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!visible) return;
    // After the sheet's own focus handling.
    const t = setTimeout(() => {
      inputRef.current?.focus({ preventScroll: true });
      inputRef.current?.select();
    }, 80);
    return () => clearTimeout(t);
  }, [visible]);
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (text.trim()) onSave(text.trim());
  };
  return (
    <Sheet visible={visible} onClose={onClose} title="Rename">
      <form onSubmit={submit}>
        <input
          ref={inputRef}
          className={s.input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Song title"
          aria-label="Song title"
          enterKeyHint="done"
          autoComplete="off"
        />
        <Button title="Save" type="submit" fullWidth disabled={!text.trim()} style={{ marginTop: Spacing.md }} />
      </form>
    </Sheet>
  );
}

function DeleteSheet({ visible, song, onClose, onConfirm }: { visible: boolean; song: Song; onClose: () => void; onConfirm: () => void }) {
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`Delete “${song.title}”?`}
      subtitle="The transcription and the copy of the audio stored in Earworm will be removed. The original file on your device is not affected."
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: Spacing.sm, paddingTop: Spacing.sm }}>
        <Button title="Delete" icon="trash" variant="danger" fullWidth onPress={onConfirm} />
        <Button title="Cancel" variant="ghost" fullWidth onPress={onClose} />
      </div>
    </Sheet>
  );
}

function TheoryTab({
  analysis,
  focusConcept,
  focusMoment,
  currentIndex,
  onPlayMoment,
  onLoopMoment,
  onSeekChord,
  onExplainChord,
  onLearn,
}: {
  analysis: SongAnalysis | null;
  focusConcept?: string;
  focusMoment?: string;
  currentIndex: number;
  onPlayMoment: (m: Moment) => void;
  onLoopMoment: (m: Moment) => void;
  onSeekChord: (t: number) => void;
  onExplainChord: (i: number) => void;
  onLearn: (conceptId: string) => void;
}) {
  const [filter, setFilter] = useState<MomentKind | 'all'>('all');
  const chartRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const highlightId = useMemo(() => {
    if (focusMoment) return focusMoment;
    return focusConcept ? analysis?.moments.find((m) => m.conceptId === focusConcept)?.id : undefined;
  }, [analysis, focusConcept, focusMoment]);

  // Start the chord chart near the current chord.
  const hasAnalysis = !!analysis;
  useLayoutEffect(() => {
    if (!hasAnalysis || !chartRef.current || currentIndex <= 2) return;
    chartRef.current.scrollLeft = (88 + Spacing.sm) * (currentIndex - 2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasAnalysis]);

  // A focused moment is shown first – make sure the list starts at the top.
  useEffect(() => {
    if (highlightId) scrollRef.current?.scrollTo({ top: 0 });
  }, [highlightId]);

  if (!analysis) {
    return (
      <div className={s.centerInline}>
        <Spinner size={22} color="var(--accent)" />
        <Text variant="callout" color="textSecondary">
          Analysing harmony…
        </Text>
      </div>
    );
  }

  const moments = analysis.moments
    .filter((m) => filter === 'all' || m.kind === filter)
    .sort((a, b) => (a.id === highlightId ? -1 : b.id === highlightId ? 1 : a.start - b.start));
  const counts = new Map<string, number>();
  for (const m of analysis.moments) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
  const { stats } = analysis;

  return (
    <div ref={scrollRef} className={s.theoryScroll}>
      <div className={s.theory}>
        <Card style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md }}>
          <Text variant="overline" color="accentText">
            Overview
          </Text>
          <div className={s.stats}>
            <StatTile label="Key" value={keyName(analysis.key)} />
            <StatTile label="Tempo" value={`${Math.round(analysis.tempo.bpm)} BPM`} />
            <StatTile label="Level" value={stats.difficulty} />
          </div>
          <div className={s.stats}>
            <StatTile label="Notes" value={String(stats.noteCount)} />
            <StatTile label="Chords" value={String(stats.uniqueChords)} />
            <StatTile label="Range" value={`${Math.round(((stats.highest - stats.lowest) / 12) * 10) / 10} oct`} />
          </div>
          {analysis.summary.map((line, i) => (
            <Text key={i} variant="callout" color="textSecondary">
              {line}
            </Text>
          ))}
          {analysis.keyRegions.length > 1 ? (
            <Text variant="caption" color="textTertiary">
              Key centres: {analysis.keyRegions.map((r) => `${keyName(r.key)} (${formatTime(r.start)})`).join(' → ')}
            </Text>
          ) : null}
        </Card>

        <div>
          <SectionHeader title="Chord chart" />
          <Text variant="caption" color="textSecondary" style={{ marginBottom: Spacing.sm }}>
            Tap a chord to hear where it is. Long-press to have it explained.
          </Text>
          <div ref={chartRef} className={s.chart}>
            {analysis.chords.map((ch) => (
              <ChordChip
                key={ch.index}
                seg={ch}
                active={ch.index === currentIndex}
                onPress={() => onSeekChord(ch.start)}
                onLongPress={() => onExplainChord(ch.index)}
              />
            ))}
          </div>
          <div className={s.legend}>
            {(['tonic', 'predominant', 'dominant', 'chromatic'] as const).map((fn) => (
              <div key={fn} className={s.legendItem}>
                <span className={s.dot} style={{ background: functionVar(fn) }} />
                <Text variant="caption" color="textSecondary">
                  {FUNCTION_LABEL[fn]}
                </Text>
              </div>
            ))}
          </div>
        </div>

        <div>
          <SectionHeader title={`What’s going on (${analysis.moments.length})`} />
          <div className={s.filters}>
            {KIND_FILTERS.filter((f) => f.value === 'all' || counts.has(f.value)).map((f) => (
              <Chip
                key={f.value}
                label={f.value === 'all' ? f.label : `${f.label} ${counts.get(f.value)}`}
                selected={filter === f.value}
                onPress={() => (haptic('selection'), setFilter(f.value))}
              />
            ))}
          </div>
        </div>

        <div className={s.momentList}>
          {moments.length ? (
            moments.map((m) => (
              <MomentCard
                key={m.id}
                moment={m}
                highlighted={m.id === highlightId}
                onPlay={() => onPlayMoment(m)}
                onLoop={() => onLoopMoment(m)}
                onLearn={() => onLearn(m.conceptId)}
              />
            ))
          ) : (
            <Text variant="callout" color="textSecondary" align="center" style={{ marginTop: Spacing.lg }}>
              Nothing in this category.
            </Text>
          )}
        </div>
      </div>
    </div>
  );
}
