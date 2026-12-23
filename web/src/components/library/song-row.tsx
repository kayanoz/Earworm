'use client';

import { memo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';

import { Icon } from '@/components/icon';
import { haptic, IconButton } from '@/components/ui/button';
import { Badge, ProgressBar } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { formatTime } from '@/lib/music/notes';
import { useJob, type JobStage } from '@/services/jobs';
import type { Song } from '@/store/library';

const ART = [
  ['#0F766E', '#14B8A6'],
  ['#0E7490', '#22D3EE'],
  ['#0369A1', '#0EA5E9'],
  ['#115E59', '#34D399'],
  ['#C2410C', '#FB923C'],
  ['#155E75', '#2DD4BF'],
] as const;

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function SongArt({ song, size = 56 }: { song: Song; size?: number }) {
  const colors = ART[hash(song.id) % ART.length];
  const keyLabel = song.keyName?.split(' ')[0];
  return (
    <div
      aria-hidden
      style={{
        width: size,
        height: size,
        borderRadius: size * 0.26,
        background: `linear-gradient(135deg, ${colors[0]}, ${colors[1]})`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      {keyLabel ? (
        <span style={{ color: '#FFFFFF', fontFamily: Fonts.display, fontWeight: 700, fontSize: size * 0.34, lineHeight: 1.1 }}>{keyLabel}</span>
      ) : (
        <Icon name="music" color="#FFFFFF" size={Math.round(size * 0.42)} />
      )}
      {song.keyName?.includes('minor') ? (
        <span style={{ color: 'rgba(255,255,255,0.85)', fontFamily: Fonts.semibold, fontWeight: 600, fontSize: size * 0.17, lineHeight: 1.1 }}>minor</span>
      ) : null}
    </div>
  );
}

export const STAGE_LABEL: Record<JobStage, string> = {
  queued: 'Waiting in line…',
  decoding: 'Reading the audio…',
  listening: 'Listening for every note…',
  notes: 'Writing out the notes…',
  theory: 'Analysing the theory…',
  done: 'Done',
  error: 'Failed',
};

interface Props {
  song: Song;
  onPress: () => void;
  onMore: () => void;
}

const LONG_PRESS_MS = 480;

export const SongRow = memo(function SongRow({ song, onPress, onMore }: Props) {
  const job = useJob(song.id);
  const [pressed, setPressed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);
  const start = useRef<{ x: number; y: number } | null>(null);
  const busy = song.status === 'processing' || song.status === 'queued';
  const meta = [song.keyName, song.bpm ? `${song.bpm} BPM` : null, song.duration ? formatTime(song.duration) : null].filter(Boolean).join(' · ');

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPressed(false);
  };

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    longFired.current = false;
    start.current = { x: e.clientX, y: e.clientY };
    setPressed(true);
    timer.current = setTimeout(() => {
      longFired.current = true;
      setPressed(false);
      haptic('medium');
      onMore();
    }, LONG_PRESS_MS);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (!start.current || !timer.current) return;
    if (Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8) clear();
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`${song.title}${song.artist ? ` by ${song.artist}` : ''}. ${busy ? 'Transcribing' : song.status === 'failed' ? 'Failed' : meta}`}
      onClick={() => {
        if (longFired.current) {
          longFired.current = false;
          return;
        }
        onPress();
      }}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPress();
        }
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        clear();
        if (!longFired.current) onMore();
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      style={{
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: Spacing.md,
        borderRadius: Radius.lg,
        border: '1px solid var(--border)',
        background: pressed ? 'var(--surfaceAlt)' : 'var(--surface)',
        transition: 'background-color 0.12s ease',
        cursor: 'pointer',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      <SongArt song={song} />
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 3 }}>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
          <Text variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
            {song.title}
          </Text>
          {song.favorite ? <Icon name="heart" size={14} color="var(--coral)" /> : null}
        </div>
        {busy ? (
          <>
            <Text variant="caption" color="accentText" numberOfLines={1}>
              {STAGE_LABEL[job?.stage ?? 'queued']} {job && job.progress > 0 ? `${Math.round(job.progress * 100)}%` : ''}
            </Text>
            <ProgressBar value={job?.progress ?? 0} height={4} style={{ marginTop: 2 }} />
          </>
        ) : song.status === 'failed' ? (
          <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <Icon name="error" size={14} color="var(--danger)" />
            <Text variant="caption" color="danger" numberOfLines={1} style={{ flex: 1 }}>
              {song.error ?? 'Transcription failed – tap to retry.'}
            </Text>
          </div>
        ) : (
          <>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {song.artist ? `${song.artist} · ` : ''}
              {meta}
            </Text>
            <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
              {song.difficulty ? (
                <Badge label={song.difficulty} tone={song.difficulty === 'Beginner' ? 'success' : song.difficulty === 'Intermediate' ? 'accent' : 'coral'} />
              ) : null}
              {song.isDemo ? <Badge label="Demo" tone="neutral" /> : null}
              {song.lastPosition && song.duration ? (
                <Text variant="caption" color="textTertiary">
                  {Math.round((song.lastPosition / song.duration) * 100)}% played
                </Text>
              ) : null}
            </div>
          </>
        )}
      </div>
      <span onPointerDown={(e) => e.stopPropagation()} style={{ display: 'flex' }}>
        <IconButton icon="more" label={`Options for ${song.title}`} onPress={onMore} size={38} color="var(--textSecondary)" />
      </span>
    </div>
  );
});
