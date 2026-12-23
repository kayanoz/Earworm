'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';

import { Icon } from '@/components/icon';
import { MiniKeyboard, playSteps } from '@/components/piano/mini-keyboard';
import { Button, IconButton } from '@/components/ui/button';
import { Badge, Card, Chip, SectionHeader } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { CONCEPT_BY_ID } from '@/lib/music/concepts';
import { synth } from '@/services/synth';
import { useSongs } from '@/store/library';

const LEVEL_TONE = { Beginner: 'success', Intermediate: 'accent', Advanced: 'coral' } as const;

const column: CSSProperties = { display: 'flex', flexDirection: 'column' };
const rowBetween: CSSProperties = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: Spacing.sm };
const rowCenter: CSSProperties = { display: 'flex', alignItems: 'center', gap: Spacing.md };

function useBack() {
  const router = useRouter();
  return () => {
    if (window.history.length > 1) router.back();
    else router.replace('/learn');
  };
}

function ConceptScreen() {
  const id = useSearchParams().get('id') ?? '';
  const concept = CONCEPT_BY_ID[id];
  const router = useRouter();
  const back = useBack();
  const songs = useSongs();
  const [step, setStep] = useState(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const inSongs = songs.filter((s) => s.status === 'ready' && s.concepts?.includes(id));

  // Reset when navigating between lessons; stop pending step highlights and sound on leave.
  useEffect(() => {
    setStep(0);
  }, [id]);
  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      synth.stopAll();
    },
    [],
  );

  if (!concept) {
    return (
      <div style={{ ...column, minHeight: '100dvh', alignItems: 'center', justifyContent: 'center', gap: Spacing.md, padding: Spacing.lg }}>
        <Text variant="headline">Lesson not found</Text>
        <Button title="Back" variant="ghost" onPress={back} />
      </div>
    );
  }

  const ex = concept.example;
  const current = ex?.steps[Math.min(step, (ex?.steps.length ?? 1) - 1)];

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--background)' }}>
      <header
        style={{
          ...rowBetween,
          position: 'sticky',
          top: 0,
          zIndex: 10,
          padding: `calc(env(safe-area-inset-top) + ${Spacing.xs}px) ${Spacing.sm}px ${Spacing.xs}px`,
          background: 'color-mix(in srgb, var(--background) 88%, transparent)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}>
        <IconButton icon="back" label="Back" onPress={back} />
        <Text variant="label" color="textSecondary">
          {concept.category}
        </Text>
        <div style={{ width: 44 }} />
      </header>
      <main
        className="ew-fade-in"
        style={{
          ...column,
          gap: Spacing.xxl,
          width: '100%',
          maxWidth: MaxContentWidth,
          margin: '0 auto',
          padding: `${Spacing.sm}px ${Spacing.lg}px calc(env(safe-area-inset-bottom) + ${Spacing.huge}px)`,
        }}>
        <div style={{ ...column, gap: Spacing.sm, alignItems: 'flex-start' }}>
          <Badge label={concept.level} tone={LEVEL_TONE[concept.level]} />
          <Text variant="display" as="h1">
            {concept.title}
          </Text>
          <Text variant="body" color="textSecondary">
            {concept.summary}
          </Text>
        </div>

        {ex && current ? (
          <Card style={{ ...column, gap: Spacing.md }}>
            <div style={rowBetween}>
              <Text variant="overline" color="textSecondary">
                {ex.label}
              </Text>
              <Text variant="caption" color="textTertiary">
                Tap keys to hear them
              </Text>
            </div>
            <Text variant="title" color="accentText">
              {current.name}
            </Text>
            <MiniKeyboard notes={current.notes} height={86} minSpan={ex.arpeggiate ? 20 : 26} />
            <div className="ew-scroll-x" style={{ display: 'flex', gap: Spacing.sm, margin: `0 -${Spacing.lg}px`, padding: `0 ${Spacing.lg}px` }}>
              {ex.steps.map((s, i) => (
                <Chip
                  key={`${s.name}-${i}`}
                  label={s.name}
                  small
                  selected={i === step}
                  onPress={() => {
                    void synth.resume();
                    setStep(i);
                    s.notes.forEach((m, j) => synth.playNow(m, 1.1, 0.7, j * (ex.arpeggiate ? 0.15 : 0.012)));
                  }}
                />
              ))}
            </div>
            <Button
              title="Play example"
              icon="play"
              variant="secondary"
              onPress={() => {
                void synth.resume();
                timers.current.forEach(clearTimeout);
                const gap = ex.arpeggiate ? 0.22 : 0.95;
                playSteps(
                  ex.steps.map((s) => s.notes),
                  { arpeggiate: ex.arpeggiate },
                );
                timers.current = ex.steps.map((_, i) => setTimeout(() => setStep(i), i * gap * 1000));
              }}
            />
          </Card>
        ) : null}

        <div style={{ ...column, gap: Spacing.md }}>
          {concept.body.map((p, i) => (
            <Text key={i} variant="body" as="p" style={{ lineHeight: '24px' }}>
              {p}
            </Text>
          ))}
        </div>

        <Card style={{ ...column, gap: Spacing.md, background: 'var(--accentSoft)', borderColor: 'transparent' }}>
          <div style={rowCenter}>
            <Icon name="piano" size={20} color="var(--accentText)" />
            <Text variant="headline" color="accentText" as="h2">
              How to practise it
            </Text>
          </div>
          {concept.practice.map((p, i) => (
            <div key={i} style={{ display: 'flex', gap: Spacing.md, alignItems: 'flex-start' }}>
              <div
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  flexShrink: 0,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginTop: 1,
                  background: 'var(--accent)',
                }}>
                <Text variant="label" style={{ color: '#FFF' }}>
                  {i + 1}
                </Text>
              </div>
              <Text variant="callout" style={{ flex: 1 }}>
                {p}
              </Text>
            </div>
          ))}
        </Card>

        {inSongs.length > 0 ? (
          <section>
            <SectionHeader title="Hear it in your library" />
            <div style={{ ...column, gap: Spacing.sm }}>
              {inSongs.map((s) => (
                <Card
                  key={s.id}
                  onPress={() => router.push(`/song?id=${encodeURIComponent(s.id)}&concept=${encodeURIComponent(concept.id)}&tab=theory`)}
                  accessibilityLabel={`${s.title}${s.keyName ? `, ${s.keyName}` : ''}`}
                  style={{ ...rowCenter, width: '100%', textAlign: 'left' }}>
                  <Icon name="music" size={20} color="var(--accentText)" />
                  <div style={{ ...column, flex: 1, minWidth: 0 }}>
                    <Text variant="headline" numberOfLines={1}>
                      {s.title}
                    </Text>
                    <Text variant="caption" color="textSecondary">
                      {s.keyName}
                    </Text>
                  </div>
                  <Icon name="chevronRight" size={18} color="var(--textTertiary)" />
                </Card>
              ))}
            </div>
          </section>
        ) : null}
      </main>
    </div>
  );
}

export default function ConceptPage() {
  return (
    <Suspense fallback={null}>
      <ConceptScreen />
    </Suspense>
  );
}
