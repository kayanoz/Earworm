import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';
import { Badge, Card, Chip, SectionHeader } from '@/components/ui/surface';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Text } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { CONCEPT_BY_ID, CONCEPT_CATEGORIES, CONCEPTS, type Concept, type ConceptCategory } from '@/lib/music/concepts';
import { useSongs } from '@/store/library';

const LEVEL_TONE = {
  Beginner: 'success',
  Intermediate: 'accent',
  Advanced: 'coral',
} as const;

function ConceptCard({ concept, count }: { concept: Concept; count: number }) {
  const c = useColors();
  return (
    <Card onPress={() => router.push(`/concept/${concept.id}`)} accessibilityLabel={`${concept.title}. ${concept.summary}`} style={{ gap: 6 }}>
      <View style={styles.cardTop}>
        <Badge label={concept.level} tone={LEVEL_TONE[concept.level]} />
        {count > 0 ? (
          <Text variant="caption" color="accentText">
            In {count} of your songs
          </Text>
        ) : null}
      </View>
      <Text variant="headline">{concept.title}</Text>
      <Text variant="callout" color="textSecondary" numberOfLines={2}>
        {concept.summary}
      </Text>
      <View style={styles.more}>
        <Text variant="label" color="accentText">
          {concept.example ? 'Lesson + playable example' : 'Read lesson'}
        </Text>
        <Icon name="chevronRight" size={16} color={c.accentText} />
      </View>
    </Card>
  );
}

export default function LearnScreen() {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const { scrollY, onScroll } = useScrollY();
  const largeTitle = useLargeTitleStyle(scrollY, 60);
  const songs = useSongs();
  const [category, setCategory] = useState<ConceptCategory | 'All'>('All');

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const s of songs) for (const id of new Set(s.concepts ?? [])) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [songs]);

  const fromSongs = useMemo(
    () =>
      [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => CONCEPT_BY_ID[id])
        .filter(Boolean)
        .slice(0, 8),
    [counts],
  );

  const list = category === 'All' ? CONCEPTS : CONCEPTS.filter((x) => x.category === category);

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={{ flex: 1 }}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: insets.top + Spacing.lg,
            paddingBottom: insets.bottom + 120,
          },
        ]}>
        <View>
          <Text variant="overline" color="accentText">
            Theory library
          </Text>
          <Animated.View style={largeTitle}>
            <Text variant="display" style={{ marginTop: 4 }}>
              Learn the “why”
            </Text>
          </Animated.View>
          <Text variant="body" color="textSecondary" style={{ marginTop: Spacing.sm }}>
            {CONCEPTS.length} bite-sized lessons on the progressions, voicings and licks pianists use – each with an example you can play.
          </Text>
        </View>

        {fromSongs.length > 0 ? (
          <View>
            <SectionHeader title="Heard in your songs" />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: Spacing.sm,
                paddingRight: Spacing.lg,
              }}>
              {fromSongs.map((concept) => (
                <Card
                  key={concept.id}
                  onPress={() => router.push(`/concept/${concept.id}`)}
                  style={[
                    styles.pinned,
                    {
                      backgroundColor: c.accentSoft,
                      borderColor: 'transparent',
                    },
                  ]}>
                  <Icon name="sparkles" size={18} color={c.accentText} />
                  <Text variant="headline" numberOfLines={2} style={{ color: c.accentText }}>
                    {concept.title}
                  </Text>
                  <Text variant="caption" color="textSecondary">
                    {counts.get(concept.id)} song
                    {(counts.get(concept.id) ?? 0) > 1 ? 's' : ''}
                  </Text>
                </Card>
              ))}
            </ScrollView>
          </View>
        ) : (
          <Card style={[styles.tip, { backgroundColor: c.surfaceAlt, borderColor: 'transparent' }]}>
            <Icon name="bulb" size={20} color={c.warning} />
            <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
              Transcribe a song and the concepts it uses will appear here, linked to the exact moments you can hear them.
            </Text>
          </Card>
        )}

        <View style={{ gap: Spacing.md }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: Spacing.sm }}>
            {(['All', ...CONCEPT_CATEGORIES] as const).map((cat) => (
              <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} small />
            ))}
          </ScrollView>
          {list.map((concept) => (
            <ConceptCard key={concept.id} concept={concept} count={counts.get(concept.id) ?? 0} />
          ))}
        </View>
      </Animated.ScrollView>
      <CollapsingHeader title="Learn" scrollY={scrollY} collapseAt={60} />
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.xxl,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  more: { flexDirection: 'row', alignItems: 'center', gap: 2, marginTop: 4 },
  pinned: { width: 150, minHeight: 120, gap: 6, borderRadius: Radius.lg },
  tip: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
});
