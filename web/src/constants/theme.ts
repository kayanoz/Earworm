

/**
 * Earworm design tokens.
 *
 * Brand: a "studio teal" – the cool glow of pro audio gear – on neutral near-black darks
 * or clean grey lights. Left hand = teal, right hand = coral orange, so the two hands are
 * always readable at a glance. Chord function: teal tonic (home), sky predominant,
 * coral dominant (tension), amber for chromatic colour.
 */

export const Brand = {
  teal: '#0D9488',
  tealBright: '#14B8A6',
  tealSoft: '#5EEAD4',
  tealDeep: '#0F766E',
  sky: '#0EA5E9',
  coral: '#FB923C',
  /** Hero cards and primary buttons. Dark enough for white text. */
  gradient: ['#0E7490', '#0D9488', '#0F9F8F'] as const,
};

export const Colors = {
  light: {
    background: '#F5F7F8',
    surface: '#FFFFFF',
    surfaceAlt: '#EEF2F3',
    elevated: '#FFFFFF',
    border: '#DFE5E8',
    text: '#0F1416',
    textSecondary: '#55616A',
    textTertiary: '#87929A',
    accent: '#0D9488',
    accentText: '#0F766E',
    accentSoft: '#D5F2EE',
    onAccent: '#FFFFFF',
    coral: '#EA580C',
    coralSoft: '#FFEDD5',
    sky: '#0284C7',
    skySoft: '#E0F2FE',
    success: '#16A34A',
    successSoft: '#DCFCE7',
    warning: '#B45309',
    warningSoft: '#FEF3C7',
    danger: '#DC2626',
    dangerSoft: '#FEE2E2',
    leftHand: '#0D9488',
    rightHand: '#EA580C',
    whiteKey: '#FFFFFF',
    whiteKeyBorder: '#D3DADE',
    blackKey: '#15191C',
    rollBackground: '#EEF2F3',
    rollGrid: '#E0E6E9',
    rollBarLine: '#C9D2D7',
    overlay: 'rgba(10, 15, 18, 0.55)',
    shadow: '#0B2226',
  },
  dark: {
    background: '#0A0D0F',
    surface: '#12171A',
    surfaceAlt: '#182024',
    elevated: '#1C2529',
    border: '#253035',
    text: '#EEF3F4',
    textSecondary: '#A3AFB5',
    textTertiary: '#6E7A80',
    accent: '#14B8A6',
    accentText: '#5EEAD4',
    accentSoft: '#0F2E2B',
    onAccent: '#042F2E',
    coral: '#FB923C',
    coralSoft: '#3A2112',
    sky: '#38BDF8',
    skySoft: '#0C2A3A',
    success: '#4ADE80',
    successSoft: '#0E2A1A',
    warning: '#FBBF24',
    warningSoft: '#33270B',
    danger: '#F87171',
    dangerSoft: '#3A1517',
    leftHand: '#2DD4BF',
    rightHand: '#FB923C',
    whiteKey: '#E8EEF0',
    whiteKeyBorder: '#AEB8BD',
    blackKey: '#07090A',
    rollBackground: '#0C1013',
    rollGrid: '#151B1F',
    rollBarLine: '#232C31',
    overlay: 'rgba(0, 0, 0, 0.7)',
    shadow: '#000000',
  },
} as const;

export type Palette = { [K in keyof (typeof Colors)['light']]: string };

export const Fonts = {
  display: 'var(--font-sora), system-ui, sans-serif',
  displaySemi: 'var(--font-sora), system-ui, sans-serif',
  body: 'var(--font-inter), system-ui, sans-serif',
  medium: 'var(--font-inter), system-ui, sans-serif',
  semibold: 'var(--font-inter), system-ui, sans-serif',
  bold: 'var(--font-inter), system-ui, sans-serif',
  mono: 'ui-monospace, Menlo, monospace',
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
