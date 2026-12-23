'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Icon, type IconName } from '@/components/icon';
import { usePressed } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';

interface Props {
  visible: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: ReactNode;
}

const DURATION = 240;

/** A simple, accessible bottom sheet (centred dialog-like card on wide screens). */
export function Sheet({ visible, onClose, title, subtitle, children }: Props) {
  const [mounted, setMounted] = useState(visible);
  const [shown, setShown] = useState(false);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // Mount → animate in; animate out → unmount.
  useEffect(() => {
    if (visible) {
      setMounted(true);
      const r = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)));
      return () => cancelAnimationFrame(r);
    }
    setShown(false);
    const t = setTimeout(() => setMounted(false), DURATION);
    return () => clearTimeout(t);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const prevFocus = document.activeElement as HTMLElement | null;
    const t = setTimeout(() => panelRef.current?.focus({ preventScroll: true }), 30);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      clearTimeout(t);
      prevFocus?.focus?.({ preventScroll: true });
    };
  }, [visible]);

  if (!mounted || typeof document === 'undefined') return null;

  return createPortal(
    <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center' }}>
      <div
        aria-hidden
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--overlay)',
          opacity: shown ? 1 : 0,
          transition: `opacity ${DURATION}ms ease`,
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: 560,
          background: 'var(--elevated)',
          borderTopLeftRadius: Radius.xl + 6,
          borderTopRightRadius: Radius.xl + 6,
          paddingTop: Spacing.sm,
          paddingBottom: `calc(env(safe-area-inset-bottom) + ${Spacing.lg}px)`,
          boxShadow: '0 -8px 32px rgba(0,0,0,0.25)',
          transform: shown ? 'translateY(0)' : 'translateY(100%)',
          transition: `transform ${DURATION}ms cubic-bezier(0.22, 1, 0.36, 1)`,
          outline: 'none',
          maxHeight: '92dvh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{ width: 40, height: 5, borderRadius: 3, background: 'var(--border)', alignSelf: 'center', marginBottom: Spacing.md, flexShrink: 0 }} />
        {title ? (
          <div style={{ padding: `0 ${Spacing.lg}px`, marginBottom: Spacing.md, flexShrink: 0 }}>
            <Text variant="title" as="h2" id={titleId}>
              {title}
            </Text>
            {subtitle ? (
              <Text variant="callout" color="textSecondary" style={{ marginTop: 2 }}>
                {subtitle}
              </Text>
            ) : null}
          </div>
        ) : null}
        <div style={{ overflowY: 'auto', maxHeight: 520, padding: `0 ${Spacing.lg}px`, overscrollBehavior: 'contain' }}>{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function SheetRow({
  icon,
  label,
  detail,
  onPress,
  selected,
  destructive,
}: {
  icon?: IconName;
  label: string;
  detail?: string;
  onPress: () => void;
  selected?: boolean;
  destructive?: boolean;
}) {
  const [pressed, handlers] = usePressed();
  const color = destructive ? 'var(--danger)' : 'var(--text)';
  return (
    <button
      type="button"
      onClick={onPress}
      aria-pressed={selected === undefined ? undefined : !!selected}
      {...handlers}
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: `14px ${Spacing.sm}px`,
        borderRadius: Radius.md,
        textAlign: 'left',
        minHeight: 48,
        background: pressed ? 'var(--surfaceAlt)' : 'transparent',
        transition: 'background-color 0.12s ease',
      }}
    >
      {icon ? <Icon name={icon} size={20} color={destructive ? 'var(--danger)' : 'var(--textSecondary)'} /> : null}
      <span style={{ flex: 1, minWidth: 0 }}>
        <Text variant="headline" style={{ color }}>
          {label}
        </Text>
        {detail ? (
          <Text variant="caption" color="textSecondary">
            {detail}
          </Text>
        ) : null}
      </span>
      {selected ? <Icon name="check" size={20} color="var(--accent)" /> : null}
    </button>
  );
}
