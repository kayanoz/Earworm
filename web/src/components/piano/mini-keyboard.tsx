'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

import { PianoKeyboard, type KeyHighlight } from '@/components/piano/keyboard';
import { fitRange, layoutKeyboard } from '@/lib/keyboard-layout';
import type { Hand } from '@/lib/music/types';
import { synth } from '@/services/synth';
import { useSettings } from '@/store/settings';

interface Props {
  notes: number[];
  hands?: Map<number, Hand>;
  height?: number;
  useFlats?: boolean;
  minSpan?: number;
  /** Tapping keys plays them. */
  playable?: boolean;
}

/** A small, static keyboard diagram highlighting a voicing or lick. */
export function MiniKeyboard({ notes, hands, height = 64, useFlats = true, minSpan = 17, playable = true }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const labels = useSettings((s) => s.noteLabels);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);
  const { low, high } = useMemo(() => {
    if (!notes.length) return { low: 48, high: 71 };
    return fitRange(Math.min(...notes), Math.max(...notes), minSpan);
  }, [notes, minSpan]);
  const layout = useMemo(() => layoutKeyboard(low, high, width), [low, high, width]);
  const active = useMemo(() => {
    const m = new Map<number, KeyHighlight>();
    for (const n of notes) m.set(n, hands?.get(n) ?? 'example');
    return m;
  }, [notes, hands]);
  return (
    <div ref={ref} style={{ height, borderRadius: 10, overflow: 'hidden', width: '100%' }}>
      {width > 0 ? (
        <PianoKeyboard
          layout={layout}
          height={height}
          active={active}
          labels={labels === 'none' ? 'letters' : labels}
          useFlats={useFlats}
          onKeyPress={
            playable
              ? (m) => {
                  void synth.resume();
                  synth.playNow(m, 0.8, 0.7);
                }
              : undefined
          }
        />
      ) : null}
    </div>
  );
}

/** Play a list of chord/notes steps through the synth. Call from a user gesture (iOS). */
export function playSteps(steps: number[][], options: { arpeggiate?: boolean; gap?: number } = {}) {
  void synth.resume();
  const gap = options.gap ?? (options.arpeggiate ? 0.22 : 0.9);
  steps.forEach((notes, i) => {
    notes.forEach((m, j) => synth.playNow(m, options.arpeggiate ? 0.5 : gap * 0.95, 0.68, i * gap + j * 0.012));
  });
}
