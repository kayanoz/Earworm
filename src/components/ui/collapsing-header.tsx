import { StyleSheet, View } from 'react-native';
import Animated, { Extrapolation, interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Text } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';

export const COMPACT_BAR_HEIGHT = 48;

/** Scroll position (UI thread) + handler for an Animated.ScrollView / Animated.FlatList. */
export function useScrollY() {
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.set(e.contentOffset.y);
  });
  return { scrollY, onScroll };
}

/**
 * Large-title pattern: the page's big title scrolls away while a compact title
 * fades in and sticks under the status bar, so you always know where you are.
 * `collapseAt` = scroll offset at which the large title has passed under the bar.
 */
export function CollapsingHeader({ title, scrollY, collapseAt }: { title: string; scrollY: SharedValue<number>; collapseAt: number }) {
  const c = useColors();
  const { top } = useSafeAreaInsets();

  const barStyle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.get(), [collapseAt - 24, collapseAt], [0, 1], Extrapolation.CLAMP),
  }));
  const titleStyle = useAnimatedStyle(() => {
    const p = interpolate(scrollY.get(), [collapseAt - 12, collapseAt + 12], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: p,
      transform: [{ translateY: (1 - p) * 10 }, { scale: 0.94 + p * 0.06 }],
    };
  });

  return (
    <View pointerEvents="none" style={[styles.root, { height: top + COMPACT_BAR_HEIGHT }]}>
      {/* Status bar strip is always solid so content never collides with the clock. */}
      <View style={[styles.status, { height: top, backgroundColor: c.background }]} />
      <Animated.View style={[styles.bar, { top, backgroundColor: c.background, borderBottomColor: c.border }, barStyle]} />
      <Animated.View style={[styles.titleWrap, { top }, titleStyle]}>
        <Text variant="headline" numberOfLines={1}>
          {title}
        </Text>
      </Animated.View>
    </View>
  );
}

/** Fade + gentle shrink for the large title as it scrolls under the compact bar. */
export function useLargeTitleStyle(scrollY: SharedValue<number>, collapseAt: number) {
  return useAnimatedStyle(() => {
    // Never start fading before the page has scrolled at all (short headers collapse early).
    const start = Math.max(0, collapseAt - 40);
    const p = interpolate(scrollY.get(), [start, Math.max(start + 1, collapseAt)], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: 1 - p * 0.9,
      transform: [{ scale: 1 - p * 0.06 }],
      transformOrigin: 'left center',
    };
  });
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0 },
  status: { position: 'absolute', top: 0, left: 0, right: 0 },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: COMPACT_BAR_HEIGHT,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleWrap: {
    position: 'absolute',
    left: Spacing.lg,
    right: Spacing.lg,
    height: COMPACT_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
