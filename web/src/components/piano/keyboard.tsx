'use client';

import { memo, useCallback, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';

import { Fonts } from '@/constants/theme';
import { useIsDark } from '@/hooks/use-theme';
import type { KeyboardLayout, KeyRect } from '@/lib/keyboard-layout';
import { pc, pcName, SOLFEGE } from '@/lib/music/notes';
import type { NoteLabels } from '@/store/settings';

export type KeyHighlight = 'L' | 'R' | 'example' | 'muted';

interface Props {
  layout: KeyboardLayout;
  height: number;
  active: Map<number, KeyHighlight>;
  labels?: NoteLabels;
  useFlats?: boolean;
  /** Tapping (or sliding across) keys calls this – e.g. to play them. Multi-touch aware. */
  onKeyPress?: (midi: number) => void;
}

function labelFor(midi: number, labels: NoteLabels, flats: boolean) {
  if (labels === 'solfege') return SOLFEGE[pc(midi)];
  return pcName(midi, flats);
}

const HIGHLIGHT_VAR: Record<KeyHighlight, string> = {
  L: 'var(--leftHand)',
  R: 'var(--rightHand)',
  example: 'var(--accent)',
  muted: 'var(--textTertiary)',
};

const labelBase: CSSProperties = {
  position: 'absolute',
  left: 0,
  right: 0,
  fontFamily: Fonts.bold,
  fontWeight: 700,
  textAlign: 'center',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  pointerEvents: 'none',
  lineHeight: 1,
};

const Key = memo(function Key({
  rect,
  height,
  highlight,
  label,
  cMarker,
  dark,
}: {
  rect: KeyRect;
  height: number;
  highlight?: KeyHighlight;
  label?: string;
  cMarker?: string;
  dark: boolean;
}) {
  const color = highlight ? HIGHLIGHT_VAR[highlight] : null;
  const style: CSSProperties = rect.black
    ? {
        position: 'absolute',
        top: 0,
        left: rect.x,
        width: rect.w,
        height: height * 0.62,
        background: color ?? 'var(--blackKey)',
        borderBottomLeftRadius: 3,
        borderBottomRightRadius: 3,
        zIndex: 2,
      }
    : {
        position: 'absolute',
        top: 0,
        left: rect.x,
        width: rect.w,
        height,
        background: color
          ? color
          : `linear-gradient(to bottom, ${dark ? 'rgba(0,0,0,0.18)' : 'rgba(20,40,48,0.08)'} 0px, transparent 10px), var(--whiteKey)`,
        borderRight: '1px solid var(--whiteKeyBorder)',
        borderBottomLeftRadius: 4,
        borderBottomRightRadius: 4,
        overflow: 'hidden',
      };
  return (
    <div data-midi={rect.midi} style={style}>
      {rect.black && !color ? (
        <span
          style={{
            position: 'absolute',
            bottom: 3,
            left: 2,
            width: Math.max(0, rect.w - 4),
            height: 3,
            borderRadius: 2,
            background: 'rgba(255,255,255,0.12)',
            pointerEvents: 'none',
          }}
        />
      ) : null}
      {label ? (
        <span
          style={{
            ...labelBase,
            fontSize: Math.min(11, rect.w * 0.55),
            bottom: rect.black ? 4 : 6,
            color: rect.black || color ? '#FFFFFF' : 'var(--textSecondary)',
          }}
        >
          {label}
        </span>
      ) : cMarker ? (
        <span style={{ ...labelBase, fontSize: Math.min(9, rect.w * 0.5), bottom: 5, color: 'var(--textTertiary)' }}>{cMarker}</span>
      ) : null}
    </div>
  );
});

function midiAt(x: number, y: number): number | null {
  const el = document.elementFromPoint(x, y)?.closest('[data-midi]');
  if (!el) return null;
  const m = Number((el as HTMLElement).dataset.midi);
  return Number.isFinite(m) ? m : null;
}

/** DOM piano keyboard (port of the mobile PianoKeyboard), with multi-touch playing and glissando. */
export function PianoKeyboard({ layout, height, active, labels = 'letters', useFlats = true, onKeyPress }: Props) {
  const dark = useIsDark();
  const [pressed, setPressed] = useState<ReadonlySet<number>>(() => new Set());
  // pointerId → midi currently held by that finger / mouse.
  const pointers = useRef(new Map<number, number>());

  const sync = () => setPressed(new Set(pointers.current.values()));

  const onDown = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!onKeyPress) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const m = midiAt(e.clientX, e.clientY);
      if (m == null) return;
      e.preventDefault();
      pointers.current.set(e.pointerId, m);
      onKeyPress(m);
      sync();
    },
    [onKeyPress],
  );

  const onMove = useCallback(
    (e: ReactPointerEvent<HTMLDivElement>) => {
      if (!onKeyPress || !pointers.current.has(e.pointerId)) return;
      const m = midiAt(e.clientX, e.clientY);
      if (m == null || m === pointers.current.get(e.pointerId)) return;
      // Glissando: sliding onto another key plays it.
      pointers.current.set(e.pointerId, m);
      onKeyPress(m);
      sync();
    },
    [onKeyPress],
  );

  const onUp = useCallback((e: ReactPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.delete(e.pointerId)) return;
    sync();
  }, []);

  const whites = layout.keys.filter((k) => !k.black);
  const blacks = layout.keys.filter((k) => k.black);
  const render = (k: KeyRect) => {
    const h = active.get(k.midi) ?? (pressed.has(k.midi) ? 'example' : undefined);
    const showLabel = labels !== 'none' && !!h && k.w >= 9;
    return (
      <Key
        key={k.midi}
        rect={k}
        height={height}
        highlight={h}
        dark={dark}
        label={showLabel ? labelFor(k.midi, labels, useFlats) : undefined}
        cMarker={!k.black && pc(k.midi) === 0 && k.w >= 10 ? `C${Math.floor(k.midi / 12) - 1}` : undefined}
      />
    );
  };
  return (
    // Keys are absolutely positioned, so the container needs an explicit width.
    <div
      aria-hidden
      onPointerDown={onKeyPress ? onDown : undefined}
      onPointerMove={onKeyPress ? onMove : undefined}
      onPointerUp={onKeyPress ? onUp : undefined}
      onPointerCancel={onKeyPress ? onUp : undefined}
      onPointerLeave={onKeyPress ? onUp : undefined}
      onContextMenu={onKeyPress ? (e) => e.preventDefault() : undefined}
      style={{
        position: 'relative',
        overflow: 'hidden',
        width: whites.length * layout.whiteWidth,
        height,
        background: 'var(--blackKey)',
        touchAction: onKeyPress ? 'none' : undefined,
        userSelect: 'none',
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
        cursor: onKeyPress ? 'pointer' : undefined,
        flexShrink: 0,
      }}
    >
      {whites.map(render)}
      {blacks.map(render)}
    </div>
  );
}
