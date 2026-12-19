import { Platform } from 'react-native';

/**
 * Earworm design tokens.
 *
 * Brand: an electric violet → magenta gradient (the "earworm glow"), sitting on
 * deep aubergine darks or soft lavender-tinted lights. Left hand = violet,
 * right hand = pink, so the two hands are always readable at a glance.
 */

export const Brand = {
  violet: '#7C3AED',
  violetBright: '#8B5CF6',
  violetSoft: '#A78BFA',
  pink: '#EC4899',
  pinkSoft: '#F472B6',
  magenta: '#D946EF',
  gradient: ['#7C3AED', '#C026D3', '#EC4899'] as const,
};

export const Colors = {
  light: {
    background: '#F7F5FB',
    surface: '#FFFFFF',
    surfaceAlt: '#F1EDF8',
    elevated: '#FFFFFF',
    border: '#E6E0F0',
    text: '#17131F',
    textSecondary: '#5F5A70',
    textTertiary: '#8E89A0',
    accent: '#7C3AED',
    accentText: '#6D28D9',
    accentSoft: '#EDE6FD',
    onAccent: '#FFFFFF',
    pink: '#DB2777',
    pinkSoft: '#FCE7F3',
    success: '#059669',
    successSoft: '#D1FAE5',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    leftHand: '#7C3AED',
    rightHand: '#EC4899',
    whiteKey: '#FFFFFF',
    whiteKeyBorder: '#D9D3E6',
    blackKey: '#1D1A26',
    rollBackground: '#F1EDF8',
    rollGrid: '#E3DCEF',
    rollBarLine: '#CFC5E3',
    overlay: 'rgba(23, 19, 31, 0.55)',
    shadow: '#2A1A4A',
  },
  dark: {
    background: '#0C0A12',
    surface: '#16131F',
    surfaceAlt: '#1E1A2A',
    elevated: '#221D30',
    border: '#2C263B',
    text: '#F4F1FA',
    textSecondary: '#ABA5BE',
    textTertiary: '#77718A',
    accent: '#8B5CF6',
    accentText: '#C4B5FD',
    accentSoft: '#2A2045',
    onAccent: '#FFFFFF',
    pink: '#F472B6',
    pinkSoft: '#3A1A2E',
    success: '#34D399',
    successSoft: '#0F2E24',
    warning: '#FBBF24',
    warningSoft: '#33270B',
    danger: '#F87171',
    dangerSoft: '#3A1517',
    leftHand: '#A78BFA',
    rightHand: '#F472B6',
    whiteKey: '#ECE8F4',
    whiteKeyBorder: '#B9B2C9',
    blackKey: '#0B0910',
    rollBackground: '#0F0D16',
    rollGrid: '#1A1724',
    rollBarLine: '#2A2438',
    overlay: 'rgba(0, 0, 0, 0.7)',
    shadow: '#000000',
  },
} as const;

export type Palette = { [K in keyof (typeof Colors)['light']]: string };

export const Fonts = {
  display: 'Sora_700Bold',
  displaySemi: 'Sora_600SemiBold',
  body: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  mono: Platform.select({ ios: 'Menlo', default: 'monospace' }),
};

export const Spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const MaxContentWidth = 720;
