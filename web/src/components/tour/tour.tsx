'use client';

import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { Icon, type IconName } from '@/components/icon';
import { Button, haptic } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';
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
  register: (id: string, el: HTMLElement | null) => void;
  start: (tourId: string, steps: TourStep[]) => void;
  active: boolean;
}

const TourContext = createContext<TourContextValue | null>(null);

export function useTour() {
  const ctx = useContext(TourContext);
  if (!ctx) throw new Error('useTour must be used inside <TourProvider>');
  return ctx;
}

/** Wrap any element to make it addressable by tour steps. Its DOM box is what gets spotlit. */
export function TourTarget({ id, children, style, className }: { id: string; children: ReactNode; style?: CSSProperties; className?: string }) {
  const { register } = useTour();
  const ref = useCallback((el: HTMLDivElement | null) => register(id, el), [id, register]);
  return (
    <div ref={ref} style={style} className={className}>
      {children}
    </div>
  );
}

export function TourProvider({ children }: { children: ReactNode }) {
  const targets = useRef(new Map<string, HTMLElement>());
  const [tour, setTour] = useState<{ id: string; steps: TourStep[] } | null>(null);
  const [index, setIndex] = useState(0);
  const [measured, setMeasured] = useState<{ key: string; rect: Rect } | null>(null);

  const register = useCallback((id: string, el: HTMLElement | null) => {
    if (el) targets.current.set(id, el);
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

  // Measure the current target whenever the step changes (and keep it in sync on scroll/resize).
  useEffect(() => {
    if (!step?.target) return;
    const el = targets.current.get(step.target);
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setMeasured({ key: stepKey, rect: { x: r.left, y: r.top, w: r.width, h: r.height } });
    };
    const r0 = el.getBoundingClientRect();
    if (r0.top < 60 || r0.bottom > window.innerHeight - 120) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const t = setTimeout(measure, 60);
    const t2 = setTimeout(measure, 420);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true });
    return () => {
      clearTimeout(t);
      clearTimeout(t2);
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure);
    };
  }, [step, stepKey]);

  useEffect(() => {
    if (!tour) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tour, finish]);

  const value = useMemo(() => ({ register, start, active: !!tour }), [register, start, tour]);

  return (
    <TourContext.Provider value={value}>
      {children}
      {tour && step && typeof document !== 'undefined'
        ? createPortal(
            <TourOverlay
              key={index}
              step={step}
              rect={step.target ? rect : null}
              waiting={!!step.target && !rect && targets.current.has(step.target)}
              index={index}
              count={tour.steps.length}
              onNext={() => {
                haptic('selection');
                if (index + 1 >= tour.steps.length) finish();
                else setIndex(index + 1);
              }}
              onBack={() => setIndex(Math.max(0, index - 1))}
              onSkip={finish}
            />,
            document.body,
          )
        : null}
    </TourContext.Provider>
  );
}

function useWindowSize() {
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  useEffect(() => {
    const on = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

function TourOverlay({
  step,
  rect,
  waiting,
  index,
  count,
  onNext,
  onBack,
  onSkip,
}: {
  step: TourStep;
  rect: Rect | null;
  waiting: boolean;
  index: number;
  count: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
}) {
  const { width, height } = useWindowSize();
  const cardRef = useRef<HTMLDivElement>(null);
  const [cardH, setCardH] = useState(210);
  const [late, setLate] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setLate(true), 600);
    return () => clearTimeout(t);
  }, []);
  useLayoutEffect(() => {
    if (cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [step]);

  const pad = 8;
  const hole = rect ? { x: rect.x - pad, y: rect.y - pad, w: rect.w + pad * 2, h: rect.h + pad * 2 } : null;
  const dim = 'var(--overlay)';
  const safeTop = 12;
  const safeBottom = 12;

  // Place the card below the target if there is room, otherwise above.
  let cardTop = height / 2 - cardH / 2;
  if (hole) {
    const below = hole.y + hole.h + 14;
    const above = hole.y - cardH - 14;
    cardTop = below + cardH < height - safeBottom ? below : Math.max(safeTop, above);
  }
  const cardW = Math.min(width - Spacing.lg * 2, 420);
  const cardLeft = hole ? Math.max(Spacing.lg, Math.min(hole.x, width - cardW - Spacing.lg)) : (width - cardW) / 2;
  const last = index + 1 >= count;

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 1200, animation: 'ew-tour-fade 180ms ease both' }}>
      <style>{'@keyframes ew-tour-fade{from{opacity:0}to{opacity:1}}'}</style>
      {hole ? (
        <>
          <div style={{ position: 'absolute', background: dim, top: 0, left: 0, right: 0, height: Math.max(0, hole.y) }} />
          <div style={{ position: 'absolute', background: dim, top: hole.y + hole.h, left: 0, right: 0, bottom: 0 }} />
          <div style={{ position: 'absolute', background: dim, top: hole.y, left: 0, width: Math.max(0, hole.x), height: hole.h }} />
          <div style={{ position: 'absolute', background: dim, top: hole.y, left: hole.x + hole.w, right: 0, height: hole.h }} />
          {/* Clicks in the hole are swallowed too, so the tour stays in control. */}
          <div style={{ position: 'absolute', top: hole.y, left: hole.x, width: hole.w, height: hole.h }} />
          <div
            style={{
              position: 'absolute',
              left: hole.x,
              top: hole.y,
              width: hole.w,
              height: hole.h,
              border: '2px solid var(--accent)',
              borderRadius: Radius.md,
              pointerEvents: 'none',
              transition: 'all 0.2s ease',
            }}
          />
        </>
      ) : (
        <div style={{ position: 'absolute', inset: 0, background: dim }} />
      )}
      <div
        ref={cardRef}
        role="dialog"
        aria-modal="true"
        aria-live="polite"
        aria-label={step.title}
        style={{
          position: 'absolute',
          top: cardTop,
          left: cardLeft,
          width: cardW,
          borderRadius: Radius.xl,
          padding: Spacing.lg,
          background: 'var(--elevated)',
          border: '1px solid var(--border)',
          boxShadow: '0 10px 24px rgba(0,0,0,0.25)',
          opacity: waiting && !late ? 0 : 1,
          transition: 'opacity 0.15s ease, top 0.2s ease',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm }}>
          <span
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              background: 'var(--accentSoft)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon name={step.icon ?? 'tips'} size={18} color="var(--accentText)" />
          </span>
          <Text variant="overline" color="textTertiary" style={{ flex: 1 }}>
            Tip {index + 1} of {count}
          </Text>
          <button type="button" onClick={onSkip} aria-label="Skip tour" style={{ padding: 10, margin: -10 }}>
            <Text variant="label" color="textSecondary">
              Skip
            </Text>
          </button>
        </div>
        <Text variant="headline" style={{ marginTop: Spacing.sm }}>
          {step.title}
        </Text>
        <Text variant="callout" color="textSecondary" style={{ marginTop: 4 }}>
          {step.body}
        </Text>
        <div style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginTop: Spacing.lg }}>
          <div style={{ display: 'flex', flexDirection: 'row', gap: 4, flex: 1 }}>
            {Array.from({ length: count }).map((_, i) => (
              <span
                key={i}
                style={{
                  height: 6,
                  borderRadius: 3,
                  width: i === index ? 16 : 6,
                  background: i === index ? 'var(--accent)' : 'var(--border)',
                  transition: 'width 0.2s ease',
                }}
              />
            ))}
          </div>
          {index > 0 ? <Button title="Back" variant="ghost" size="sm" onPress={onBack} /> : null}
          <Button title={last ? 'Got it' : 'Next'} size="sm" onPress={onNext} iconRight={last ? undefined : 'chevronRight'} />
        </div>
      </div>
    </div>
  );
}
