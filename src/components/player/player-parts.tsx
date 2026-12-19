import { memo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

import { MiniKeyboard } from "@/components/piano/mini-keyboard";
import { Button, IconButton } from "@/components/ui/button";
import { Icon, type IconName } from "@/components/ui/icon";
import { Badge, Card, Chip } from "@/components/ui/surface";
import { Text } from "@/components/ui/text";
import { Fonts, Radius, Spacing, type Palette } from "@/constants/theme";
import { useColors } from "@/hooks/use-theme";
import type { ChordSegment, Moment, MomentKind } from "@/lib/music/analysis";
import { CONCEPT_BY_ID } from "@/lib/music/concepts";
import type { HarmonicFunction } from "@/lib/music/key";
import { formatTime } from "@/lib/music/notes";
import type { LoopRange } from "@/hooks/use-playback";

export function functionColor(fn: HarmonicFunction, c: Palette): string {
  return fn === "tonic"
    ? c.success
    : fn === "predominant"
      ? c.accent
      : fn === "dominant"
        ? c.pink
        : c.warning;
}

export const FUNCTION_LABEL: Record<HarmonicFunction, string> = {
  tonic: "Tonic",
  predominant: "Predominant",
  dominant: "Dominant",
  chromatic: "Colour",
};

export const KIND_META: Record<
  MomentKind,
  {
    label: string;
    icon: IconName;
    tone: "accent" | "pink" | "success" | "warning" | "neutral";
  }
> = {
  progression: { label: "Progression", icon: "queue", tone: "accent" },
  chord: { label: "Chord", icon: "piano", tone: "pink" },
  voicing: { label: "Voicing", icon: "hand", tone: "success" },
  lick: { label: "Lick", icon: "sparkles", tone: "warning" },
  technique: { label: "Technique", icon: "tap", tone: "neutral" },
};

/** Big live chord readout at the top of the player. */
export const NowChord = memo(function NowChord({
  current,
  next,
  onPress,
}: {
  current: ChordSegment | null;
  next: ChordSegment | null;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      disabled={!current}
      accessibilityRole="button"
      accessibilityLabel={
        current
          ? `Current chord ${current.symbol}, ${current.roman}. Tap for an explanation.`
          : "No chord"
      }
      style={({ pressed }) => [
        styles.nowChord,
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          opacity: pressed ? 0.8 : 1,
        },
      ]}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.rowCenter}>
          <Text
            style={[styles.chordName, { color: c.text }]}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {current?.symbol ?? "—"}
          </Text>
          {current ? (
            <View style={[styles.numeral, { backgroundColor: c.accentSoft }]}>
              <Text
                variant="label"
                style={{ color: c.accentText, fontFamily: Fonts.bold }}
              >
                {current.roman}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={[styles.rowCenter, { marginTop: 2 }]}>
          {current ? (
            <>
              <View
                style={[
                  styles.fnDot,
                  { backgroundColor: functionColor(current.fn, c) },
                ]}
              />
              <Text variant="caption" color="textSecondary">
                {FUNCTION_LABEL[current.fn]}
              </Text>
            </>
          ) : (
            <Text variant="caption" color="textSecondary">
              Press play to follow the harmony
            </Text>
          )}
          {next ? (
            <Text
              variant="caption"
              color="textTertiary"
              numberOfLines={1}
              style={{ flexShrink: 1 }}
            >
              {"  ·  next "}
              <Text
                variant="caption"
                color="textSecondary"
                style={{ fontFamily: Fonts.semibold }}
              >
                {next.symbol}
              </Text>
            </Text>
          ) : null}
        </View>
      </View>
      {current ? (
        <View style={[styles.why, { borderColor: c.border }]}>
          <Icon name="bulb" size={16} color={c.accentText} />
          <Text variant="label" color="accentText">
            Why?
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
});

/** Live "teacher commentary" when the playhead is inside an important moment. */
export function MomentBanner({
  moment,
  onPress,
}: {
  moment: Moment | null;
  onPress: (m: Moment) => void;
}) {
  const c = useColors();
  if (!moment) return <View style={styles.bannerPlaceholder} />;
  const meta = KIND_META[moment.kind];
  return (
    <Animated.View
      key={moment.id}
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(150)}
    >
      <Pressable
        onPress={() => onPress(moment)}
        accessibilityRole="button"
        accessibilityLabel={`${moment.title}. Tap to learn more.`}
        style={[styles.banner, { backgroundColor: c.accentSoft }]}
      >
        <Icon name={meta.icon} size={16} color={c.accentText} />
        <Text
          variant="label"
          numberOfLines={1}
          style={{ color: c.accentText, flex: 1 }}
        >
          {moment.title}
        </Text>
        <Text variant="caption" color="accentText">
          Explain
        </Text>
        <Icon name="chevronRight" size={14} color={c.accentText} />
      </Pressable>
    </Animated.View>
  );
}

/** Song map: chord blocks coloured by function, moment dots, loop band and a draggable playhead. */
export function Timeline({
  duration,
  chords,
  moments,
  time,
  loop,
  onSeek,
  onScrubStart,
  onScrubEnd,
}: {
  duration: number;
  chords: ChordSegment[];
  moments: Moment[];
  time: SharedValue<number>;
  loop: LoopRange | null;
  onSeek: (t: number) => void;
  onScrubStart: () => void;
  onScrubEnd: () => void;
}) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const toTime = (x: number) =>
    width > 0 ? (Math.max(0, Math.min(width, x)) / width) * duration : 0;
  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => {
      onScrubStart();
      onSeek(toTime(e.x));
    },
    onUpdate: (e) => onSeek(toTime(e.x)),
    onFinalize: () => onScrubEnd(),
  });

  const playhead = useAnimatedStyle(() => ({
    transform: [
      {
        translateX:
          duration > 0
            ? (Math.min(duration, time.value) / duration) * width
            : 0,
      },
    ],
  }));
  const fill = useAnimatedStyle(() => ({
    width:
      duration > 0 ? (Math.min(duration, time.value) / duration) * width : 0,
  }));

  const important = moments.filter((m) => m.importance >= 0.7);

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={styles.timeline}
        accessibilityRole="adjustable"
        accessibilityLabel="Song position"
      >
        <View
          pointerEvents="none"
          style={[styles.track, { backgroundColor: c.surfaceAlt }]}
        >
          {width > 0 &&
            chords.map((ch) => (
              <View
                key={ch.index}
                style={{
                  position: "absolute",
                  left: (ch.start / duration) * width,
                  width: Math.max(
                    1,
                    ((ch.end - ch.start) / duration) * width - 1,
                  ),
                  top: 0,
                  bottom: 0,
                  backgroundColor: functionColor(ch.fn, c),
                  opacity: 0.22,
                }}
              />
            ))}
          <Animated.View
            style={[styles.fill, { backgroundColor: c.accent }, fill]}
          />
        </View>
        {loop && width > 0 ? (
          <View
            pointerEvents="none"
            style={[
              styles.loopBand,
              {
                left: (loop.start / duration) * width,
                width: ((loop.end - loop.start) / duration) * width,
                borderColor: c.accent,
              },
            ]}
          />
        ) : null}
        {width > 0 &&
          important.map((m) => (
            <View
              key={m.id}
              pointerEvents="none"
              style={[
                styles.momentDot,
                {
                  left: (m.start / duration) * width - 3,
                  backgroundColor: c.pink,
                },
              ]}
            />
          ))}
        <Animated.View pointerEvents="none" style={[styles.playhead, playhead]}>
          <View
            style={[
              styles.knob,
              { backgroundColor: c.accent, borderColor: c.surface },
            ]}
          />
        </Animated.View>
      </View>
    </GestureDetector>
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
  const c = useColors();
  const [open, setOpen] = useState(!!highlighted);
  const meta = KIND_META[moment.kind];
  const concept = CONCEPT_BY_ID[moment.conceptId];
  return (
    <Card
      style={[
        { gap: Spacing.sm },
        highlighted && { borderColor: c.accent, borderWidth: 1.5 },
      ]}
    >
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ gap: 6 }}
      >
        <View style={styles.rowBetween}>
          <View style={styles.rowCenter}>
            <Badge label={meta.label} tone={meta.tone} />
            <Text variant="caption" color="textTertiary">
              {formatTime(moment.start)}
            </Text>
          </View>
          <Icon
            name="chevronDown"
            size={18}
            color={c.textTertiary}
            style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
          />
        </View>
        <Text variant="headline">{moment.title}</Text>
        {moment.chords ? (
          <Text
            variant="callout"
            style={{ color: c.accentText, fontFamily: Fonts.semibold }}
          >
            {moment.chords}
          </Text>
        ) : null}
        {moment.numerals ? (
          <Text variant="caption" color="textSecondary">
            {moment.numerals}
          </Text>
        ) : null}
        <Text
          variant="callout"
          color="textSecondary"
          numberOfLines={open ? undefined : 2}
        >
          {moment.explanation.join(" ")}
        </Text>
      </Pressable>
      {open ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          style={{ gap: Spacing.md }}
        >
          {moment.notes && moment.notes.length ? (
            <MiniKeyboard
              notes={Array.from(new Set(moment.notes))}
              height={60}
            />
          ) : null}
          {moment.tip ? (
            <View style={[styles.tip, { backgroundColor: c.warningSoft }]}>
              <Icon name="bulb" size={16} color={c.warning} />
              <Text variant="caption" style={{ flex: 1, color: c.text }}>
                {moment.tip}
              </Text>
            </View>
          ) : null}
        </Animated.View>
      ) : null}
      <View style={styles.actions}>
        <Button
          title="Play"
          icon="play"
          size="sm"
          variant="secondary"
          onPress={onPlay}
        />
        <Button
          title="Loop"
          icon="loop"
          size="sm"
          variant="ghost"
          onPress={onLoop}
        />
        {concept ? (
          <Button
            title="Lesson"
            icon="learn"
            size="sm"
            variant="ghost"
            onPress={onLearn}
          />
        ) : null}
      </View>
    </Card>
  );
}

export function StatTile({ label, value }: { label: string; value: string }) {
  const c = useColors();
  return (
    <View style={[styles.stat, { backgroundColor: c.surfaceAlt }]}>
      <Text variant="caption" color="textSecondary">
        {label}
      </Text>
      <Text variant="headline" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </Text>
    </View>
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
  const c = useColors();
  return (
    <View
      style={[styles.segmented, { backgroundColor: c.surfaceAlt }]}
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
    >
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={o.label}
            style={[
              styles.segment,
              selected && { backgroundColor: c.surface, shadowColor: c.shadow },
            ]}
          >
            {o.icon ? (
              <Icon
                name={o.icon}
                size={14}
                color={selected ? c.accentText : c.textSecondary}
              />
            ) : null}
            <Text
              variant="caption"
              style={{
                color: selected ? c.accentText : c.textSecondary,
                fontFamily: Fonts.semibold,
              }}
              numberOfLines={1}
            >
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PlayButton({
  playing,
  onPress,
  disabled,
}: {
  playing: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  const c = useColors();
  return (
    <IconButton
      icon={playing ? "pause" : "play"}
      label={playing ? "Pause" : "Play"}
      onPress={onPress}
      tone="accent"
      size={64}
      disabled={disabled}
      style={{
        shadowColor: c.accent,
        shadowOpacity: 0.45,
        shadowRadius: 14,
        shadowOffset: { width: 0, height: 6 },
        elevation: 6,
      }}
    />
  );
}

export function ChordChip({
  seg,
  active,
  onPress,
}: {
  seg: ChordSegment;
  active: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${seg.symbol}, ${seg.roman}, at ${formatTime(seg.start)}`}
      style={[
        styles.chordChip,
        {
          backgroundColor: active ? c.accentSoft : c.surface,
          borderColor: active ? c.accent : c.border,
        },
      ]}
    >
      <View
        style={[styles.fnBar, { backgroundColor: functionColor(seg.fn, c) }]}
      />
      <Text
        variant="headline"
        numberOfLines={1}
        style={{ color: active ? c.accentText : c.text }}
      >
        {seg.symbol}
      </Text>
      <Text variant="caption" color="textSecondary" numberOfLines={1}>
        {seg.roman}
      </Text>
    </Pressable>
  );
}

export { Chip };

const styles = StyleSheet.create({
  rowCenter: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  nowChord: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: 10,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  chordName: {
    fontFamily: Fonts.display,
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: -0.6,
    flexShrink: 1,
  },
  numeral: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  fnDot: { width: 8, height: 8, borderRadius: 4 },
  why: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    height: 32,
    borderRadius: Radius.pill,
    borderWidth: 1,
  },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: Spacing.md,
    height: 34,
    borderRadius: Radius.pill,
  },
  bannerPlaceholder: { height: 34 },
  timeline: { height: 30, justifyContent: "center" },
  track: { height: 8, borderRadius: 4, overflow: "hidden" },
  fill: { position: "absolute", left: 0, top: 0, bottom: 0, opacity: 0.85 },
  loopBand: {
    position: "absolute",
    top: 6,
    height: 18,
    borderWidth: 1.5,
    borderRadius: 5,
  },
  momentDot: {
    position: "absolute",
    top: 2,
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  playhead: {
    position: "absolute",
    left: -9,
    top: 6,
    width: 18,
    height: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  knob: { width: 18, height: 18, borderRadius: 9, borderWidth: 3 },
  tip: {
    flexDirection: "row",
    gap: 8,
    padding: Spacing.md,
    borderRadius: Radius.md,
    alignItems: "flex-start",
  },
  actions: { flexDirection: "row", gap: Spacing.sm, flexWrap: "wrap" },
  stat: {
    flex: 1,
    minWidth: 90,
    padding: Spacing.md,
    borderRadius: Radius.md,
    gap: 2,
  },
  segmented: {
    flexDirection: "row",
    borderRadius: Radius.pill,
    padding: 3,
    gap: 2,
  },
  segment: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: Radius.pill,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
  },
  chordChip: {
    width: 88,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: Radius.md,
    borderWidth: 1,
    gap: 1,
    overflow: "hidden",
  },
  fnBar: { position: "absolute", left: 0, top: 0, bottom: 0, width: 3 },
});
