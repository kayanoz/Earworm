import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MiniKeyboard, playSteps } from '@/components/piano/mini-keyboard';
import { Button, IconButton } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Badge, Card, Chip, SectionHeader } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { CONCEPT_BY_ID } from '@/lib/music/concepts';
import { synth } from '@/services/synth';
import { useSongs } from '@/store/library';

const LEVEL_TONE = { Beginner: 'success', Intermediate: 'accent', Advanced: 'coral' } as const;

export default function ConceptScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const concept = CONCEPT_BY_ID[id ?? ''];
  const c = useColors();
  const insets = useSafeAreaInsets();
  const songs = useSongs();
  const [step, setStep] = useState(0);
  const inSongs = songs.filter((s) => s.status === 'ready' && s.concepts?.includes(id ?? ''));

  if (!concept) {
    return (
      <View style={[styles.missing, { backgroundColor: c.background }]}>
        <Text variant="headline">Lesson not found</Text>
        <Button title="Back" variant="ghost" onPress={() => router.back()} />
      </View>
    );
  }

  const ex = concept.example;
  const current = ex?.steps[Math.min(step, (ex?.steps.length ?? 1) - 1)];

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <View style={[styles.topBar, { paddingTop: insets.top + Spacing.xs }]}>
        <IconButton icon="back" label="Back" onPress={() => router.back()} />
        <Text variant="label" color="textSecondary">
          {concept.category}
        </Text>
        <View style={{ width: 44 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.huge }]}>
        <View style={{ gap: Spacing.sm }}>
          <Badge label={concept.level} tone={LEVEL_TONE[concept.level]} />
          <Text variant="display">{concept.title}</Text>
          <Text variant="body" color="textSecondary">
            {concept.summary}
          </Text>
        </View>

        {ex && current ? (
          <Card style={{ gap: Spacing.md }}>
            <View style={styles.rowBetween}>
              <Text variant="overline" color="textSecondary">
                {ex.label}
              </Text>
              <Text variant="caption" color="textTertiary">
                Tap keys to hear them
              </Text>
            </View>
            <Text variant="title" style={{ color: c.accentText }}>
              {current.name}
            </Text>
            <MiniKeyboard notes={current.notes} height={86} minSpan={ex.arpeggiate ? 20 : 26} />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.sm }}>
              {ex.steps.map((s, i) => (
                <Chip
                  key={`${s.name}-${i}`}
                  label={s.name}
                  small
                  selected={i === step}
                  onPress={() => {
                    setStep(i);
                    s.notes.forEach((m, j) => synth.playNow(m, 1.1, 0.7, j * (ex.arpeggiate ? 0.15 : 0.012)));
                  }}
                />
              ))}
            </ScrollView>
            <Button
              title="Play example"
              icon="play"
              variant="secondary"
              onPress={() => {
                const gap = ex.arpeggiate ? 0.22 : 0.95;
                playSteps(
                  ex.steps.map((s) => s.notes),
                  { arpeggiate: ex.arpeggiate },
                );
                ex.steps.forEach((_, i) => setTimeout(() => setStep(i), i * gap * 1000));
              }}
            />
          </Card>
        ) : null}

        <View style={{ gap: Spacing.md }}>
          {concept.body.map((p, i) => (
            <Text key={i} variant="body" style={{ lineHeight: 24 }}>
              {p}
            </Text>
          ))}
        </View>

        <Card style={{ gap: Spacing.md, backgroundColor: c.accentSoft, borderColor: 'transparent' }}>
          <View style={styles.rowCenter}>
            <Icon name="piano" size={20} color={c.accentText} />
            <Text variant="headline" style={{ color: c.accentText }}>
              How to practise it
            </Text>
          </View>
          {concept.practice.map((p, i) => (
            <View key={i} style={styles.practiceRow}>
              <View style={[styles.num, { backgroundColor: c.accent }]}>
                <Text variant="label" style={{ color: '#FFF' }}>
                  {i + 1}
                </Text>
              </View>
              <Text variant="callout" style={{ flex: 1 }}>
                {p}
              </Text>
            </View>
          ))}
        </Card>

        {inSongs.length > 0 ? (
          <View>
            <SectionHeader title="Hear it in your library" />
            <View style={{ gap: Spacing.sm }}>
              {inSongs.map((s) => (
                <Card
                  key={s.id}
                  onPress={() => router.push({ pathname: '/song/[id]', params: { id: s.id, concept: concept.id, tab: 'theory' } })}
                  style={styles.rowCenter}>
                  <Icon name="music" size={20} color={c.accentText} />
                  <View style={{ flex: 1 }}>
                    <Text variant="headline">{s.title}</Text>
                    <Text variant="caption" color="textSecondary">
                      {s.keyName}
                    </Text>
                  </View>
                  <Icon name="chevronRight" size={18} color={c.textTertiary} />
                </Card>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.sm },
  content: { paddingHorizontal: Spacing.lg, gap: Spacing.xxl, paddingTop: Spacing.sm, width: '100%', maxWidth: MaxContentWidth, alignSelf: 'center' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  practiceRow: { flexDirection: 'row', gap: Spacing.md, alignItems: 'flex-start' },
  num: { width: 22, height: 22, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  missing: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: Spacing.md },
});
