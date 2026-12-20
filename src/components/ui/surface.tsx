import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useColors, useIsDark } from '@/hooks/use-theme';

export function Card({
  children,
  style,
  onPress,
  padded = true,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  padded?: boolean;
  accessibilityLabel?: string;
}) {
  const c = useColors();
  const dark = useIsDark();
  const base = [
    styles.card,
    {
      backgroundColor: c.surface,
      borderColor: c.border,
      shadowColor: c.shadow,
      shadowOpacity: dark ? 0 : 0.06,
    },
    padded && styles.padded,
    style,
  ];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { opacity: 0.8 }]}>
      {children}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  tone = 'accent',
  small,
}: {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  tone?: 'accent' | 'coral' | 'neutral';
  small?: boolean;
}) {
  const c = useColors();
  const activeBg = tone === 'coral' ? c.coralSoft : tone === 'neutral' ? c.surfaceAlt : c.accentSoft;
  const activeFg = tone === 'coral' ? c.coral : tone === 'neutral' ? c.text : c.accentText;
  const content = (
    <>
      {icon ? <Icon name={icon} size={small ? 13 : 15} color={selected ? activeFg : c.textSecondary} /> : null}
      <Text variant={small ? 'caption' : 'label'} style={{ color: selected ? activeFg : c.textSecondary }} numberOfLines={1}>
        {label}
      </Text>
    </>
  );
  const style = [
    styles.chip,
    small && styles.chipSmall,
    {
      backgroundColor: selected ? activeBg : 'transparent',
      borderColor: selected ? 'transparent' : c.border,
    },
  ];
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}>
      {content}
    </Pressable>
  );
}

export function Badge({
  label,
  tone = 'accent',
  preserveCase,
}: {
  label: string;
  tone?: 'accent' | 'coral' | 'success' | 'warning' | 'danger' | 'neutral';
  /** Keep the label's case (e.g. Roman numerals, where case marks major/minor). */
  preserveCase?: boolean;
}) {
  const c = useColors();
  const map = {
    accent: [c.accentSoft, c.accentText],
    coral: [c.coralSoft, c.coral],
    success: [c.successSoft, c.success],
    warning: [c.warningSoft, c.warning],
    danger: [c.dangerSoft, c.danger],
    neutral: [c.surfaceAlt, c.textSecondary],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text variant="overline" style={[{ color: fg, letterSpacing: 0.6 }, preserveCase && { textTransform: 'none', fontSize: 12 }]}>
        {label}
      </Text>
    </View>
  );
}

export function SectionHeader({ title, action, onAction }: { title: string; action?: string; onAction?: () => void }) {
  return (
    <View style={styles.sectionHeader}>
      <Text variant="overline" color="textSecondary">
        {title}
      </Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8} accessibilityRole="button">
          <Text variant="label" color="accentText">
            {action}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ProgressBar({ value, height = 6, style }: { value: number; height?: number; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return (
    <View
      style={[
        {
          height,
          borderRadius: height / 2,
          backgroundColor: c.surfaceAlt,
          overflow: 'hidden',
        },
        style,
      ]}>
      <View
        style={{
          width: `${Math.max(2, Math.min(100, value * 100))}%`,
          height: '100%',
          borderRadius: height / 2,
          backgroundColor: c.accent,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 16,
    elevation: 0,
  },
  padded: { padding: Spacing.lg },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 34,
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  chipSmall: { height: 28, paddingHorizontal: 10 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
    alignSelf: 'flex-start',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
});
