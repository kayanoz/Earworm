import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Icon, type IconName } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { Brand, Radius, Spacing } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';
import { settingsStore } from '@/store/settings';

/** `glass`: white-on-translucent, for buttons placed on the brand gradient. */
type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'glass';
type Size = 'sm' | 'md' | 'lg';

interface Props {
  title?: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  icon?: IconName;
  iconRight?: IconName;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  children?: ReactNode;
  fullWidth?: boolean;
}

export function haptic(kind: 'light' | 'medium' | 'success' | 'selection' = 'light') {
  if (!settingsStore.get().haptics || process.env.EXPO_OS === 'web') return;
  if (kind === 'success') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  else if (kind === 'selection') void Haptics.selectionAsync();
  else void Haptics.impactAsync(kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
}

const HEIGHT: Record<Size, number> = { sm: 36, md: 46, lg: 54 };

export function Button({ title, onPress, variant = 'primary', size = 'md', icon, iconRight, disabled, loading, style, accessibilityLabel, fullWidth }: Props) {
  const c = useColors();
  const fg = variant === 'primary' || variant === 'glass' ? '#FFFFFF' : variant === 'danger' ? c.danger : variant === 'secondary' ? c.accentText : c.text;
  const iconSize = size === 'sm' ? 16 : 19;
  const content = (
    <View style={styles.row}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={iconSize} color={fg} /> : null}
      {title ? (
        <Text variant={size === 'sm' ? 'label' : 'headline'} style={{ color: fg }} numberOfLines={1}>
          {title}
        </Text>
      ) : null}
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} color={fg} /> : null}
    </View>
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={() => {
        haptic(variant === 'primary' ? 'medium' : 'light');
        onPress?.();
      }}
      style={({ pressed }) => [
        { height: HEIGHT[size], borderRadius: Radius.pill, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
        fullWidth && { alignSelf: 'stretch' },
        style,
      ]}>
      {variant === 'primary' ? (
        <LinearGradient
          colors={Brand.gradient}
          start={{ x: 0, y: 0.2 }}
          end={{ x: 1, y: 0.8 }}
          style={[styles.fill, { paddingHorizontal: size === 'sm' ? Spacing.md : Spacing.xl }]}>
          {content}
        </LinearGradient>
      ) : (
        <View
          style={[
            styles.fill,
            { paddingHorizontal: size === 'sm' ? Spacing.md : Spacing.xl },
            variant === 'secondary' && { backgroundColor: c.accentSoft },
            variant === 'danger' && { backgroundColor: c.dangerSoft },
            variant === 'ghost' && { borderWidth: StyleSheet.hairlineWidth * 2, borderColor: c.border },
            variant === 'glass' && { backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' },
          ]}>
          {content}
        </View>
      )}
    </Pressable>
  );
}

interface IconButtonProps {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
  tone?: 'plain' | 'soft' | 'accent';
  color?: string;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function IconButton({ icon, onPress, label, size = 44, tone = 'plain', color, disabled, style }: IconButtonProps) {
  const c = useColors();
  const bg = tone === 'soft' ? c.surfaceAlt : tone === 'accent' ? c.accent : 'transparent';
  const fg = color ?? (tone === 'accent' ? c.onAccent : c.text);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      disabled={disabled}
      onPress={() => {
        haptic('light');
        onPress?.();
      }}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg, opacity: disabled ? 0.35 : pressed ? 0.6 : 1 },
        style,
      ]}>
      <Icon name={icon} size={Math.round(size * 0.48)} color={fg} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, borderRadius: Radius.pill, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
});
