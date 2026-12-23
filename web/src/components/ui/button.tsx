'use client';

import { useState, type CSSProperties, type ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/ui/text';
import { Brand, Radius, Spacing } from '@/constants/theme';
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
  style?: CSSProperties;
  accessibilityLabel?: string;
  children?: ReactNode;
  fullWidth?: boolean;
  type?: 'button' | 'submit';
}

export const BRAND_GRADIENT = `linear-gradient(110deg, ${Brand.gradient.join(', ')})`;

/** Light vibration feedback (Android Chrome; a no-op on iOS Safari). Respects Settings → Haptics. */
export function haptic(kind: 'light' | 'medium' | 'success' | 'selection' = 'light') {
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
  if (!settingsStore.get().haptics) return;
  try {
    navigator.vibrate(kind === 'success' ? [12, 60, 18] : kind === 'medium' ? 14 : kind === 'selection' ? 6 : 8);
  } catch {
    // ignore
  }
}

/** Small CSS spinner (ActivityIndicator equivalent). */
export function Spinner({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <span
      role="progressbar"
      aria-label="Loading"
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `${Math.max(2, Math.round(size / 8))}px solid ${color}`,
        borderRightColor: 'transparent',
        display: 'inline-block',
        flexShrink: 0,
        animation: 'ew-spin 0.8s linear infinite',
        opacity: 0.9,
      }}
    />
  );
}

const HEIGHT: Record<Size, number> = { sm: 36, md: 46, lg: 54 };

/** Shared pressed-state helper: pointer down → pressed until up/leave/cancel. */
export function usePressed() {
  const [pressed, setPressed] = useState(false);
  const handlers = {
    onPointerDown: () => setPressed(true),
    onPointerUp: () => setPressed(false),
    onPointerLeave: () => setPressed(false),
    onPointerCancel: () => setPressed(false),
  };
  return [pressed, handlers] as const;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconRight,
  disabled,
  loading,
  style,
  accessibilityLabel,
  fullWidth,
  children,
  type = 'button',
}: Props) {
  const [pressed, pressHandlers] = usePressed();
  const fg =
    variant === 'primary' || variant === 'glass'
      ? '#FFFFFF'
      : variant === 'danger'
        ? 'var(--danger)'
        : variant === 'secondary'
          ? 'var(--accentText)'
          : 'var(--text)';
  const iconSize = size === 'sm' ? 16 : 19;
  const surface: CSSProperties =
    variant === 'primary'
      ? { background: BRAND_GRADIENT }
      : variant === 'secondary'
        ? { background: 'var(--accentSoft)' }
        : variant === 'danger'
          ? { background: 'var(--dangerSoft)' }
          : variant === 'ghost'
            ? { background: 'transparent', boxShadow: 'inset 0 0 0 1px var(--border)' }
            : { background: 'rgba(255,255,255,0.18)', boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.35)' };
  const isDisabled = !!disabled || !!loading;
  return (
    <button
      type={type}
      aria-label={accessibilityLabel ?? title}
      aria-busy={loading || undefined}
      disabled={isDisabled}
      {...pressHandlers}
      onClick={() => {
        haptic(variant === 'primary' ? 'medium' : 'light');
        onPress?.();
      }}
      style={{
        height: HEIGHT[size],
        minWidth: HEIGHT[size],
        borderRadius: Radius.pill,
        padding: `0 ${size === 'sm' ? Spacing.md : Spacing.xl}px`,
        display: fullWidth ? 'flex' : 'inline-flex',
        width: fullWidth ? '100%' : undefined,
        alignItems: 'center',
        justifyContent: 'center',
        gap: Spacing.sm,
        color: fg,
        opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        transform: pressed && !isDisabled ? 'scale(0.98)' : undefined,
        transition: 'transform 0.12s ease, opacity 0.12s ease',
        cursor: isDisabled ? 'default' : 'pointer',
        flexShrink: 0,
        ...surface,
        ...style,
      }}
    >
      {loading ? <Spinner size={18} color={fg} /> : icon ? <Icon name={icon} size={iconSize} color={fg} /> : null}
      {title ? (
        <Text variant={size === 'sm' ? 'label' : 'headline'} numberOfLines={1} style={{ color: fg }}>
          {title}
        </Text>
      ) : null}
      {children}
      {iconRight && !loading ? <Icon name={iconRight} size={iconSize} color={fg} /> : null}
    </button>
  );
}

interface IconButtonProps {
  icon: IconName;
  onPress?: () => void;
  label: string;
  size?: number;
  tone?: 'plain' | 'soft' | 'accent';
  /** Any CSS colour (e.g. 'var(--coral)'). */
  color?: string;
  disabled?: boolean;
  style?: CSSProperties;
}

export function IconButton({ icon, onPress, label, size = 44, tone = 'plain', color, disabled, style }: IconButtonProps) {
  const [pressed, pressHandlers] = usePressed();
  const bg = tone === 'soft' ? 'var(--surfaceAlt)' : tone === 'accent' ? 'var(--accent)' : 'transparent';
  const fg = color ?? (tone === 'accent' ? 'var(--onAccent)' : 'var(--text)');
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      {...pressHandlers}
      onClick={(e) => {
        e.stopPropagation();
        haptic('light');
        onPress?.();
      }}
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        background: bg,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        opacity: disabled ? 0.35 : pressed ? 0.6 : 1,
        transition: 'opacity 0.12s ease',
        ...style,
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.48)} color={fg} />
    </button>
  );
}
