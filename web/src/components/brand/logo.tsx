import { useId } from 'react';

// Keep in sync with ../scripts/brand.mjs
const SPIRAL =
  'M 512 446 A 34 34 0 0 1 512 514 A 77 77 0 0 1 512 360 A 120 120 0 0 1 512 600 A 163 163 0 0 1 349 437 A 163 163 0 0 1 512 274 A 190 190 0 0 1 700 470 L 700 735';

export function LogoMark({ size = 40, color = '#FFFFFF' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="250 230 520 600" aria-hidden style={{ display: 'block', flexShrink: 0 }}>
      <path d={SPIRAL} fill="none" stroke={color} strokeWidth={50} strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx={646} cy={752} rx={64} ry={46} fill={color} transform="rotate(-24 646 752)" />
    </svg>
  );
}

export function Logo({ size = 56 }: { size?: number }) {
  // Unique gradient ids so several logos on one page don't collide.
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const bg = `lg${uid}`;
  const mk = `mk${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 1024 1024" role="img" aria-label="Earworm" style={{ display: 'block', flexShrink: 0 }}>
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#164E55" />
          <stop offset="1" stopColor="#0A1F24" />
        </linearGradient>
        <linearGradient id={mk} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5EEAD4" />
          <stop offset="1" stopColor="#14B8A6" />
        </linearGradient>
      </defs>
      <rect width={1024} height={1024} rx={236} fill={`url(#${bg})`} />
      <g transform="translate(-12 -10)">
        <path d={SPIRAL} fill="none" stroke={`url(#${mk})`} strokeWidth={48} strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx={646} cy={752} rx={64} ry={46} fill={`url(#${mk})`} transform="rotate(-24 646 752)" />
      </g>
    </svg>
  );
}
