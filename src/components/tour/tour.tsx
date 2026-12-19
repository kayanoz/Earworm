import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BackHandler, Pressable, StyleSheet, useWindowDimensions, View, type HostInstance as RNView } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button, haptic } from '@/components/ui/button';
import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { markTourSeen } from '@/store/settings';

export interface TourStep {
  /** Registered TourTarget id; omit for a centred card. */
  target?: string;
  title: string;
  body: string;
  icon?: IconName;
}

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface TourContextValue {
  register: (id: string, ref: RNView | null) => void;
  start: (tourId: string, steps: TourStep[]) => void;
  active: boolean;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used inside <TourProvider>');
  return ctx;
}

/** Wrap any element to make it addressable by tour steps. */
export function TourTarget({ id, children, style }: { id: string; children: ReactNode; style?: object }) {
  const { register } = useTour();
  return (
    <View ref={(r) => register(id, r)} collapsable={false} style={style}>
      {children}
    </View>
  );
}

export function TourProvider({ children }: { children: ReactNode }) {
  const targets = useRef(new Map<string, RNView>());
  const [tour, setTour] = useState<{ id: string; steps: TourStep[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [measured, setMeasured] = useState<{ key: string; rect: Rect } | null>(null);

  const register = useCallback((id: string, ref: RNView | null) => {
    if (ref) targets.current.set(id, ref);
    else targets.current.delete(id);
  }, []);

  const start = useCallback((id: string, steps: TourStep[]) => {
    setIndex(0);
    setMeasured(null);
    setTour({ id, steps });
  }, []);

  const finish = useCallback(() => {
    if (tour) markTourSeen(tour.id);
    setTour(null);
  }, [tour]);

  const step = tour?.steps[index];
  const stepKey = tour ? `${tour.id}:${index}` : '';
  const rect = measured && measured.key === stepKey ? measured.rect : null;

  // Measure the current target whenever the step changes.
  useEffect(() => {
    if (!step?.target) return;
    const ref = targets.current.get(step.target);
    if (!ref) return;
    const measure = () =>
      ref.measureInWindow((x, y, w, h) => {
        if (w > 0 && h > 0) setMeasured({ key: stepKey, rect: { x, y, w, h } });
      });
    const t = setTimeout(measure, 60);
    return () => clearTimeout(t);
  }, [step, stepKey]);

  useEffect(() => {
    if (!tour) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      finish();
      return true;
    });
    return () => sub.remove();
  }, [tour, finish]);

  const value = useMemo(() => ({ register, start, active: !!tour }), [register, start, tour]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {tour && step ? (
        <TourOverlay
          key={index}
          step={step}
          rect={rect}
          index={index}
          count={tour.steps.length}
          onNext={() => {
            haptic('selection');
            if (index + 1 >= tour.steps.length) finish();
            else setIndex(index + 1);
          }}
          onBack={() => setIndex(Math.max(0, index - 1))}
          onSkip={finish}
        />
      ) : null}
    </TourContext.Provider>
  );
}

function TourOverlay({
  step,
  rect,
  index,
  count,
  onNext,
  onBack,
  onSkip,
}: {
  step: TourStep;
  rect: Rect | null;
  index: number;
  count: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pad = 8;
  const hole = rect ? { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 } : null;
  const dim = c.overlay;

  // Place the card below the target if there is room, otherwise above.
  const cardH = 210;
  let cardTop = height / 2 - cardH / 2;
  if (hole) {
    const below = hole.y + hole.h + 14;
    const above = hole.y - cardH - 14;
    cardTop = below + cardH < height - insets.bottom - 8 ? below : Math.max(insets.top + 8, above);
  }
  const last = index + 1 >= count;

  return (
    <Animated.View entering={FadeIn.duration(180)} exiting={FadeOut.duration(150)} style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {hole ? (
        <>
          <View style={[styles.dim, { backgroundColor: dim, top: 0, left: 0, right: 0, height: Math.max(0, hole.y) }]} />
          <View style={[styles.dim, { backgroundColor: dim, top: hole.y + hole.h, left: 0, right: 0, bottom: 0 }]} />
          <View style={[styles.dim, { backgroundColor: dim, top: hole.y, left: 0, width: Math.max(0, hole.x), height: hole.h }]} />
          <View style={[styles.dim, { backgroundColor: dim, top: hole.y, left: hole.x + hole.w, right: 0, height: hole.h }]} />
          <View pointerEvents="none" style={[styles.ring, { left: hole.x, top: hole.y, width: hole.w, height: hole.h, borderColor: c.accent }]} />
        </>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: dim }]} />
      )}
      <View
        style={[
          styles.card,
          { top: cardTop, left: Spacing.lg, width: Math.min(width - Spacing.lg * 2, 420), backgroundColor: c.elevated, borderColor: c.border },
        ]}
        accessibilityViewIsModal
        accessibilityLiveRegion="polite">
        <View style={styles.cardHeader}>
          <View style={[styles.iconWrap, { backgroundColor: c.accentSoft }]}>
            <Icon name={step.icon ?? 'tips'} size={18} color={c.accentText} />
          </View>
          <Text variant="overline" color="textTertiary" style={{ flex: 1 }}>
            Tip {index + 1} of {count}
          </Text>
          <Pressable onPress={onSkip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip tour">
            <Text variant="label" color="textSecondary">
              Skip
            </Text>
          </Pressable>
        </View>
        <Text variant="headline" style={{ marginTop: Spacing.sm }}>
          {step.title}
        </Text>
        <Text variant="callout" color="textSecondary" style={{ marginTop: 4 }}>
          {step.body}
        </Text>
        <View style={styles.footer}>
          <View style={styles.dots}>
            {Array.from({ length: count }).map((_, i) => (
              <View key={i} style={[styles.dot, { backgroundColor: i === index ? c.accent : c.border, width: i === index ? 16 : 6 }]} />
            ))}
          </View>
          {index > 0 ? <Button title="Back" variant="ghost" size="sm" onPress={onBack} /> : null}
          <Button title={last ? 'Got it' : 'Next'} size="sm" onPress={onNext} iconRight={last ? undefined : 'chevronRight'} />
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dim: { position: 'absolute' },
  ring: { position: 'absolute', borderWidth: 2, borderRadius: Radius.md },
  card: {
    position: 'absolute',
    borderRadius: Radius.xl,
    padding: Spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  iconWrap: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.lg },
  dots: { flexDirection: 'row', gap: 4, flex: 1 },
  dot: { height: 6, borderRadius: 3 },
});
