import Svg, { Defs, Ellipse, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

// Keep in sync with scripts/brand.mjs
const SPIRAL =
  'M 512 446 A 34 34 0 0 1 512 514 A 77 77 0 0 1 512 360 A 120 120 0 0 1 512 600 A 163 163 0 0 1 349 437 A 163 163 0 0 1 512 274 A 190 190 0 0 1 700 470 L 700 735';

export function LogoMark({ size = 40, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="250 230 520 600">
      <Path d={SPIRAL} fill="none" stroke={color} strokeWidth={50} strokeLinecap="round" strokeLinejoin="round" />
      <Ellipse cx={646} cy={752} rx={64} ry={46} fill={color} transform="rotate(-24 646 752)" />
    </Svg>
  );
}

export function Logo({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 1024 1024">
      <Defs>
        <LinearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#164E55" />
          <Stop offset="1" stopColor="#0A1F24" />
        </LinearGradient>
        <LinearGradient id="mk" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#5EEAD4" />
          <Stop offset="1" stopColor="#14B8A6" />
        </LinearGradient>
      </Defs>
      <Rect width={1024} height={1024} rx={236} fill="url(#lg)" />
      <G transform="translate(-12 -10)">
        <Path d={SPIRAL} fill="none" stroke="url(#mk)" strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" />
        <Ellipse cx={646} cy={752} rx={64} ry={46} fill="url(#mk)" transform="rotate(-24 646 752)" />
      </G>
    </Svg>
  );
}
