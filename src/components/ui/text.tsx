import { StyleSheet, Text as RNText, type TextProps } from 'react-native';

import { Fonts, type Palette } from '@/constants/theme';
import { useColors } from '@/hooks/use-theme';

export type TextVariant = 'hero' | 'display' | 'title' | 'headline' | 'body' | 'callout' | 'caption' | 'label' | 'overline' | 'mono';

type Props = TextProps & {
  variant?: TextVariant;
  color?: keyof Palette;
  align?: 'left' | 'center' | 'right';
};

export function Text({ variant = 'body', color = 'text', align, style, ...rest }: Props) {
  const c = useColors();
  return <RNText {...rest} style={[styles[variant], { color: c[color] }, align && { textAlign: align }, style]} />;
}

const styles = StyleSheet.create({
  hero: { fontFamily: Fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  display: { fontFamily: Fonts.display, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 },
  title: { fontFamily: Fonts.displaySemi, fontSize: 22, lineHeight: 28, letterSpacing: -0.3 },
  headline: { fontFamily: Fonts.semibold, fontSize: 17, lineHeight: 23, letterSpacing: -0.2 },
  body: { fontFamily: Fonts.body, fontSize: 15, lineHeight: 22 },
  callout: { fontFamily: Fonts.medium, fontSize: 14, lineHeight: 20 },
  caption: { fontFamily: Fonts.body, fontSize: 12.5, lineHeight: 17 },
  label: { fontFamily: Fonts.semibold, fontSize: 13, lineHeight: 17 },
  overline: { fontFamily: Fonts.bold, fontSize: 11, lineHeight: 14, letterSpacing: 1.1, textTransform: 'uppercase' },
  mono: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: 18 },
});
