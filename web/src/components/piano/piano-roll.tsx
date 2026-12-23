'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react';

import { Text } from '@/components/ui/text';
import type { LoopRange, MuteHand } from '@/hooks/use-playback';
import { useColors } from '@/hooks/use-theme';
import type { KeyboardLayout } from '@/lib/keyboard-layout';
import { pc, pcName, SOLFEGE } from '@/lib/music/notes';
import type { TempoResult } from '@/lib/music/tempo';
import type { NoteEvent } from '@/lib/music/types';
import type { NoteLabels } from '@/store/settings';

interface Props {
  notes: NoteEvent[];
  layout: KeyboardLayout;
  /** CSS width of the drawing (the keyboard width); the canvas fills its parent's height. */
  width: number;
  duration: number;
  /** Seconds of look-ahead visible above the keyboard. */
  window: number;
  getTime: () => number;
  /** Frame ticks from the playback engine (every frame while playing, and on seeks). */
  subscribe: (cb: (t: number) => void) => () => void;
  tempo?: TempoResult;
  loop: LoopRange | null;
  muteHand: MuteHand;
  labels: NoteLabels;
  useFlats: boolean;
  onScrubStart?: () => void;
  /** Cumulative drag distance in seconds since the scrub started (drag down = forward). */
  onScrub?: (deltaSeconds: number) => void;
  onScrubEnd?: () => void;
  /** Mouse wheel / trackpad: relative seek in seconds. */
  onWheelSeek?: (deltaSeconds: number) => void;
  /** Ctrl/⌘ + wheel or trackpad pinch: +1 zoom out, -1 zoom in. */
  onZoom?: (direction: 1 | -1) => void;
  style?: CSSProperties;
}

const HIT_GLOW = 18;

function hexToRgba(hex: string, a: number): string {
  if (!hex.startsWith('#')) return hex;
  const h = hex.length === 4 ? hex.replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3') : hex;
  const n = parseInt(h.slice(1, 7), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * Falling-notes view drawn on a <canvas>: one draw per animation frame while playing, nothing
 * while paused. Only the notes inside the visible window are visited (binary search on start
 * times), and nothing is allocated per frame.
 */
export function PianoRoll({
  notes,
  layout,
  width,
  duration,
  window: windowSec,
  getTime,
  subscribe,
  tempo,
  loop,
  muteHand,
  labels,
  useFlats,
  onScrubStart,
  onScrub,
  onScrubEnd,
  onWheelSeek,
  onZoom,
  style,
}: Props) {
  const c = useColors();
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const size = useRef({ w: 0, h: 0, dpr: 1 });

  // Notes sorted by start, plus the longest duration (bounds the backwards search).
  const sorted = useMemo(() => {
    const s = [...notes].sort((a, b) => a.start - b.start);
    let maxLen = 0;
    for (const n of s) maxLen = Math.max(maxLen, n.end - n.start);
    return { notes: s, maxLen };
  }, [notes]);

  const labelNames = useMemo(() => {
    const out: string[] = [];
    for (let m = 0; m < 128; m++) out.push(labels === 'solfege' ? SOLFEGE[pc(m)] : pcName(m, useFlats));
    return out;
  }, [labels, useFlats]);

  // Everything the draw function needs, kept in a ref so the rAF path never re-binds.
  const props = useRef({ sorted, layout, width, duration, windowSec, tempo, loop, muteHand, labels, labelNames, c });
  props.current = { sorted, layout, width, duration, windowSec, tempo, loop, muteHand, labels, labelNames, c };

  /** Static background (lanes + octave lines) and hit glow, re-rendered only on size/colour/layout change. */
  const staticLayer = useRef<HTMLCanvasElement | null>(null);
  const fontFamily = useRef('system-ui, sans-serif');

  const buildStatic = () => {
    const { w, h, dpr } = size.current;
    if (!w || !h) return;
    const p = props.current;
    const off = staticLayer.current ?? document.createElement('canvas');
    staticLayer.current = off;
    off.width = Math.round(w * dpr);
    off.height = Math.round(h * dpr);
    const g = off.getContext('2d');
    if (!g) return;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = p.c.rollBackground;
    g.fillRect(0, 0, w, h);
    const ox = (w - p.width) / 2;
    g.globalAlpha = 0.55;
    g.fillStyle = p.c.rollGrid;
    for (const k of p.layout.keys) if (k.black) g.fillRect(ox + k.x, 0, k.w, h);
    g.globalAlpha = 1;
    for (const k of p.layout.keys) {
      if (k.black || (k.midi % 12 !== 0 && k.midi % 12 !== 5)) continue;
      g.fillStyle = k.midi % 12 === 0 ? p.c.rollBarLine : p.c.rollGrid;
      g.fillRect(ox + k.x, 0, 1, h);
    }
  };

  const glow = useRef<CanvasGradient | null>(null);

  const draw = () => {
    const canvas = canvasRef.current;
    const { w, h, dpr } = size.current;
    if (!canvas || !w || !h) return;
    const g = canvas.getContext('2d');
    if (!g) return;
    const p = props.current;
    const t = getTime();
    const pps = h / p.windowSec;
    const ox = (w - p.width) / 2;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.globalAlpha = 1;
    if (staticLayer.current) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.drawImage(staticLayer.current, 0, 0);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    } else {
      g.fillStyle = p.c.rollBackground;
      g.fillRect(0, 0, w, h);
    }

    const tTop = t + h / pps; // time at the top edge
    // y of song time T: the hit line (bottom) is "now".
    // y(T) = h - (T - t) * pps

    // Beat & bar lines.
    const tempo = p.tempo;
    if (tempo && tempo.beat > 0.15) {
      const first = Math.ceil((t - tempo.offset) / tempo.beat);
      for (let k = first; ; k++) {
        const bt = tempo.offset + k * tempo.beat;
        if (bt > tTop) break;
        if (bt < 0 || bt > p.duration) continue;
        const bar = ((k % tempo.beatsPerBar) + tempo.beatsPerBar) % tempo.beatsPerBar === 0;
        const y = h - (bt - t) * pps;
        g.fillStyle = bar ? p.c.rollBarLine : p.c.rollGrid;
        g.fillRect(0, y - (bar ? 0.75 : 0.5), w, bar ? 1.5 : 1);
      }
    }

    // Loop band.
    if (p.loop && p.loop.end > t && p.loop.start < tTop) {
      const yTop = h - (p.loop.end - t) * pps;
      const yBot = h - (p.loop.start - t) * pps;
      g.globalAlpha = 0.08;
      g.fillStyle = p.c.accent;
      g.fillRect(0, yTop, w, yBot - yTop);
      g.globalAlpha = 0.45;
      g.fillRect(0, yTop, w, 2);
      g.fillRect(0, yBot - 2, w, 2);
      g.globalAlpha = 1;
    }

    // Notes in [t - maxLen, tTop): binary search on start, then walk forwards.
    const list = p.sorted.notes;
    let lo = 0;
    let hi = list.length;
    const from = t - p.sorted.maxLen;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (list[mid].start < from) lo = mid + 1;
      else hi = mid;
    }
    const showLabels = p.labels !== 'none';
    const ff = fontFamily.current;
    let lastFont = '';
    const layout = p.layout;
    const roundRect = typeof g.roundRect === 'function';
    for (let i = lo; i < list.length; i++) {
      const n = list[i];
      if (n.start >= tTop) break;
      if (n.end <= t) continue;
      const r = layout.rectOf(n.pitch);
      if (!r) continue;
      const top = h - (n.end - t) * pps;
      const nh = Math.max(4, (n.end - n.start) * pps - 1.5);
      const inset = r.black ? 0.5 : 1.5;
      const x = ox + r.x + inset;
      const nw = Math.max(3, r.w - inset * 2);
      const muted = p.muteHand === n.hand;
      g.fillStyle = muted ? p.c.textTertiary : n.hand === 'L' ? p.c.leftHand : p.c.rightHand;
      g.globalAlpha = muted ? 0.28 : 0.62 + n.velocity * 0.38;
      const rad = Math.min(6, r.w / 3, nh / 2);
      g.beginPath();
      if (roundRect) g.roundRect(x, top, nw, nh, rad);
      else g.rect(x, top, nw, nh);
      g.fill();
      if (showLabels && r.w >= 13 && nh >= 18) {
        const fs = Math.min(10, r.w * 0.5);
        const font = `700 ${fs}px ${ff}`;
        if (font !== lastFont) {
          g.font = font;
          lastFont = font;
        }
        g.globalAlpha = 1;
        g.fillStyle = '#FFFFFF';
        g.fillText(p.labelNames[n.pitch], x + nw / 2, top + nh - 3);
      }
    }
    g.globalAlpha = 1;

    // Hit line with a soft glow.
    if (glow.current) {
      g.globalAlpha = 0.25;
      g.fillStyle = glow.current;
      g.fillRect(0, h - HIT_GLOW, w, HIT_GLOW);
      g.globalAlpha = 1;
    }
    g.fillStyle = p.c.accent;
    g.fillRect(0, h - 2, w, 2);
  };

  const drawRef = useRef(draw);
  drawRef.current = draw;

  const setupContext = () => {
    const canvas = canvasRef.current;
    const g = canvas?.getContext('2d');
    if (!g) return;
    const { h } = size.current;
    const p = props.current;
    const grad = g.createLinearGradient(0, h - HIT_GLOW, 0, h);
    grad.addColorStop(0, hexToRgba(p.c.accent, 0));
    grad.addColorStop(1, p.c.accent);
    glow.current = grad;
    g.textAlign = 'center';
    g.textBaseline = 'bottom';
  };

  // Size the canvas to its box (device pixels) and keep it in sync.
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    fontFamily.current = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
    const apply = () => {
      const rect = wrap.getBoundingClientRect();
      const dpr = Math.min(3, window.devicePixelRatio || 1);
      const w = Math.max(0, rect.width);
      const h = Math.max(0, rect.height);
      if (w === size.current.w && h === size.current.h && dpr === size.current.dpr) return;
      size.current = { w, h, dpr };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      setupContext();
      buildStatic();
      drawRef.current();
    };
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(wrap);
    // devicePixelRatio changes (moving the window to another screen, browser zoom).
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`);
    mq.addEventListener?.('change', apply);
    return () => {
      ro.disconnect();
      mq.removeEventListener?.('change', apply);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild cached layers when the look changes; redraw on any prop change.
  useEffect(() => {
    setupContext();
    buildStatic();
    drawRef.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c, layout, width]);

  useEffect(() => {
    drawRef.current();
  }, [sorted, duration, windowSec, tempo, loop, muteHand, labelNames, labels]);

  // Draw on engine ticks. While playing these already arrive inside the engine's animation
  // frame, so drawing straight away avoids a frame of lag; seeks (pointer events) are
  // frame-aligned by the browser.
  useEffect(() => subscribe(() => drawRef.current()), [subscribe]);

  // ── Gestures: vertical drag scrubs (drag down = forward), wheel seeks, ctrl+wheel / pinch zooms. ──
  const drag = useRef<{ id: number; y0: number; active: boolean } | null>(null);
  const cb = useRef({ onScrubStart, onScrub, onScrubEnd, onWheelSeek, onZoom });
  cb.current = { onScrubStart, onScrub, onScrubEnd, onWheelSeek, onZoom };

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    let zoomAccum = 0;
    const onWheel = (e: WheelEvent) => {
      const { h } = size.current;
      if (!h) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        zoomAccum += e.deltaY;
        if (Math.abs(zoomAccum) > 40) {
          cb.current.onZoom?.(zoomAccum > 0 ? 1 : -1);
          zoomAccum = 0;
        }
        return;
      }
      const pps = h / props.current.windowSec;
      const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * h : e.deltaY;
      // Wheel down = later in the song, like scrolling a page.
      cb.current.onWheelSeek?.(px / pps);
    };
    wrap.addEventListener('wheel', onWheel, { passive: false });
    return () => wrap.removeEventListener('wheel', onWheel);
  }, []);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (drag.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag.current = { id: e.pointerId, y0: e.clientY, active: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const dy = e.clientY - d.y0;
    if (!d.active) {
      if (Math.abs(dy) < 6) return;
      d.active = true;
      d.y0 = e.clientY;
      cb.current.onScrubStart?.();
      return;
    }
    const { h } = size.current;
    if (h) cb.current.onScrub?.(dy / (h / props.current.windowSec));
  };
  const onPointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    if (d.active) cb.current.onScrubEnd?.();
  };

  return (
    <div
      ref={wrapRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      role="img"
      aria-label="Falling notes. Drag up or down to move through the song."
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: 'var(--rollBackground)',
        touchAction: 'none',
        cursor: 'ns-resize',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        ...style,
      }}
    >
      <canvas ref={canvasRef} style={{ position: 'absolute', left: 0, top: 0, display: 'block' }} />
    </div>
  );
}

export function EmptyRollHint({ text }: { text: string }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <Text variant="caption" color="textTertiary" align="center">
        {text}
      </Text>
    </div>
  );
}
