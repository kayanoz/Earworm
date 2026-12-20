import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

import { useColors } from '@/hooks/use-theme';

/** Semantic icon names → SF Symbols (iOS) + Material Symbols (Android). */
const ICONS = {
  play: { ios: 'play.fill', android: 'play_arrow' },
  pause: { ios: 'pause.fill', android: 'pause' },
  add: { ios: 'plus', android: 'add' },
  import: { ios: 'square.and.arrow.down', android: 'upload_file' },
  music: { ios: 'music.note', android: 'music_note' },
  library: { ios: 'music.note.list', android: 'library_music' },
  learn: { ios: 'graduationcap', android: 'school' },
  settings: { ios: 'gearshape', android: 'settings' },
  back: { ios: 'chevron.left', android: 'arrow_back' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'keyboard_arrow_down' },
  more: { ios: 'ellipsis', android: 'more_vert' },
  loop: { ios: 'repeat', android: 'repeat' },
  speed: { ios: 'gauge.with.dots.needle.50percent', android: 'speed' },
  back5: { ios: 'gobackward.5', android: 'replay_5' },
  fwd5: { ios: 'goforward.5', android: 'forward_5' },
  restart: { ios: 'backward.end.fill', android: 'skip_previous' },
  sparkles: { ios: 'sparkles', android: 'auto_awesome' },
  trash: { ios: 'trash', android: 'delete' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  bell: { ios: 'bell', android: 'notifications' },
  moon: { ios: 'moon', android: 'dark_mode' },
  sun: { ios: 'sun.max', android: 'light_mode' },
  auto: { ios: 'circle.lefthalf.filled', android: 'contrast' },
  check: { ios: 'checkmark', android: 'check' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle' },
  close: { ios: 'xmark', android: 'close' },
  info: { ios: 'info.circle', android: 'info' },
  star: { ios: 'star.fill', android: 'star' },
  heart: { ios: 'heart.fill', android: 'favorite' },
  search: { ios: 'magnifyingglass', android: 'search' },
  piano: { ios: 'pianokeys', android: 'piano' },
  waveform: { ios: 'waveform', android: 'graphic_eq' },
  bulb: { ios: 'lightbulb', android: 'lightbulb' },
  hand: { ios: 'hand.raised', android: 'back_hand' },
  speaker: { ios: 'speaker.wave.2', android: 'volume_up' },
  tune: { ios: 'slider.horizontal.3', android: 'tune' },
  clock: { ios: 'clock', android: 'schedule' },
  help: { ios: 'questionmark.circle', android: 'help' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh' },
  download: { ios: 'arrow.down.circle', android: 'file_download' },
  headphones: { ios: 'headphones', android: 'headphones' },
  edit: { ios: 'pencil', android: 'edit' },
  error: { ios: 'exclamationmark.triangle', android: 'error' },
  tips: { ios: 'lightbulb.max', android: 'tips_and_updates' },
  tap: { ios: 'hand.tap', android: 'touch_app' },
  swap: { ios: 'arrow.left.arrow.right', android: 'swap_horiz' },
  queue: { ios: 'list.bullet', android: 'queue_music' },
  link: { ios: 'link', android: 'link' },
  video: { ios: 'film', android: 'movie' },
} as const satisfies Record<string, { ios: string; android: string }>;

export type IconName = keyof typeof ICONS;

interface Props {
  name: IconName;
  size?: number;
  color?: ColorValue;
  style?: StyleProp<ViewStyle>;
  weight?: SymbolViewProps['weight'];
}

export function Icon({ name, size = 22, color, style, weight }: Props) {
  const c = useColors();
  const def = ICONS[name];
  return (
    <SymbolView
      name={{ ios: def.ios as never, android: def.android as never, web: def.android as never }}
      size={size}
      tintColor={(color ?? c.text) as string}
      weight={weight}
      style={[{ width: size, height: size }, style]}
    />
  );
}
