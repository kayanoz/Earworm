import { LinearGradient } from 'expo-linear-gradient';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { Fonts } from '@/constants/theme';
import { useColors, useIsDark } from '@/hooks/use-theme';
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
  onKeyPress?: (midi: number) => void;
}

function labelFor(midi: number, labels: NoteLabels, flats: boolean) {
  if (labels === 'solfege') return SOLFEGE[pc(midi)];
  return pcName(midi, flats);
}

const Key = memo(function Key({
  rect,
  height,
  highlight,
  label,
  cMarker,
  onPress,
}: {
  rect: KeyRect;
  height: number;
  highlight?: KeyHighlight;
  label?: string;
  cMarker?: string;
  onPress?: (midi: number) => void;
}) {
  const c = useColors();
  const dark = useIsDark();
  const color =
    highlight === 'L' ? c.leftHand : highlight === 'R' ? c.rightHand : highlight === 'example' ? c.accent : highlight === 'muted' ? c.textTertiary : null;
  const blackH = height * 0.62;
  const style = rect.black
    ? [styles.black, { left: rect.x, width: rect.w, height: blackH, backgroundColor: color ?? c.blackKey }]
    : [
        styles.white,
        {
          left: rect.x,
          width: rect.w,
          height,
          backgroundColor: color ?? c.whiteKey,
          borderColor: c.whiteKeyBorder,
        },
      ];
  return (
    <Pressable disabled={!onPress} onPressIn={() => onPress?.(rect.midi)} style={style} accessibilityElementsHidden importantForAccessibility="no">
      {!rect.black && !color && (
        <LinearGradient
          colors={dark ? ['rgba(0,0,0,0.18)', 'rgba(0,0,0,0)'] : ['rgba(20,40,48,0.08)', 'rgba(255,255,255,0)']}
          style={styles.whiteShade}
          pointerEvents="none"
        />
      )}
      {rect.black && !color && <View style={[styles.blackShine, { width: rect.w - 4 }]} pointerEvents="none" />}
      {label ? (
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { fontSize: Math.min(11, rect.w * 0.55), bottom: rect.black ? 4 : 6, color: rect.black || color ? '#FFFFFF' : c.textSecondary },
          ]}>
          {label}
        </Text>
      ) : cMarker ? (
        <Text numberOfLines={1} style={[styles.label, { fontSize: Math.min(9, rect.w * 0.5), bottom: 5, color: c.textTertiary }]}>
          {cMarker}
        </Text>
      ) : null}
    </Pressable>
  );
});

export function PianoKeyboard({ layout, height, active, labels = 'letters', useFlats = true, onKeyPress }: Props) {
  const c = useColors();
  const whites = layout.keys.filter((k) => !k.black);
  const blacks = layout.keys.filter((k) => k.black);
  const render = (k: KeyRect) => {
    const h = active.get(k.midi);
    const showLabel = labels !== 'none' && !!h && k.w >= 9;
    return (
      <Key
        key={k.midi}
        rect={k}
        height={height}
        highlight={h}
        label={showLabel ? labelFor(k.midi, labels, useFlats) : undefined}
        cMarker={!k.black && pc(k.midi) === 0 && k.w >= 10 ? `C${Math.floor(k.midi / 12) - 1}` : undefined}
        onPress={onKeyPress}
      />
    );
  };
  return (
    // Keys are absolutely positioned, so the container needs an explicit width or a centring parent collapses it to 0.
    <View style={[styles.container, { width: whites.length * layout.whiteWidth, height, backgroundColor: c.blackKey }]}>
      {whites.map(render)}
      {blacks.map(render)}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { position: 'relative', overflow: 'hidden' },
  white: {
    position: 'absolute',
    top: 0,
    borderRightWidth: StyleSheet.hairlineWidth * 2,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
    alignItems: 'center',
    overflow: 'hidden',
  },
  whiteShade: { position: 'absolute', top: 0, left: 0, right: 0, height: 10 },
  black: {
    position: 'absolute',
    top: 0,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    alignItems: 'center',
    zIndex: 2,
  },
  blackShine: { position: 'absolute', bottom: 3, height: 3, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.12)' },
  label: { position: 'absolute', fontFamily: Fonts.bold, textAlign: 'center' },
});
