'use client';

import { useEffect, useState, type CSSProperties, type UIEvent } from 'react';

import { Text } from '@/components/ui/text';
import { Spacing } from '@/constants/theme';

export const COMPACT_BAR_HEIGHT = 48;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const interp = (v: number, a: number, b: number) => clamp01((v - a) / Math.max(1e-6, b - a));

/**
 * Scroll position of the page. Tracks the window scroll by default; for a custom scroll
 * container, also pass `onScroll` to that element.
 */
export function useScrollY() {
  const [scrollY, setScrollY] = useState(() => (typeof window === 'undefined' ? 0 : window.scrollY));
  useEffect(() => {
    let raf = 0;
    const read = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setScrollY(window.scrollY));
    };
    window.addEventListener('scroll', read, { passive: true });
    read();
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', read);
    };
  }, []);
  const onScroll = (e: UIEvent<HTMLElement>) => setScrollY(e.currentTarget.scrollTop);
  return { scrollY, onScroll };
}

/**
 * Large-title pattern: the page's big title scrolls away while a compact title fades in and
 * sticks under the status bar, so you always know where you are. `collapseAt` = scroll offset
 * at which the large title has passed under the bar. Pass `scrollY` from useScrollY(); if
 * omitted the header tracks the window scroll itself.
 */
export function CollapsingHeader({ title, scrollY, collapseAt }: { title: string; scrollY?: number; collapseAt: number }) {
  const own = useScrollY().scrollY;
  const y = scrollY ?? own;
  const barOpacity = interp(y, collapseAt - 24, collapseAt);
  const p = interp(y, collapseAt - 12, collapseAt + 12);
  return (
    <div
      aria-hidden={p < 0.5}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        height: `calc(env(safe-area-inset-top) + ${COMPACT_BAR_HEIGHT}px)`,
        zIndex: 50,
        pointerEvents: 'none',
      }}
    >
      {/* Status bar strip is always solid so content never collides with the clock. */}
      <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 'env(safe-area-inset-top)', background: 'var(--background)' }} />
      <div
        style={{
          position: 'absolute',
          top: 'env(safe-area-inset-top)',
          left: 0,
          right: 0,
          height: COMPACT_BAR_HEIGHT,
          background: 'color-mix(in srgb, var(--background) 88%, transparent)',
          backdropFilter: 'saturate(1.6) blur(14px)',
          WebkitBackdropFilter: 'saturate(1.6) blur(14px)',
          borderBottom: '1px solid var(--border)',
          opacity: barOpacity,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: 'env(safe-area-inset-top)',
          left: Spacing.lg,
          right: Spacing.lg,
          height: COMPACT_BAR_HEIGHT,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: p,
          transform: `translateY(${(1 - p) * 10}px) scale(${0.94 + p * 0.06})`,
        }}
      >
        <Text variant="headline" numberOfLines={1}>
          {title}
        </Text>
      </div>
    </div>
  );
}

/** Fade + gentle shrink for the large title as it scrolls under the compact bar. */
export function useLargeTitleStyle(scrollY: number, collapseAt: number): CSSProperties {
  // Never start fading before the page has scrolled at all (short headers collapse early).
  const start = Math.max(0, collapseAt - 40);
  const p = interp(scrollY, start, Math.max(start + 1, collapseAt));
  return { opacity: 1 - p * 0.9, transform: `scale(${1 - p * 0.06})`, transformOrigin: 'left center' };
}
