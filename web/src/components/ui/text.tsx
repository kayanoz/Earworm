'use client';

import type { CSSProperties, ElementType, HTMLAttributes, ReactNode } from 'react';

import { Fonts, type Palette } from '@/constants/theme';

export type TextVariant = 'hero' | 'display' | 'title' | 'headline' | 'body' | 'callout' | 'caption' | 'label' | 'overline' | 'mono';

type Props = Omit<HTMLAttributes<HTMLElement>, 'color' | 'style'> & {
  variant?: TextVariant;
  /** Palette key (e.g. "textSecondary"). Defaults to "text". */
  color?: keyof Palette;
  align?: 'left' | 'center' | 'right';
  style?: CSSProperties;
  /** Element to render; defaults to <span> (block-level). */
  as?: ElementType;
  /** Clamp to N lines with an ellipsis, like RN's numberOfLines. */
  numberOfLines?: number;
  children?: ReactNode;
  htmlFor?: string;
};

export const TEXT_STYLES: Record<TextVariant, CSSProperties> = {
  hero: { fontFamily: Fonts.display, fontWeight: 700, fontSize: 34, lineHeight: '40px', letterSpacing: -0.8 },
  display: { fontFamily: Fonts.display, fontWeight: 700, fontSize: 28, lineHeight: '34px', letterSpacing: -0.6 },
  title: { fontFamily: Fonts.displaySemi, fontWeight: 600, fontSize: 22, lineHeight: '28px', letterSpacing: -0.3 },
  headline: { fontFamily: Fonts.semibold, fontWeight: 600, fontSize: 17, lineHeight: '23px', letterSpacing: -0.2 },
  body: { fontFamily: Fonts.body, fontWeight: 400, fontSize: 15, lineHeight: '22px' },
  callout: { fontFamily: Fonts.medium, fontWeight: 500, fontSize: 14, lineHeight: '20px' },
  caption: { fontFamily: Fonts.body, fontWeight: 400, fontSize: 12.5, lineHeight: '17px' },
  label: { fontFamily: Fonts.semibold, fontWeight: 600, fontSize: 13, lineHeight: '17px' },
  overline: { fontFamily: Fonts.bold, fontWeight: 700, fontSize: 11, lineHeight: '14px', letterSpacing: 1.1, textTransform: 'uppercase' },
  mono: { fontFamily: Fonts.mono, fontSize: 13, lineHeight: '18px' },
};

function clampStyle(n?: number): CSSProperties | undefined {
  if (!n) return undefined;
  if (n === 1) return { overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', minWidth: 0 };
  return { overflow: 'hidden', display: '-webkit-box', WebkitLineClamp: n, WebkitBoxOrient: 'vertical', minWidth: 0 };
}

export function Text({ variant = 'body', color = 'text', align, style, as, numberOfLines, ...rest }: Props) {
  const Tag = (as ?? 'span') as ElementType;
  return (
    <Tag
      {...rest}
      style={{
        display: 'block',
        margin: 0,
        ...TEXT_STYLES[variant],
        color: `var(--${color})`,
        ...(align ? { textAlign: align } : null),
        ...clampStyle(numberOfLines),
        ...style,
      }}
    />
  );
}
