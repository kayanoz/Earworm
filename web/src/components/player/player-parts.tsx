'use client';

import { memo, useEffect, useRef, useState, type CSSProperties } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { MiniKeyboard } from '@/components/piano/mini-keyboard';
import { Button, IconButton, usePressed } from '@/components/ui/button';
import { Badge, Card, Chip } from '@/components/ui/surface';
import { Text } from '@/components/ui/text';
import { Fonts, Radius, Spacing, type Palette } from '@/constants/theme';
import type { LoopRange } from '@/hooks/use-playback';
import type { ChordSegment, Moment, MomentKind } from '@/lib/music/analysis';
import { CONCEPT_BY_ID } from '@/lib/music/concepts';
import type { HarmonicFunction } from '@/lib/music/key';
import { formatTime } from '@/lib/music/notes';

export function functionColor(fn: HarmonicFunction, c: Palette): string {
  return fn === 'tonic' ? c.accent : fn === 'predominant' ? c.sky : fn === 'dominant' ? c.coral : c.warning;
}

/** CSS-variable version of functionColor, for DOM styles. */
export function functionVar(fn: HarmonicFunction): string {
  return fn === 'tonic' ? 'var(--accent)' : fn === 'predominant' ? 'var(--sky)' : fn === 'dominant' ? 'var(--coral)' : 'var(--warning)';
}

export const FUNCTION_LABEL: Record<HarmonicFunction, string> = {
  tonic: 'Tonic',
  predominant: 'Predominant',
  dominant: 'Dominant',
  chromatic: 'Colour',
};

export const KIND_META: Record<
  MomentKind,
  {
    label: string;
    icon: IconName;
    tone: 'accent' | 'coral' | 'success' | 'warning' | 'neutral';
  }
> = {
  progression: { label: 'Progression', icon: 'queue', tone: 'accent' },
  chord: { label: 'Chord', icon: 'piano', tone: 'coral' },
  voicing: { label: 'Voicing', icon: 'hand', tone: 'success' },
  lick: { label: 'Lick', icon: 'sparkles', tone: 'warning' },
  technique: { label: 'Technique', icon: 'tap', tone: 'neutral' },
};

const row: CSSProperties = { display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 6 };

/** Big live chord readout at the top of the player. */
export const NowChord = memo(function NowChord({ current, next, onPress }: { current: ChordSegment | null; next: ChordSegment | null; onPress: () => void }) {
  const [pressed, handlers] = usePressed();
  return (
    <button
      type="button"
      onClick={onPress}
      disabled={!current}
      aria-label={current ? `Current chord ${current.symbol}, ${current.roman}. Tap for an explanation.` : 'No chord'}
      {...handlers}
      style={{
        width: '100%',
        display: 'flex',
        flexDirection: 'row',
        alignItems: 'center',
        gap: Spacing.md,
        padding: `10px ${Spacing.lg}px`,
        borderRadius: Radius.lg,
        background: 'var(--surface)',
        border: '1px solid var(--border)',
        textAlign: 'left',
        opacity: pressed && current ? 0.8 : 1,
        transition: 'opacity 0.12s ease',
        cursor: current ? 'pointer' : 'default',
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={row}>
          <span
            style={{
              fontFamily: Fonts.display,
              fontWeight: 700,
              fontSize: 30,
              lineHeight: '36px',
              letterSpacing: -0.6,
              color: 'var(--text)',
              minWidth: 0,
              flexShrink: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {current?.symbol ?? '—'}
          </span>
          {current ? (
            <span style={{ padding: '3px 8px', borderRadius: Radius.sm, background: 'var(--accentSoft)', flexShrink: 0 }}>
              <Text variant="label" color="accentText" style={{ fontWeight: 700 }}>
                {current.roman}
              </Text>
            </span>
          ) : null}
        </div>
        <div style={{ ...row, marginTop: 2, minWidth: 0 }}>
          {current ? (
            <>
              <span style={{ width: 8, height: 8, borderRadius: 4, background: functionVar(current.fn), flexShrink: 0 }} />
              <Text variant="caption" color="textSecondary" style={{ flexShrink: 0 }}>
                {FUNCTION_LABEL[current.fn]}
              </Text>
            </>
          ) : (
            <Text variant="caption" color="textSecondary">
              Press play to follow the harmony
            </Text>
          )}
          {next ? (
            <Text variant="caption" color="textTertiary" numberOfLines={1} style={{ flexShrink: 1 }}>
              {'  ·  next '}
              <span style={{ color: 'var(--textSecondary)', fontWeight: 600 }}>{next.symbol}</span>
            </Text>
          ) : null}
        </div>
      </div>
      {current ? (
        <span
          style={{
            ...row,
            gap: 4,
            padding: '0 10px',
            height: 32,
            borderRadius: Radius.pill,
            border: '1px solid var(--border)',
            flexShrink: 0,
          }}
        >
          <Icon name="bulb" size={16} color="var(--accentText)" />
          <Text variant="label" color="accentText">
            Why?
          </Text>
        </span>
      ) : null}
    </button>
  );
});

/** Live "teacher commentary" when the playhead is inside an important moment. */
export function MomentBanner({ moment, onPress }: { moment: Moment | null; onPress: (m: Moment) => void }) {
  if (!moment) return <div style={{ height: 34 }} />;
  const meta = KIND_META[moment.kind];
  return (
    <button
      key={moment.id}
      type="button"
      className="ew-fade-in ew-pressable"
      onClick={() => onPress(moment)}
      aria-label={`${moment.title}. Tap to learn more.`}
      style={{
        ...row,
        width: '100%',
        gap: 8,
        padding: `0 ${Spacing.md}px`,
        height: 34,
        borderRadius: Radius.pill,
        background: 'var(--accentSoft)',
        textAlign: 'left',
      }}
    >
      <Icon name={meta.icon} size={16} color="var(--accentText)" />
      <Text variant="label" color="accentText" numberOfLines={1} style={{ flex: 1 }}>
        {moment.title}
      </Text>
      <Text variant="caption" color="accentText" style={{ flexShrink: 0 }}>
        Explain
      </Text>
      <Icon name="chevronRight" size={14} color="var(--accentText)" />
    </button>
  );
}

/** Song map: chord blocks coloured by function, moment dots, loop band and a draggable playhead. */
export function Timeline({
  duration,
  chords,
  moments,
  getTime,
  subscribe,
  loop,
  onSeek,
  onScrubStart,
  onScrubEnd,
}: {
  duration: number;
  chords: ChordSegment[];
  moments: Moment[];
  getTime: () => number;
  subscribe: (cb: (t: number) => void) => () => void;
  loop: LoopRange | null;
  onSeek: (t: number) => void;
  onScrubStart: () => void;
  onScrubEnd: () => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const pct = (t: number) => (duration > 0 ? (Math.max(0, Math.min(duration, t)) / duration) * 100 : 0);

  // Move the playhead without re-rendering React.
  useEffect(() => {
    let last = -1;
    const apply = (t: number) => {
      const p = pct(t);
      if (Math.abs(p - last) < 0.01) return;
      last = p;
      if (headRef.current) headRef.current.style.left = `${p}%`;
      if (fillRef.current) fillRef.current.style.width = `${p}%`;
      rootRef.current?.setAttribute('aria-valuenow', String(Math.round(t)));
      rootRef.current?.setAttribute('aria-valuetext', formatTime(t));
    };
    apply(getTime());
    return subscribe(apply);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subscribe, getTime, duration]);

  const toTime = (clientX: number) => {
    const r = rootRef.current?.getBoundingClientRect();
    if (!r || r.width <= 0) return 0;
    return (Math.max(0, Math.min(r.width, clientX - r.left)) / r.width) * duration;
  };

  const important = moments.filter((m) => m.importance >= 0.7);

  return (
    <div
      ref={rootRef}
      role="slider"
      tabIndex={0}
      aria-label="Song position"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      onPointerDown={(e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        dragging.current = e.pointerId;
        onScrubStart();
        onSeek(toTime(e.clientX));
      }}
      onPointerMove={(e) => {
        if (dragging.current !== e.pointerId) return;
        onSeek(toTime(e.clientX));
      }}
      onPointerUp={(e) => {
        if (dragging.current !== e.pointerId) return;
        dragging.current = null;
        onScrubEnd();
      }}
      onPointerCancel={(e) => {
        if (dragging.current !== e.pointerId) return;
        dragging.current = null;
        onScrubEnd();
      }}
      onKeyDown={(e) => {
        // Arrow keys are handled by the player's global shortcuts; Home/End jump.
        if (e.key === 'Home') (e.preventDefault(), onSeek(0));
        else if (e.key === 'End') (e.preventDefault(), onSeek(duration));
      }}
      style={{ position: 'relative', height: 30, display: 'flex', flexDirection: 'column', justifyContent: 'center', touchAction: 'none', cursor: 'pointer' }}
    >
      <div style={{ position: 'relative', height: 8, borderRadius: 4, overflow: 'hidden', background: 'var(--surfaceAlt)', pointerEvents: 'none' }}>
        {duration > 0 &&
          chords.map((ch) => (
            <div
              key={ch.index}
              style={{
                position: 'absolute',
                left: `${(ch.start / duration) * 100}%`,
                width: `calc(${((ch.end - ch.start) / duration) * 100}% - 1px)`,
                minWidth: 1,
                top: 0,
                bottom: 0,
                background: functionVar(ch.fn),
                opacity: 0.22,
              }}
            />
          ))}
        <div ref={fillRef} style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 0, background: 'var(--accent)', opacity: 0.85 }} />
      </div>
      {loop && duration > 0 ? (
        <div
          style={{
            position: 'absolute',
            top: 6,
            height: 18,
            left: `${(loop.start / duration) * 100}%`,
            width: `${((loop.end - loop.start) / duration) * 100}%`,
            border: '1.5px solid var(--accent)',
            borderRadius: 5,
            pointerEvents: 'none',
          }}
        />
      ) : null}
      {duration > 0 &&
        important.map((m) => (
          <div
            key={m.id}
            style={{
              position: 'absolute',
              top: 2,
              left: `calc(${(m.start / duration) * 100}% - 3px)`,
              width: 6,
              height: 6,
              borderRadius: 3,
              background: 'var(--coral)',
              pointerEvents: 'none',
            }}
          />
        ))}
      <div ref={headRef} style={{ position: 'absolute', top: 6, left: 0, width: 0, height: 18, pointerEvents: 'none' }}>
        <div
          style={{
            position: 'absolute',
            left: -9,
            width: 18,
            height: 18,
            borderRadius: 9,
            background: 'var(--accent)',
            border: '3px solid var(--surface)',
            boxShadow: '0 1px 4px rgba(0,0,0,0.25)',
          }}
        />
      </div>
    </div>
  );
}

export function MomentCard({
  moment,
  onPlay,
  onLoop,
  onLearn,
  highlighted,
}: {
  moment: Moment;
  onPlay: () => void;
  onLoop: () => void;
  onLearn: () => void;
  highlighted?: boolean;
}) {
  const [open, setOpen] = useState(!!highlighted);
  const meta = KIND_META[moment.kind];
  const concept = CONCEPT_BY_ID[moment.conceptId];
  return (
    <Card
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: Spacing.sm,
        ...(highlighted ? { border: '1.5px solid var(--accent)' } : null),
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        style={{ display: 'flex', flexDirection: 'column', gap: 6, textAlign: 'left', width: '100%' }}
      >
        <div style={{ ...row, justifyContent: 'space-between', width: '100%' }}>
          <div style={row}>
            <Badge label={meta.label} tone={meta.tone} />
            <Text variant="caption" color="textTertiary">
              {formatTime(moment.start)}
            </Text>
          </div>
          <Icon
            name="chevronDown"
            size={18}
            color="var(--textTertiary)"
            style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }}
          />
        </div>
        <Text variant="headline">{moment.title}</Text>
        {moment.chords ? (
          <Text variant="callout" color="accentText" style={{ fontWeight: 600 }}>
            {moment.chords}
          </Text>
        ) : null}
        {moment.numerals ? (
          <Text variant="caption" color="textSecondary">
            {moment.numerals}
          </Text>
        ) : null}
        <Text variant="callout" color="textSecondary" numberOfLines={open ? undefined : 2}>
          {moment.explanation.join(' ')}
        </Text>
      </button>
      {open ? (
        <div className="ew-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: Spacing.md }}>
          {moment.notes && moment.notes.length ? <MiniKeyboard notes={Array.from(new Set(moment.notes))} height={60} /> : null}
          {moment.tip ? (
            <div style={{ display: 'flex', flexDirection: 'row', gap: 8, padding: Spacing.md, borderRadius: Radius.md, alignItems: 'flex-start', background: 'var(--warningSoft)' }}>
              <Icon name="bulb" size={16} color="var(--warning)" />
              <Text variant="caption" style={{ flex: 1 }}>
                {moment.tip}
              </Text>
            </div>
          ) : null}
        </div>
      ) : null}
      <div style={{ display: 'flex', flexDirection: 'row', gap: Spacing.sm, flexWrap: 'wrap' }}>
        <Button title="Play" icon="play" size="sm" variant="secondary" onPress={onPlay} />
        <Button title="Loop" icon="loop" size="sm" variant="ghost" onPress={onLoop} />
        {concept ? <Button title="Lesson" icon="learn" size="sm" variant="ghost" onPress={onLearn} /> : null}
      </div>
    </Card>
  );
}

export function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ flex: 1, minWidth: 90, padding: Spacing.md, borderRadius: Radius.md, background: 'var(--surfaceAlt)', display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text variant="headline" numberOfLines={1}>
        {value}
      </Text>
    </div>
  );
}

export function SegmentedPill<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: string; icon?: IconName }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: 'flex', flexDirection: 'row', borderRadius: Radius.pill, padding: 3, gap: 2, background: 'var(--surfaceAlt)' }}>
      {options.map((o) => {
        const selected = o.value === value;
        const fg = selected ? 'var(--accentText)' : 'var(--textSecondary)';
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.label}
            onClick={() => onChange(o.value)}
            style={{
              ...row,
              gap: 4,
              padding: '0 12px',
              height: 30,
              borderRadius: Radius.pill,
              background: selected ? 'var(--surface)' : 'transparent',
              boxShadow: selected ? '0 1px 4px rgba(11, 34, 38, 0.1)' : 'none',
              transition: 'background-color 0.15s ease',
            }}
          >
            {o.icon ? <Icon name={o.icon} size={14} color={fg} /> : null}
            <Text variant="caption" numberOfLines={1} style={{ color: fg, fontWeight: 600 }}>
              {o.label}
            </Text>
          </button>
        );
      })}
    </div>
  );
}

export function PlayButton({ playing, onPress, disabled }: { playing: boolean; onPress: () => void; disabled?: boolean }) {
  return (
    <IconButton
      icon={playing ? 'pause' : 'play'}
      label={playing ? 'Pause' : 'Play'}
      onPress={onPress}
      tone="accent"
      size={64}
      disabled={disabled}
      style={{ boxShadow: '0 6px 14px color-mix(in srgb, var(--accent) 45%, transparent)' }}
    />
  );
}

/** Chord chart tile. Tap → `onPress`; long-press (or right-click) → `onLongPress`. */
export function ChordChip({ seg, active, onPress, onLongPress }: { seg: ChordSegment; active: boolean; onPress: () => void; onLongPress?: () => void }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longFired = useRef(false);
  const start = useRef({ x: 0, y: 0 });
  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };
  useEffect(() => clear, []);
  return (
    <button
      type="button"
      className="ew-pressable"
      aria-label={`${seg.symbol}, ${seg.roman}, at ${formatTime(seg.start)}`}
      onPointerDown={(e) => {
        longFired.current = false;
        start.current = { x: e.clientX, y: e.clientY };
        if (!onLongPress) return;
        clear();
        timer.current = setTimeout(() => {
          longFired.current = true;
          navigator.vibrate?.(8);
          onLongPress();
        }, 300);
      }}
      onPointerMove={(e) => {
        // A scroll of the chart cancels the long-press.
        if (Math.abs(e.clientX - start.current.x) > 8 || Math.abs(e.clientY - start.current.y) > 8) clear();
      }}
      onPointerUp={clear}
      onPointerLeave={clear}
      onPointerCancel={clear}
      onContextMenu={(e) => {
        if (!onLongPress) return;
        e.preventDefault();
        if (!longFired.current) {
          longFired.current = true;
          onLongPress();
        }
      }}
      onClick={() => {
        if (longFired.current) {
          longFired.current = false;
          return;
        }
        onPress();
      }}
      style={{
        position: 'relative',
        width: 88,
        flexShrink: 0,
        padding: '8px 10px',
        borderRadius: Radius.md,
        border: `1px solid ${active ? 'var(--accent)' : 'var(--border)'}`,
        background: active ? 'var(--accentSoft)' : 'var(--surface)',
        display: 'flex',
        flexDirection: 'column',
        gap: 1,
        overflow: 'hidden',
        textAlign: 'left',
        WebkitTouchCallout: 'none',
        userSelect: 'none',
      }}
    >
      <span style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 3, background: functionVar(seg.fn) }} />
      <Text variant="headline" numberOfLines={1} color={active ? 'accentText' : 'text'}>
        {seg.symbol}
      </Text>
      <Text variant="caption" color="textSecondary" numberOfLines={1}>
        {seg.roman}
      </Text>
    </button>
  );
}

export { Chip };
