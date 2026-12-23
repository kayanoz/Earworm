'use client';

import { useRouter } from 'next/navigation';
import { useMemo, useState, type CSSProperties } from 'react';

import { Icon } from '@/components/icon';
import { CollapsingHeader, useLargeTitleStyle, useScrollY } from '@/components/ui/collapsing-header';
import { Badge, Card, Chip, SectionHeader } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { MaxContentWidth, Radius, Spacing } from '@/constants/theme';
import { CONCEPT_BY_ID, CONCEPT_CATEGORIES, CONCEPTS, type Concept, type ConceptCategory } from '@/lib/music/concepts';
import { useSongs } from '@/store/library';

const LEVEL_TONE = {
  Beginner: 'success',
  Intermediate: 'accent',
  Advanced: 'coral',
} as const;

const column: CSSProperties = { display: 'flex', flexDirection: 'column' };

const conceptHref = (id: string) => `/concept?id=${encodeURIComponent(id)}`;

function ConceptCard({ concept, count }: { concept: Concept; count: number }) {
  const router = useRouter();
  return (
    <Card
      onPress={() => router.push(conceptHref(concept.id))}
      accessibilityLabel={`${concept.title}. ${concept.summary}`}
      style={{ ...column, gap: 6, width: '100%', textAlign: 'left' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm }}>
        <Badge label={concept.level} tone={LEVEL_TONE[concept.level]} />
        {count > 0 ? (
          <Text variant="caption" color="accentText">
            In {count} of your songs
          </Text>
        ) : null}
      </div>
      <Text variant="headline">{concept.title}</Text>
      <Text variant="callout" color="textSecondary" numberOfLines={2}>
        {concept.summary}
      </Text>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginTop: 4 }}>
        <Text variant="label" color="accentText">
          {concept.example ? 'Lesson + playable example' : 'Read lesson'}
        </Text>
        <Icon name="chevronRight" size={16} color="var(--accentText)" />
      </div>
    </Card>
  );
}

export default function LearnScreen() {
  const router = useRouter();
  const { scrollY } = useScrollY();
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
    <div style={{ minHeight: '100dvh', background: 'var(--background)' }}>
      <main
        style={{
          ...column,
          gap: Spacing.xxl,
          width: '100%',
          maxWidth: MaxContentWidth,
          margin: '0 auto',
          padding: `calc(env(safe-area-inset-top) + ${Spacing.lg}px) ${Spacing.lg}px calc(env(safe-area-inset-bottom) + 120px)`,
        }}>
        <div>
          <Text variant="overline" color="accentText">
            Theory library
          </Text>
          <div style={largeTitle}>
            <Text variant="display" as="h1" style={{ marginTop: 4 }}>
              Learn the “why”
            </Text>
          </div>
          <Text variant="body" color="textSecondary" style={{ marginTop: Spacing.sm }}>
            {CONCEPTS.length} bite-sized lessons on the progressions, voicings and licks pianists use – each with an example you can play.
          </Text>
        </div>

        {fromSongs.length > 0 ? (
          <section>
            <SectionHeader title="Heard in your songs" />
            <div
              className="ew-scroll-x"
              style={{
                display: 'flex',
                gap: Spacing.sm,
                margin: `0 -${Spacing.lg}px`,
                padding: `0 ${Spacing.lg}px`,
                scrollSnapType: 'x proximity',
                scrollPaddingLeft: Spacing.lg,
              }}>
              {fromSongs.map((concept) => {
                const n = counts.get(concept.id) ?? 0;
                return (
                  <Card
                    key={concept.id}
                    onPress={() => router.push(conceptHref(concept.id))}
                    accessibilityLabel={`${concept.title}, ${n} song${n > 1 ? 's' : ''}`}
                    style={{
                      ...column,
                      flex: '0 0 150px',
                      width: 150,
                      minHeight: 120,
                      gap: 6,
                      borderRadius: Radius.lg,
                      background: 'var(--accentSoft)',
                      borderColor: 'transparent',
                      textAlign: 'left',
                      scrollSnapAlign: 'start',
                    }}>
                    <Icon name="sparkles" size={18} color="var(--accentText)" />
                    <Text variant="headline" color="accentText" numberOfLines={2}>
                      {concept.title}
                    </Text>
                    <Text variant="caption" color="textSecondary">
                      {n} song
                      {n > 1 ? 's' : ''}
                    </Text>
                  </Card>
                );
              })}
            </div>
          </section>
        ) : (
          <Card style={{ display: 'flex', alignItems: 'center', gap: Spacing.md, background: 'var(--surfaceAlt)', borderColor: 'transparent' }}>
            <Icon name="bulb" size={20} color="var(--warning)" />
            <Text variant="callout" color="textSecondary" style={{ flex: 1 }}>
              Transcribe a song and the concepts it uses will appear here, linked to the exact moments you can hear them.
            </Text>
          </Card>
        )}

        <section style={{ ...column, gap: Spacing.md }}>
          <div
            className="ew-scroll-x"
            role="group"
            aria-label="Categories"
            style={{ display: 'flex', gap: Spacing.sm, margin: `0 -${Spacing.lg}px`, padding: `0 ${Spacing.lg}px` }}>
            {(['All', ...CONCEPT_CATEGORIES] as const).map((cat) => (
              <Chip key={cat} label={cat} selected={category === cat} onPress={() => setCategory(cat)} small />
            ))}
          </div>
          {list.map((concept) => (
            <ConceptCard key={concept.id} concept={concept} count={counts.get(concept.id) ?? 0} />
          ))}
        </section>
      </main>
      <CollapsingHeader title="Learn" scrollY={scrollY} collapseAt={60} />
    </div>
  );
}
