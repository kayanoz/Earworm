'use client';

import type { CSSProperties, ReactNode } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { usePressed } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
import { useIsDark } from '@/hooks/use-theme';

export function Card({
  children,
  style,
  onPress,
  padded = true,
  accessibilityLabel,
  className,
}: {
  children: ReactNode;
  style?: CSSProperties;
  onPress?: () => void;
  padded?: boolean;
  accessibilityLabel?: string;
  className?: string;
}) {
  const dark = useIsDark();
  const [pressed, handlers] = usePressed();
  const base: CSSProperties = {
    display: 'block',
    width: onPress ? '100%' : undefined,
    textAlign: 'left',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: Radius.lg,
    boxShadow: dark ? 'none' : '0 6px 16px rgba(11, 34, 38, 0.06)',
    padding: padded ? Spacing.lg : 0,
    position: 'relative',
  };
  if (!onPress)
    return (
      <div className={className} style={{ ...base, ...style }}>
        {children}
      </div>
    );
  return (
    <button
      type="button"
      className={className}
      aria-label={accessibilityLabel}
      onClick={onPress}
      {...handlers}
      style={{ ...base, opacity: pressed ? 0.8 : 1, transition: 'opacity 0.12s ease', ...style }}
    >
      {children}
    </button>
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
  const [pressed, handlers] = usePressed();
  const activeBg = tone === 'coral' ? 'var(--coralSoft)' : tone === 'neutral' ? 'var(--surfaceAlt)' : 'var(--accentSoft)';
  const activeFg = tone === 'coral' ? 'var(--coral)' : tone === 'neutral' ? 'var(--text)' : 'var(--accentText)';
  const fg = selected ? activeFg : 'var(--textSecondary)';
  const style: CSSProperties = {
    display: 'inline-flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: small ? 10 : 12,
    paddingRight: small ? 10 : 12,
    height: small ? 28 : 34,
    borderRadius: Radius.pill,
    background: selected ? activeBg : 'transparent',
    boxShadow: selected ? 'none' : 'inset 0 0 0 1px var(--border)',
    flexShrink: 0,
    whiteSpace: 'nowrap',
    opacity: pressed ? 0.7 : 1,
    transition: 'opacity 0.12s ease, background-color 0.15s ease',
  };
  const content = (
    <>
      {icon ? <Icon name={icon} size={small ? 13 : 15} color={fg} /> : null}
      <Text variant={small ? 'caption' : 'label'} numberOfLines={1} style={{ color: fg }}>
        {label}
      </Text>
    </>
  );
  if (!onPress) return <span style={style}>{content}</span>;
  return (
    <button type="button" aria-pressed={!!selected} onClick={onPress} {...handlers} style={style}>
      {content}
    </button>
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
  const map = {
    accent: ['accentSoft', 'accentText'],
    coral: ['coralSoft', 'coral'],
    success: ['successSoft', 'success'],
    warning: ['warningSoft', 'warning'],
    danger: ['dangerSoft', 'danger'],
    neutral: ['surfaceAlt', 'textSecondary'],
  } as const;
  const [bg, fg] = map[tone];
  return (
    <span
      style={{
        display: 'inline-flex',
        alignSelf: 'flex-start',
        padding: '3px 8px',
        borderRadius: Radius.sm,
        background: `var(--${bg})`,
        flexShrink: 0,
      }}
    >
      <Text variant="overline" color={fg} style={{ letterSpacing: 0.6, ...(preserveCase ? { textTransform: 'none', fontSize: 12 } : null) }}>
        {label}
      </Text>
    </span>
  );
}

export function SectionHeader({ title, action, onAction, style }: { title: string; action?: string; onAction?: () => void; style?: CSSProperties }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm, ...style }}>
      <Text variant="overline" color="textSecondary" as="h2">
        {title}
      </Text>
      {action ? (
        <button type="button" onClick={onAction} style={{ padding: '6px 0 6px 12px', margin: '-6px 0' }}>
          <Text variant="label" color="accentText">
            {action}
          </Text>
        </button>
      ) : null}
    </div>
  );
}

export function ProgressBar({ value, height = 6, style }: { value: number; height?: number; style?: CSSProperties }) {
  const pct = Math.max(2, Math.min(100, value * 100));
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      style={{ height, borderRadius: height / 2, background: 'var(--surfaceAlt)', overflow: 'hidden', ...style }}
    >
      <div style={{ width: `${pct}%`, height: '100%', borderRadius: height / 2, background: 'var(--accent)', transition: 'width 0.3s ease' }} />
    </div>
  );
}
