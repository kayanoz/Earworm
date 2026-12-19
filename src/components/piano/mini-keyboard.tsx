import { useMemo, useState } from 'react';
import { View } from 'react-native';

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
  const [width, setWidth] = useState(0);
  const labels = useSettings((s) => s.noteLabels);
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
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height, borderRadius: 10, overflow: 'hidden' }}>
      {width > 0 ? (
        <PianoKeyboard
          layout={layout}
          height={height}
          active={active}
          labels={labels === 'none' ? 'letters' : labels}
          useFlats={useFlats}
          onKeyPress={playable ? (m) => synth.playNow(m, 0.8, 0.7) : undefined}
        />
      ) : null}
    </View>
  );
}

/** Play a list of chord/notes steps through the synth. */
export function playSteps(steps: number[][], options: { arpeggiate?: boolean; gap?: number } = {}) {
  const gap = options.gap ?? (options.arpeggiate ? 0.22 : 0.9);
  steps.forEach((notes, i) => {
    notes.forEach((m, j) => synth.playNow(m, options.arpeggiate ? 0.5 : gap * 0.95, 0.68, i * gap + j * 0.012));
  });
}
