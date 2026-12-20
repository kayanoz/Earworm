import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, type ScrollViewInstance, Switch, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Logo } from '@/components/brand/logo';
import { MiniKeyboard } from '@/components/piano/mini-keyboard';
import { Button, haptic } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Badge, Card, Chip } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useColors, useIsDark } from '@/hooks/use-theme';
import { requestPermission, syncPracticeReminder } from '@/services/notifications';
import { settingsStore, useSettings } from '@/store/settings';

const PROGRESSION = [
  { name: 'Dm9', numeral: 'ii9', notes: [38, 53, 57, 60, 64] },
  { name: 'G13', numeral: 'V13', notes: [43, 53, 57, 59, 64] },
  { name: 'Cmaj9', numeral: 'Imaj9', notes: [36, 52, 55, 59, 62] },
];

function KeysIllustration() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((x) => (x + 1) % PROGRESSION.length), 1300);
    return () => clearInterval(t);
  }, []);
  const c = useColors();
  return (
    <View style={{ width: '100%', gap: Spacing.lg, alignItems: 'center' }}>
      <Logo size={92} />
      <Card style={{ width: '100%', gap: Spacing.md }}>
        <View style={styles.rowBetween}>
          <Text variant="display" style={{ color: c.accentText }}>
            {PROGRESSION[i].name}
          </Text>
          <Badge label={PROGRESSION[i].numeral} preserveCase />
        </View>
        <MiniKeyboard notes={PROGRESSION[i].notes} height={70} playable={false} minSpan={30} />
      </Card>
    </View>
  );
}

function UploadIllustration() {
  const c = useColors();
  const bars = [0.3, 0.6, 0.9, 0.5, 0.75, 1, 0.45, 0.8, 0.35, 0.65, 0.95, 0.5, 0.7, 0.4];
  return (
    <Card style={{ width: '100%', gap: Spacing.lg }}>
      <View style={styles.wave}>
        {bars.map((b, k) => (
          <View key={k} style={{ flex: 1, height: 70 * b, borderRadius: 3, backgroundColor: c.accentSoft }} />
        ))}
      </View>
      <View style={{ alignItems: 'center' }}>
        <Icon name="chevronDown" color={c.accent} size={26} />
      </View>
      <View style={styles.rollMini}>
        {[
          [0.1, 0.55, 0.35, c.leftHand],
          [0.25, 0.2, 0.5, c.rightHand],
          [0.42, 0.4, 0.3, c.rightHand],
          [0.6, 0.1, 0.45, c.leftHand],
          [0.75, 0.3, 0.6, c.rightHand],
        ].map(([x, top, h, color], k) => (
          <View
            key={k}
            style={{
              position: 'absolute',
              left: `${(x as number) * 100}%`,
              top: `${(top as number) * 100}%`,
              height: `${(h as number) * 100}%`,
              width: 18,
              borderRadius: 6,
              backgroundColor: color as string,
            }}
          />
        ))}
      </View>
      <View style={styles.rowCenter}>
        <Icon name="checkCircle" color={c.success} size={18} />
        <Text variant="callout" color="textSecondary">
          Runs on your phone – your music never leaves it
        </Text>
      </View>
    </Card>
  );
}

function PracticeIllustration() {
  const c = useColors();
  return (
    <Card style={{ width: '100%', gap: Spacing.lg }}>
      <View style={styles.rowBetween}>
        <Text variant="headline">Speed</Text>
        <Text variant="label" color="accentText">
          Pitch stays the same
        </Text>
      </View>
      <View style={styles.chips}>
        {['50%', '70%', '85%', '100%'].map((s, k) => (
          <Chip key={s} label={s} selected={k === 1} />
        ))}
      </View>
      <View style={[styles.rowBetween, { marginTop: Spacing.sm }]}>
        <View style={styles.rowCenter}>
          <Icon name="loop" color={c.accent} size={20} />
          <Text variant="headline">Loop bars 9–10</Text>
        </View>
        <Badge label="On" tone="success" />
      </View>
      <View style={styles.rowBetween}>
        <View style={styles.rowCenter}>
          <Icon name="hand" color={c.coral} size={20} />
          <Text variant="headline">Mute right hand</Text>
        </View>
        <Badge label="Play along" tone="coral" />
      </View>
    </Card>
  );
}

function TheoryIllustration() {
  const c = useColors();
  return (
    <Card style={{ width: '100%', gap: Spacing.md }}>
      <Badge label="ii–V–I in C major" preserveCase />
      <Text variant="title">Dm9 → G13 → Cmaj9</Text>
      <Text variant="callout" color="textSecondary">
        The 7th of each chord falls a half step to become the 3rd of the next (C → B, F → E). That’s why this progression sounds so inevitable.
      </Text>
      <View style={[styles.rowCenter, { marginTop: 4 }]}>
        <Icon name="bulb" color={c.warning} size={18} />
        <Text variant="label" color="textSecondary">
          Loop it at 50% and play only the 3rds and 7ths.
        </Text>
      </View>
    </Card>
  );
}

function NotificationsPage() {
  const notify = useSettings((s) => s.notifyOnComplete);
  const reminder = useSettings((s) => s.practiceReminder);
  const c = useColors();
  const row = (icon: IconName, title: string, body: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={styles.notifRow}>
      <View style={[styles.notifIcon, { backgroundColor: c.accentSoft }]}>
        <Icon name={icon} color={c.accentText} size={20} />
      </View>
      <View style={{ flex: 1 }}>
        <Text variant="headline">{title}</Text>
        <Text variant="caption" color="textSecondary">
          {body}
        </Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: c.accent, false: c.border }} thumbColor="#FFFFFF" />
    </View>
  );
  return (
    <Card style={{ width: '100%', gap: Spacing.lg }}>
      {row('bell', 'Transcription finished', 'Long songs take a minute – we’ll ping you.', notify, (v) => settingsStore.set({ notifyOnComplete: v }))}
      {row('clock', 'Daily practice reminder', 'A gentle nudge at 7:00 PM. Change it anytime.', reminder, (v) => settingsStore.set({ practiceReminder: v }))}
    </Card>
  );
}

const PAGES = [
  {
    overline: 'Welcome to Earworm',
    title: 'Hear it. See it.\nUnderstand it.',
    body: 'Earworm transcribes the piano in your favourite songs and explains the music theory behind every chord, lick and run.',
    Illustration: KeysIllustration,
  },
  {
    overline: 'Step 1 · Upload',
    title: 'Any song,\nturned into notes',
    body: 'Pick an audio or video file, paste a link, or share one from any app. An on-device neural network listens and writes out the keys – piano-forward recordings give the cleanest results.',
    Illustration: UploadIllustration,
  },
  {
    overline: 'Step 2 · Practice',
    title: 'Slow it down.\nLoop it. Nail it.',
    body: 'Falling notes and a lit-up keyboard show exactly what to play. Slow down without changing pitch, loop tricky bars and mute a hand to play along.',
    Illustration: PracticeIllustration,
  },
  {
    overline: 'Step 3 · Learn',
    title: 'Your personal\ntheory teacher',
    body: 'Every song gets a breakdown: key, chords, Roman numerals, voicings and the licks pros use – with the “why” in plain language.',
    Illustration: TheoryIllustration,
  },
  {
    overline: 'Stay in the groove',
    title: 'Let Earworm\nkeep you posted',
    body: 'Get notified when a transcription is ready and keep a daily practice streak going.',
    Illustration: NotificationsPage,
  },
];

export default function Onboarding() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const c = useColors();
  const dark = useIsDark();
  const scroller = useRef<ScrollViewInstance>(null);
  const [page, setPage] = useState(0);
  const last = page === PAGES.length - 1;

  const finish = async () => {
    const s = settingsStore.get();
    if (s.notifyOnComplete || s.practiceReminder) {
      const granted = await requestPermission().catch(() => false);
      if (!granted) settingsStore.set({ practiceReminder: false });
      await syncPracticeReminder().catch(() => undefined);
    }
    haptic('success');
    settingsStore.set({ onboarded: true });
    router.replace('/');
  };

  const go = (p: number) => {
    scroller.current?.scrollTo({ x: p * width, animated: true });
    setPage(p);
  };

  return (
    <View style={[styles.root, { backgroundColor: c.background }]}>
      <LinearGradient colors={dark ? ['#0B2A2A', '#0A0D0F'] : ['#D5F2EE', '#F5F7F8']} style={[StyleSheet.absoluteFill, { height: '60%' }]} />
      <View style={[styles.top, { paddingTop: insets.top + Spacing.sm }]}>
        <Text variant="overline" style={{ color: Brand.tealBright }}>
          Earworm
        </Text>
        {!last ? (
          <Pressable onPress={() => go(PAGES.length - 1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Skip walkthrough">
            <Text variant="label" color="textSecondary">
              Skip
            </Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        ref={scroller}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setPage(Math.round(e.nativeEvent.contentOffset.x / width))}
        style={{ flex: 1 }}>
        {PAGES.map(({ overline, title, body, Illustration }, i) => (
          <ScrollView key={i} style={{ width }} contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
            <Animated.View entering={FadeIn.duration(400)} style={styles.illustration}>
              <Illustration />
            </Animated.View>
            <Animated.View entering={FadeInDown.delay(120).duration(400)}>
              <Text variant="overline" color="accentText">
                {overline}
              </Text>
              <Text variant="hero" style={{ marginTop: Spacing.sm }}>
                {title}
              </Text>
              <Text variant="body" color="textSecondary" style={{ marginTop: Spacing.md }}>
                {body}
              </Text>
            </Animated.View>
          </ScrollView>
        ))}
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.lg }]}>
        <View style={styles.dots} accessibilityLabel={`Page ${page + 1} of ${PAGES.length}`}>
          {PAGES.map((_, i) => (
            <View key={i} style={[styles.dot, { width: i === page ? 22 : 7, backgroundColor: i === page ? c.accent : c.border }]} />
          ))}
        </View>
        <Button
          title={last ? 'Get started' : 'Continue'}
          iconRight={last ? 'sparkles' : 'chevronRight'}
          size="lg"
          onPress={() => (last ? void finish() : go(page + 1))}
          style={{ minWidth: 170 }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.xl, paddingBottom: Spacing.sm },
  page: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, paddingBottom: Spacing.xl, gap: Spacing.xxl, flexGrow: 1, justifyContent: 'center' },
  illustration: { alignItems: 'center', justifyContent: 'center', minHeight: 260 },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: Spacing.xl, paddingTop: Spacing.md },
  dots: { flexDirection: 'row', gap: 6 },
  dot: { height: 7, borderRadius: 4 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  wave: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 70 },
  rollMini: { height: 110, borderRadius: Radius.md, overflow: 'hidden', position: 'relative' },
  chips: { flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' },
  notifRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  notifIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
});
