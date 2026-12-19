import { LinearGradient } from "expo-linear-gradient";
import { memo, useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { Text } from "@/components/ui/text";
import { Fonts } from "@/constants/theme";
import { useColors } from "@/hooks/use-theme";
import type { KeyboardLayout } from "@/lib/keyboard-layout";
import { pcName } from "@/lib/music/notes";
import type { TempoResult } from "@/lib/music/tempo";
import type { NoteEvent } from "@/lib/music/types";
import type { LoopRange, MuteHand } from "@/hooks/use-playback";

const CHUNK = 6; // seconds per render chunk

interface Props {
  notes: NoteEvent[];
  layout: KeyboardLayout;
  width: number;
  height: number;
  duration: number;
  /** Seconds of look-ahead visible above the keyboard. */
  window: number;
  time: SharedValue<number>;
  /** JS-side time (≈10 Hz) used only to choose which chunks to mount. */
  coarseTime: number;
  tempo?: TempoResult;
  loop: LoopRange | null;
  muteHand: MuteHand;
  showLabels: boolean;
  useFlats: boolean;
  onScrubStart?: () => void;
  onScrub?: (deltaSeconds: number) => void;
  onScrubEnd?: () => void;
}

const Chunk = memo(function Chunk({
  index,
  notes,
  layout,
  pps,
  duration,
  tempo,
  muteHand,
  showLabels,
  useFlats,
  colors,
}: {
  index: number;
  notes: NoteEvent[];
  layout: KeyboardLayout;
  pps: number;
  duration: number;
  tempo?: TempoResult;
  muteHand: MuteHand;
  showLabels: boolean;
  useFlats: boolean;
  colors: ReturnType<typeof useColors>;
}) {
  const t0 = index * CHUNK;
  const t1 = t0 + CHUNK;
  const lines: { y: number; bar: boolean }[] = [];
  if (tempo && tempo.beat > 0.15) {
    const first = Math.ceil((t0 - tempo.offset) / tempo.beat);
    for (let k = first; tempo.offset + k * tempo.beat < t1; k++) {
      const t = tempo.offset + k * tempo.beat;
      if (t < 0 || t > duration) continue;
      lines.push({
        y: (duration - t) * pps,
        bar:
          ((k % tempo.beatsPerBar) + tempo.beatsPerBar) % tempo.beatsPerBar ===
          0,
      });
    }
  }
  return (
    <>
      {lines.map((l, i) => (
        <View
          key={`l${i}`}
          style={[
            styles.gridLine,
            {
              top: l.y,
              backgroundColor: l.bar ? colors.rollBarLine : colors.rollGrid,
              height: l.bar ? 1.5 : 1,
            },
          ]}
        />
      ))}
      {notes.map((n, i) => {
        const r = layout.rectOf(n.pitch);
        if (!r) return null;
        const top = (duration - n.end) * pps;
        const h = Math.max(4, (n.end - n.start) * pps - 1.5);
        const muted = muteHand === n.hand;
        const base = n.hand === "L" ? colors.leftHand : colors.rightHand;
        const inset = r.black ? 0.5 : 1.5;
        return (
          <View
            key={i}
            style={[
              styles.note,
              {
                top,
                left: r.x + inset,
                width: Math.max(3, r.w - inset * 2),
                height: h,
                backgroundColor: muted ? colors.textTertiary : base,
                opacity: muted ? 0.28 : 0.62 + n.velocity * 0.38,
                borderRadius: Math.min(6, r.w / 3),
              },
            ]}
          >
            {showLabels && r.w >= 13 && h >= 18 ? (
              <Text
                numberOfLines={1}
                style={[
                  styles.noteLabel,
                  { fontSize: Math.min(10, r.w * 0.5) },
                ]}
              >
                {pcName(n.pitch, useFlats)}
              </Text>
            ) : null}
          </View>
        );
      })}
    </>
  );
});

export function PianoRoll({
  notes,
  layout,
  width,
  height,
  duration,
  window,
  time,
  coarseTime,
  tempo,
  loop,
  muteHand,
  showLabels,
  useFlats,
  onScrubStart,
  onScrub,
  onScrubEnd,
}: Props) {
  const c = useColors();
  const pps = height / window;
  const contentHeight = Math.max(height, duration * pps);

  const chunks = useMemo(() => {
    const out: NoteEvent[][] = [];
    for (const n of notes) {
      const i = Math.floor(n.start / CHUNK);
      (out[i] ??= []).push(n);
    }
    return out;
  }, [notes]);

  const first = Math.max(0, Math.floor((coarseTime - 2) / CHUNK) - 1);
  const last = Math.floor((coarseTime + window + 2) / CHUNK) + 1;
  const visible: number[] = [];
  for (let i = first; i <= last; i++) visible.push(i);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: height - (duration - time.value) * pps }],
  }));

  // Background lanes for black keys (static).
  const lanes = useMemo(() => layout.keys.filter((k) => k.black), [layout]);
  const octaveLines = useMemo(
    () =>
      layout.keys.filter(
        (k) => !k.black && (k.midi % 12 === 0 || k.midi % 12 === 5),
      ),
    [layout],
  );

  /** Dragging down pulls the notes down = moves forward in time. Reports the cumulative delta (s). */
  const pan = usePanGesture({
    runOnJS: true,
    activeOffsetY: [-6, 6],
    failOffsetX: [-14, 14],
    onActivate: () => onScrubStart?.(),
    onUpdate: (e) => onScrub?.(e.translationY / pps),
    onDeactivate: () => onScrubEnd?.(),
  });

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[
          styles.container,
          { width, height, backgroundColor: c.rollBackground },
        ]}
      >
        {lanes.map((k) => (
          <View
            key={k.midi}
            style={[
              styles.lane,
              {
                left: k.x,
                width: k.w,
                backgroundColor: c.rollGrid,
                opacity: 0.55,
              },
            ]}
          />
        ))}
        {octaveLines.map((k) => (
          <View
            key={k.midi}
            style={[
              styles.vLine,
              {
                left: k.x,
                backgroundColor: k.midi % 12 === 0 ? c.rollBarLine : c.rollGrid,
              },
            ]}
          />
        ))}
        <Animated.View
          style={[
            styles.content,
            { height: contentHeight, width },
            animatedStyle,
          ]}
        >
          {loop ? (
            <View
              style={[
                styles.loop,
                {
                  top: (duration - loop.end) * pps,
                  height: (loop.end - loop.start) * pps,
                  backgroundColor: c.accent,
                  borderColor: c.accent,
                },
              ]}
            />
          ) : null}
          {visible.map((i) => (
            <View key={i} style={StyleSheet.absoluteFill} pointerEvents="none">
              <Chunk
                index={i}
                notes={chunks[i] ?? []}
                layout={layout}
                pps={pps}
                duration={duration}
                tempo={tempo}
                muteHand={muteHand}
                showLabels={showLabels}
                useFlats={useFlats}
                colors={c}
              />
            </View>
          ))}
        </Animated.View>
        <LinearGradient
          colors={["transparent", c.accent]}
          start={{ x: 0, y: 0 }}
          end={{ x: 0, y: 1 }}
          style={styles.hitGlow}
          pointerEvents="none"
        />
        <View
          style={[styles.hitLine, { backgroundColor: c.accent }]}
          pointerEvents="none"
        />
      </View>
    </GestureDetector>
  );
}

export function EmptyRollHint({ text }: { text: string }) {
  return (
    <View style={styles.hint}>
      <Text variant="caption" color="textTertiary" align="center">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: "hidden" },
  content: { position: "absolute", left: 0, top: 0 },
  lane: { position: "absolute", top: 0, bottom: 0 },
  vLine: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: StyleSheet.hairlineWidth * 2,
  },
  gridLine: { position: "absolute", left: 0, right: 0 },
  note: {
    position: "absolute",
    alignItems: "center",
    justifyContent: "flex-end",
    overflow: "hidden",
  },
  noteLabel: { color: "#FFFFFF", fontFamily: Fonts.bold, marginBottom: 2 },
  loop: {
    position: "absolute",
    left: 0,
    right: 0,
    opacity: 0.08,
    borderTopWidth: 2,
    borderBottomWidth: 2,
  },
  hitGlow: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: 18,
    opacity: 0.25,
  },
  hitLine: { position: "absolute", left: 0, right: 0, bottom: 0, height: 2 },
  hint: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
});
