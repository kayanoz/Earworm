import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PianoKeyboard, type KeyHighlight } from '@/components/piano/keyboard';
import { MiniKeyboard } from '@/components/piano/mini-keyboard';
import { EmptyRollHint, PianoRoll } from '@/components/piano/piano-roll';
import {
  ChordChip,
  FUNCTION_LABEL,
  functionColor,
  MomentBanner,
  MomentCard,
  NowChord,
  PlayButton,
  SegmentedPill,
  StatTile,
  Timeline,
} from '@/components/player/player-parts';
import { TourTarget, useTour, type TourStep } from '@/components/tour/tour';
import { Button, haptic, IconButton } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Sheet, SheetRow } from '@/components/ui/sheet';
import { Card, Chip, SectionHeader } from '@/components/ui/surface';
import { showToast } from '@/components/ui/toast';
import { Text } from '@/components/ui/text';
import { Fonts, MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { usePlayback, type LoopRange, type MuteHand } from '@/hooks/use-playback';
import { useColors } from '@/hooks/use-theme';
import { fitRange, layoutKeyboard } from '@/lib/keyboard-layout';
import { analyzeSong, chordIndexAt, explainChord, type Moment, type MomentKind, type SongAnalysis } from '@/lib/music/analysis';
import { CONCEPT_BY_ID } from '@/lib/music/concepts';
import { keyName } from '@/lib/music/key';
import { formatTime } from '@/lib/music/notes';
import { barBeatAt } from '@/lib/music/tempo';
import type { NoteEvent } from '@/lib/music/types';
import { enqueueTranscription, retuneTranscription, useJob } from '@/services/jobs';
import { confirmDelete, exportMidi } from '@/services/song-actions';
import { audioFileFor, readNotes } from '@/services/song-files';
import { getSong, updateSong, useSong } from '@/store/library';
import { settingsStore, useSettings, type PlaybackSource } from '@/store/settings';

type Tab = 'play' | 'theory';
type SheetName = 'more' | 'speed' | 'loop' | 'chord' | 'sensitivity' | 'rename' | null;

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
const KIND_FILTERS: { value: MomentKind | 'all'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'progression', label: 'Progressions' },
  { value: 'chord', label: 'Chords' },
  { value: 'voicing', label: 'Voicings' },
  { value: 'lick', label: 'Licks & runs' },
  { value: 'technique', label: 'Technique' },
];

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

export default function SongScreen() {
  const params = useLocalSearchParams<{ id: string; tab?: Tab; concept?: string; t?: string }>();
  const id = params.id;
  const song = useSong(id);
  const job = useJob(id);
  const c = useColors();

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
    let alive = true;
    readNotes(id)
      .then((n) => alive && setLoaded({ key: loadKey, notes: n }))
      .catch(() => alive && setLoaded({ key: loadKey, notes: null }));
    return () => {
      alive = false;
    };
  }, [id, loadKey]);

  if (!song || loadError) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <Icon name="error" size={36} color={c.textTertiary} />
        <Text variant="headline">{song ? 'Couldn’t open this transcription' : 'Song not found'}</Text>
        <Button title="Back to library" variant="secondary" onPress={() => router.back()} />
      </View>
    );
  }

  if (song.status !== 'ready') {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.accent} />
        <Text variant="headline">{song.status === 'failed' ? 'Transcription didn’t finish' : 'Still transcribing…'}</Text>
        {job && job.stage !== 'queued' && song.status !== 'failed' ? (
          <Text variant="caption" color="textSecondary">
            {Math.round(job.progress * 100)}%
          </Text>
        ) : null}
        <Button title="Back to library" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  if (!notes) {
    return (
      <View style={[styles.center, { backgroundColor: c.background }]}>
        <ActivityIndicator color={c.accent} />
      </View>
    );
  }

  return (
    <Player
      key={`${id}:${version}`}
      songId={id}
      notes={notes}
      initialTab={params.tab === 'theory' ? 'theory' : 'play'}
      focusConcept={params.concept}
      initialTime={params.t ? Number(params.t) : undefined}
      onReload={() => setVersion((v) => v + 1)}
    />
  );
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
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();
  const tour = useTour();
  const noteLabels = useSettings((s) => s.noteLabels);
  const rollWindow = useSettings((s) => s.rollWindow);

  const [tab, setTab] = useState<Tab>(initialTab);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [analysis, setAnalysis] = useState<SongAnalysis | null>(null);
  const [rollSize, setRollSize] = useState({ w: 0, h: 0 });
  const [explainIndex, setExplainIndex] = useState(-1);
  const [focusMoment, setFocusMoment] = useState<string | undefined>(undefined);

  const audioUri = useMemo(() => {
    if (!song.audioFile) return null;
    const f = audioFileFor(songId, song.audioFile);
    return f.exists ? f.uri : null;
  }, [song.audioFile, songId]);

  const pb = usePlayback({
    notes,
    audioUri,
    duration: song.duration,
    initialRate: settingsStore.get().defaultSpeed,
    initialSource: settingsStore.get().playbackSource,
    initialPosition: initialTime ?? (song.lastPosition && song.lastPosition < song.duration - 2 ? song.lastPosition : 0),
  });

  // Analyse after first paint so the screen appears instantly.
  useEffect(() => {
    const handle = setTimeout(() => setAnalysis(analyzeSong(notes)), 60);
    return () => clearTimeout(handle);
  }, [notes]);

  // Remember where the user was.
  const { getTime, pause } = pb;
  useFocusEffect(
    useCallback(() => {
      updateSong(songId, { lastPlayedAt: Date.now() });
      return () => {
        pause();
        if (getSong(songId)) updateSong(songId, { lastPosition: getTime() });
      };
    }, [songId, getTime, pause]),
  );

  // First-run player tour.
  useEffect(() => {
    if (settingsStore.get().toursSeen.includes('player') || initialTab !== 'play') return;
    const h = setTimeout(() => tour.start('player', PLAYER_TOUR), 700);
    return () => clearTimeout(h);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const { low, high } = useMemo(() => {
    if (!notes.length) return fitRange(48, 72);
    let lo = 127;
    let hi = 0;
    for (const n of notes) {
      if (n.pitch < lo) lo = n.pitch;
      if (n.pitch > hi) hi = n.pitch;
    }
    return fitRange(lo, hi, winW > 600 ? 36 : 24);
  }, [notes, winW]);

  const contentW = Math.min(winW, 1100);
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
    if (scrubState.current.wasPlaying) void pb.play();
  }, [pb]);

  const playMoment = (m: Moment) => {
    setTab('play');
    pb.seek(Math.max(0, m.start - 0.3));
    void pb.play();
  };
  const loopMoment = (m: Moment) => {
    setTab('play');
    pb.setLoop({ start: Math.max(0, m.start - 0.1), end: Math.min(pb.duration, m.end + 0.1) });
    void pb.play();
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

  const speedLabel = `${Math.round(pb.rate * 100)}%`;
  const loopLabel = pb.loop && analysis ? loopText(pb.loop, analysis) : 'Loop';

  return (
    <View style={[styles.root, { backgroundColor: c.background, paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="headline" numberOfLines={1}>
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
        </View>
        <IconButton icon="help" label="Show player tips" onPress={() => (setTab('play'), tour.start('player', PLAYER_TOUR))} />
        <IconButton icon="more" label="More options" onPress={() => setSheet('more')} />
      </View>

      <View style={styles.tabs}>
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
      </View>

      {tab === 'play' ? (
        <View style={{ flex: 1 }}>
          <View style={styles.padded}>
            <TourTarget id="chord">
              <NowChord current={current} next={next} onPress={() => (setExplainIndex(chordIdx), setSheet('chord'))} />
            </TourTarget>
            <View style={{ marginTop: Spacing.sm }}>
              <MomentBanner moment={liveMoment} onPress={(m) => (setTab('theory'), setFocusMoment(m.id))} />
            </View>
          </View>

          <TourTarget id="roll" style={{ flex: 1, marginTop: Spacing.sm }}>
            <View style={{ flex: 1, alignItems: 'center' }} onLayout={(e) => setRollSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
              {rollSize.h > 0 && notes.length > 0 ? (
                <PianoRoll
                  notes={notes}
                  layout={layout}
                  width={contentW}
                  height={rollSize.h}
                  duration={pb.duration}
                  window={rollWindow}
                  time={pb.time}
                  coarseTime={pb.currentTime}
                  tempo={analysis?.tempo}
                  loop={pb.loop}
                  muteHand={pb.muteHand}
                  showLabels={noteLabels !== 'none'}
                  useFlats={analysis?.useFlats ?? true}
                  onScrubStart={onScrubStart}
                  onScrub={onRollScrub}
                  onScrubEnd={onScrubEnd}
                />
              ) : notes.length === 0 ? (
                <EmptyRollHint text="No piano notes were found. Try a higher sensitivity from the ••• menu." />
              ) : null}
            </View>
          </TourTarget>
          <TourTarget id="keyboard" style={{ alignItems: 'center' }}>
            <PianoKeyboard layout={layout} height={keyboardHeight} active={active} labels={noteLabels} useFlats={analysis?.useFlats ?? true} />
          </TourTarget>

          {/* Transport */}
          <View style={[styles.transport, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: insets.bottom + Spacing.sm }]}>
            <View style={styles.inner}>
              <TourTarget id="timeline">
                <Timeline
                  duration={pb.duration}
                  chords={analysis?.chords ?? []}
                  moments={analysis?.moments ?? []}
                  time={pb.time}
                  loop={pb.loop}
                  onSeek={pb.seek}
                  onScrubStart={onScrubStart}
                  onScrubEnd={onScrubEnd}
                />
              </TourTarget>
              <View style={styles.timeRow}>
                <Text variant="mono" color="textSecondary">
                  {formatTime(pb.currentTime)}
                </Text>
                <Text variant="caption" color="textTertiary">
                  {analysis
                    ? (() => {
                        const { bar, beat } = barBeatAt(analysis.tempo, pb.currentTime);
                        return `Bar ${bar} · beat ${beat}`;
                      })()
                    : ' '}
                </Text>
                <Text variant="mono" color="textSecondary">
                  {formatTime(pb.duration)}
                </Text>
              </View>

              <View style={styles.controls}>
                <IconButton icon="restart" label="Back to start" onPress={() => pb.seek(pb.loop?.start ?? 0)} />
                <IconButton icon="back5" label="Back 5 seconds" onPress={() => pb.seek(pb.getTime() - 5)} />
                <TourTarget id="play">
                  <PlayButton playing={pb.isPlaying} onPress={() => (haptic(), pb.toggle())} disabled={!pb.audioLoaded} />
                </TourTarget>
                <IconButton icon="fwd5" label="Forward 5 seconds" onPress={() => pb.seek(pb.getTime() + 5)} />
                <IconButton icon="loop" label="Loop" tone={pb.loop ? 'accent' : 'plain'} onPress={() => setSheet('loop')} />
              </View>

              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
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
              </ScrollView>
            </View>
          </View>
        </View>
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
          bottomInset={insets.bottom}
        />
      )}

      {/* Sheets */}
      <Sheet visible={sheet === 'speed'} onClose={() => setSheet(null)} title="Playback speed" subtitle="Pitch stays the same at every speed.">
        <View style={styles.speedGrid}>
          {SPEEDS.map((s) => (
            <Chip
              key={s}
              label={`${Math.round(s * 100)}%`}
              selected={Math.abs(pb.rate - s) < 0.001}
              onPress={() => {
                pb.setRate(s);
                haptic('selection');
                setSheet(null);
              }}
            />
          ))}
        </View>
        <Text variant="caption" color="textSecondary" style={{ marginTop: Spacing.md }}>
          Tip: learn a passage at 50–60%, then step up by 10% each time you can play it cleanly three times in a row.
        </Text>
      </Sheet>

      <Sheet
        visible={sheet === 'loop'}
        onClose={() => setSheet(null)}
        title="Loop"
        subtitle={analysis ? `Starts at the bar you’re in (bar ${barBeatAt(analysis.tempo, pb.currentTime).bar})` : undefined}>
        <SheetRow icon="loop" label="This bar" onPress={() => loopBars(1)} />
        <SheetRow icon="loop" label="2 bars" onPress={() => loopBars(2)} />
        <SheetRow icon="loop" label="4 bars" onPress={() => loopBars(4)} />
        <SheetRow icon="loop" label="8 bars" onPress={() => loopBars(8)} />
        {current ? <SheetRow icon="piano" label={`Current chord (${current.symbol})`} onPress={loopChord} /> : null}
        {pb.loop ? <SheetRow icon="close" label="Clear loop" onPress={() => (pb.setLoop(null), setSheet(null))} destructive /> : null}
      </Sheet>

      <ChordSheet visible={sheet === 'chord'} analysis={analysis} index={explainIndex} onClose={() => setSheet(null)} />

      <Sheet visible={sheet === 'more'} onClose={() => setSheet(null)} title={song.title}>
        <SheetRow icon="tune" label="Transcription sensitivity" detail={`${Math.round(song.sensitivity * 100)}%`} onPress={() => setSheet('sensitivity')} />
        <SheetRow icon="download" label="Export MIDI" onPress={() => (setSheet(null), void exportMidi(song))} />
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
          icon={song.favorite ? 'heart' : 'heart'}
          label={song.favorite ? 'Remove from favourites' : 'Add to favourites'}
          onPress={() => (updateSong(songId, { favorite: !song.favorite }), setSheet(null))}
        />
        <SheetRow
          icon="help"
          label="Replay player tips"
          onPress={() => (setSheet(null), setTab('play'), setTimeout(() => tour.start('player', PLAYER_TOUR), 350))}
        />
        <SheetRow icon="trash" label="Delete song" destructive onPress={() => (setSheet(null), confirmDelete(song, () => router.back()))} />
      </Sheet>

      <SensitivitySheet
        visible={sheet === 'sensitivity'}
        value={song.sensitivity}
        onClose={() => setSheet(null)}
        onApply={async (s) => {
          setSheet(null);
          pb.pause();
          const ok = await retuneTranscription(songId, s);
          if (ok) {
            showToast(`Re-transcribed at ${Math.round(s * 100)}% sensitivity`, { icon: 'checkCircle', tone: 'success' });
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
    </View>
  );
}

function loopText(loop: LoopRange, analysis: SongAnalysis): string {
  const a = barBeatAt(analysis.tempo, loop.start + 0.01).bar;
  const b = barBeatAt(analysis.tempo, loop.end - 0.01).bar;
  return a === b ? `Bar ${a}` : `Bars ${a}–${b}`;
}

function ChordSheet({ visible, analysis, index, onClose }: { visible: boolean; analysis: SongAnalysis | null; index: number; onClose: () => void }) {
  const c = useColors();
  const seg = analysis?.chords[index];
  const ex = analysis && index >= 0 ? explainChord(analysis, index) : null;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={seg ? seg.symbol : 'Chord'}
      subtitle={seg ? `${seg.roman} · ${FUNCTION_LABEL[seg.fn]} · in ${keyName(seg.key)}` : undefined}>
      {seg && ex ? (
        <View style={{ gap: Spacing.md }}>
          <MiniKeyboard notes={seg.voicing} height={70} useFlats={analysis?.useFlats} />
          <Text variant="body" style={{ fontFamily: Fonts.semibold }}>
            {ex.headline}
          </Text>
          {ex.lines.map((l, i) => (
            <View key={i} style={styles.bullet}>
              <View style={[styles.bulletDot, { backgroundColor: functionColor(seg.fn, c) }]} />
              <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
                {l}
              </Text>
            </View>
          ))}
          {ex.conceptIds.length ? (
            <View style={styles.wrap}>
              {ex.conceptIds
                .filter((cid) => CONCEPT_BY_ID[cid])
                .map((cid) => (
                  <Chip key={cid} label={CONCEPT_BY_ID[cid].title} icon="learn" onPress={() => (onClose(), router.push(`/concept/${cid}`))} />
                ))}
            </View>
          ) : null}
        </View>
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
  const c = useColors();
  const [text, setText] = useState(title);
  return (
    <Sheet visible={visible} onClose={onClose} title="Rename">
      <TextInput
        value={text}
        onChangeText={setText}
        autoFocus
        selectTextOnFocus
        placeholder="Song title"
        placeholderTextColor={c.textTertiary}
        style={[styles.input, { color: c.text, backgroundColor: c.surfaceAlt, borderColor: c.border }]}
        returnKeyType="done"
        onSubmitEditing={() => text.trim() && onSave(text.trim())}
      />
      <Button title="Save" fullWidth disabled={!text.trim()} onPress={() => onSave(text.trim())} style={{ marginTop: Spacing.md }} />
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
  bottomInset,
}: {
  analysis: SongAnalysis | null;
  focusConcept?: string;
  focusMoment?: string;
  currentIndex: number;
  onPlayMoment: (m: Moment) => void;
  onLoopMoment: (m: Moment) => void;
  onSeekChord: (t: number) => void;
  onExplainChord: (i: number) => void;
  bottomInset: number;
}) {
  const c = useColors();
  const [filter, setFilter] = useState<MomentKind | 'all'>('all');
  const highlightId = useMemo(() => {
    if (focusMoment) return focusMoment;
    return focusConcept ? analysis?.moments.find((m) => m.conceptId === focusConcept)?.id : undefined;
  }, [analysis, focusConcept, focusMoment]);

  if (!analysis) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={c.accent} />
        <Text variant="callout" color="textSecondary">
          Analysing harmony…
        </Text>
      </View>
    );
  }

  const moments = analysis.moments
    .filter((m) => filter === 'all' || m.kind === filter)
    .sort((a, b) => (a.id === highlightId ? -1 : b.id === highlightId ? 1 : a.start - b.start));
  const counts = new Map<string, number>();
  for (const m of analysis.moments) counts.set(m.kind, (counts.get(m.kind) ?? 0) + 1);
  const { stats } = analysis;

  return (
    <FlatList
      data={moments}
      keyExtractor={(m) => m.id}
      contentContainerStyle={[styles.theory, { paddingBottom: bottomInset + Spacing.xxl }]}
      ListHeaderComponent={
        <View style={{ gap: Spacing.lg }}>
          <Card style={{ gap: Spacing.md }}>
            <Text variant="overline" color="accentText">
              Overview
            </Text>
            <View style={styles.stats}>
              <StatTile label="Key" value={keyName(analysis.key)} />
              <StatTile label="Tempo" value={`${Math.round(analysis.tempo.bpm)} BPM`} />
              <StatTile label="Level" value={stats.difficulty} />
            </View>
            <View style={styles.stats}>
              <StatTile label="Notes" value={String(stats.noteCount)} />
              <StatTile label="Chords" value={String(stats.uniqueChords)} />
              <StatTile label="Range" value={`${Math.round(((stats.highest - stats.lowest) / 12) * 10) / 10} oct`} />
            </View>
            {analysis.summary.map((s, i) => (
              <Text key={i} variant="callout" color="textSecondary">
                {s}
              </Text>
            ))}
            {analysis.keyRegions.length > 1 ? (
              <Text variant="caption" color="textTertiary">
                Key centres: {analysis.keyRegions.map((r) => `${keyName(r.key)} (${formatTime(r.start)})`).join(' → ')}
              </Text>
            ) : null}
          </Card>

          <View>
            <SectionHeader title="Chord chart" />
            <Text variant="caption" color="textSecondary" style={{ marginBottom: Spacing.sm }}>
              Tap a chord to hear where it is. Long-press to have it explained.
            </Text>
            <FlatList
              horizontal
              data={analysis.chords}
              keyExtractor={(ch) => String(ch.index)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: Spacing.sm }}
              initialScrollIndex={currentIndex > 2 ? currentIndex - 2 : undefined}
              getItemLayout={(_, i) => ({ length: 88 + Spacing.sm, offset: (88 + Spacing.sm) * i, index: i })}
              renderItem={({ item }) => (
                <Pressable onLongPress={() => onExplainChord(item.index)} delayLongPress={300}>
                  <ChordChip seg={item} active={item.index === currentIndex} onPress={() => onSeekChord(item.start)} />
                </Pressable>
              )}
            />
            <View style={[styles.legend]}>
              {(['tonic', 'predominant', 'dominant', 'chromatic'] as const).map((fn) => (
                <View key={fn} style={styles.legendItem}>
                  <View style={[styles.bulletDot, { backgroundColor: functionColor(fn, c) }]} />
                  <Text variant="caption" color="textSecondary">
                    {FUNCTION_LABEL[fn]}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          <View>
            <SectionHeader title={`What’s going on (${analysis.moments.length})`} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.sm }}>
              {KIND_FILTERS.filter((f) => f.value === 'all' || counts.has(f.value)).map((f) => (
                <Chip
                  key={f.value}
                  label={f.value === 'all' ? f.label : `${f.label} ${counts.get(f.value)}`}
                  selected={filter === f.value}
                  onPress={() => (haptic('selection'), setFilter(f.value))}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      }
      ItemSeparatorComponent={() => <View style={{ height: Spacing.md }} />}
      renderItem={({ item }) => (
        <MomentCard
          moment={item}
          highlighted={item.id === highlightId}
          onPlay={() => onPlayMoment(item)}
          onLoop={() => onLoopMoment(item)}
          onLearn={() => router.push(`/concept/${item.conceptId}`)}
        />
      )}
      ListEmptyComponent={
        <Text variant="callout" color="textSecondary" align="center" style={{ marginTop: Spacing.lg }}>
          Nothing in this category.
        </Text>
      }
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.xl },
  header: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: Spacing.sm, paddingVertical: 4 },
  tabs: { alignSelf: 'center', marginBottom: Spacing.sm },
  padded: { paddingHorizontal: Spacing.lg, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center', paddingHorizontal: Spacing.lg },
  transport: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.xs, borderTopLeftRadius: Radius.lg, borderTopRightRadius: Radius.lg },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: -2 },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.sm, marginVertical: Spacing.xs },
  pills: { gap: Spacing.sm, paddingVertical: 2, flexGrow: 1, justifyContent: 'center' },
  speedGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  bullet: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  bulletDot: { width: 8, height: 8, borderRadius: 4, marginTop: 7 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  input: { height: 50, borderRadius: Radius.md, borderWidth: 1, paddingHorizontal: Spacing.md, fontSize: 16 },
  theory: { padding: Spacing.lg, gap: 0, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  stats: { flexDirection: 'row', gap: Spacing.sm },
  legend: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.sm, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
