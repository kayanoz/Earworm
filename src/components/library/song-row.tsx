import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { IconButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Badge, ProgressBar } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { Fonts, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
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
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.art, { width: size, height: size, borderRadius: size * 0.26 }]}>
      {keyLabel ? (
        <Text style={{ color: '#FFFFFF', fontFamily: Fonts.display, fontSize: size * 0.34 }}>{keyLabel}</Text>
      ) : (
        <Icon name="music" color="#FFFFFF" size={size * 0.42} />
      )}
      {song.keyName?.includes('minor') ? <Text style={[styles.mode, { fontSize: size * 0.17 }]}>minor</Text> : null}
    </LinearGradient>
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

export const SongRow = memo(function SongRow({ song, onPress, onMore }: Props) {
  const c = useColors();
  const job = useJob(song.id);
  const busy = song.status === 'processing' || song.status === 'queued';
  const meta = [song.keyName, song.bpm ? `${song.bpm} BPM` : null, song.duration ? formatTime(song.duration) : null].filter(Boolean).join(' · ');
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onMore}
      accessibilityRole="button"
      accessibilityLabel={`${song.title}${song.artist ? ` by ${song.artist}` : ''}. ${busy ? 'Transcribing' : song.status === 'failed' ? 'Failed' : meta}`}
      style={({ pressed }) => [styles.row, { backgroundColor: pressed ? c.surfaceAlt : c.surface, borderColor: c.border }]}>
      <SongArt song={song} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={styles.titleRow}>
          <Text variant="headline" numberOfLines={1} style={{ flexShrink: 1 }}>
            {song.title}
          </Text>
          {song.favorite ? <Icon name="heart" size={14} color={c.coral} /> : null}
        </View>
        {busy ? (
          <>
            <Text variant="caption" color="accentText" numberOfLines={1}>
              {STAGE_LABEL[job?.stage ?? 'queued']} {job && job.progress > 0 ? `${Math.round(job.progress * 100)}%` : ''}
            </Text>
            <ProgressBar value={job?.progress ?? 0} height={4} />
          </>
        ) : song.status === 'failed' ? (
          <View style={styles.titleRow}>
            <Icon name="error" size={14} color={c.danger} />
            <Text variant="caption" color="danger" numberOfLines={1} style={{ flex: 1 }}>
              {song.error ?? 'Transcription failed – tap to retry.'}
            </Text>
          </View>
        ) : (
          <>
            <Text variant="caption" color="textSecondary" numberOfLines={1}>
              {song.artist ? `${song.artist} · ` : ''}
              {meta}
            </Text>
            <View style={styles.badges}>
              {song.difficulty ? (
                <Badge label={song.difficulty} tone={song.difficulty === 'Beginner' ? 'success' : song.difficulty === 'Intermediate' ? 'accent' : 'coral'} />
              ) : null}
              {song.isDemo ? <Badge label="Demo" tone="neutral" /> : null}
              {song.lastPosition && song.duration ? (
                <Text variant="caption" color="textTertiary">
                  {Math.round((song.lastPosition / song.duration) * 100)}% played
                </Text>
              ) : null}
            </View>
          </>
        )}
      </View>
      <IconButton icon="more" label={`Options for ${song.title}`} onPress={onMore} size={38} color={c.textSecondary} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  art: { alignItems: 'center', justifyContent: 'center' },
  mode: { color: 'rgba(255,255,255,0.85)', fontFamily: Fonts.semibold, marginTop: -2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
});
