/**
 * Earworm brand artwork (studio teal) as SVG strings (single source of truth for every
 * generated icon). The mark: a spiral – the curl of an ear, the loop of a song
 * stuck in your head – that resolves into a music note.
 */

export const SPIRAL_PATH =
  'M 512 446 A 34 34 0 0 1 512 514 A 77 77 0 0 1 512 360 A 120 120 0 0 1 512 600 A 163 163 0 0 1 349 437 A 163 163 0 0 1 512 274 A 190 190 0 0 1 700 470 L 700 735';
export const NOTE_HEAD = { cx: 646, cy: 752, rx: 64, ry: 46, rotate: -24 };
export const MARK_TRANSLATE = { x: -12, y: -10 };

export function markSvg({ color = 'url(#mark)', strokeWidth = 44, scale = 1, glow = true } = {}) {
  const { x, y } = MARK_TRANSLATE;
  const s = scale;
  const tx = 512 - 512 * s + x * s;
  const ty = 512 - 512 * s + y * s;
  const h = NOTE_HEAD;
  return `
  <g transform="translate(${tx} ${ty}) scale(${s})">
    ${
      glow
        ? `<path d="${SPIRAL_PATH}" fill="none" stroke="#001314" stroke-opacity="0.45" stroke-width="${strokeWidth + 10}" stroke-linecap="round" stroke-linejoin="round" transform="translate(0 14)" filter="url(#soft)"/>
           <ellipse cx="${h.cx}" cy="${h.cy + 14}" rx="${h.rx + 4}" ry="${h.ry + 4}" fill="#001314" fill-opacity="0.45" transform="rotate(${h.rotate} ${h.cx} ${h.cy + 14})" filter="url(#soft)"/>`
        : ''
    }
    <path d="${SPIRAL_PATH}" fill="none" stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round"/>
    <ellipse cx="${h.cx}" cy="${h.cy}" rx="${h.rx}" ry="${h.ry}" fill="${color}" transform="rotate(${h.rotate} ${h.cx} ${h.cy})"/>
  </g>`;
}

const DEFS = `
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#164E55"/>
      <stop offset="1" stop-color="#0A1F24"/>
    </linearGradient>
    <linearGradient id="mark" x1="0.2" y1="0.2" x2="0.8" y2="0.9">
      <stop offset="0" stop-color="#5EEAD4"/>
      <stop offset="1" stop-color="#14B8A6"/>
    </linearGradient>
    <radialGradient id="shine" cx="0.22" cy="0.12" r="0.75">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.32"/>
      <stop offset="0.55" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="depth" cx="0.85" cy="1" r="0.7">
      <stop offset="0" stop-color="#000000" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#000000" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="14"/></filter>
  </defs>`;

function keysBand() {
  // A faint keyboard along the bottom edge.
  const whiteW = 1024 / 14;
  let out = '<g opacity="0.16">';
  for (let i = 0; i < 14; i++) {
    out += `<rect x="${i * whiteW + 3}" y="852" width="${whiteW - 6}" height="190" rx="10" fill="#FFFFFF"/>`;
  }
  const blacks = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12];
  for (const b of blacks) {
    out += `<rect x="${(b + 1) * whiteW - whiteW * 0.3}" y="852" width="${whiteW * 0.6}" height="112" rx="8" fill="#06171A" opacity="0.9"/>`;
  }
  return out + '</g>';
}

export function backgroundSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${DEFS}
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <rect width="1024" height="1024" fill="url(#depth)"/>
  ${keysBand()}
  <rect width="1024" height="1024" fill="url(#shine)"/>
</svg>`;
}

export function fullIconSvg({ rounded = false } = {}) {
  const clip = rounded ? '<clipPath id="r"><rect width="1024" height="1024" rx="230"/></clipPath>' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${DEFS}
  <defs>${clip}</defs>
  <g ${rounded ? 'clip-path="url(#r)"' : ''}>
    <rect width="1024" height="1024" fill="url(#bg)"/>
    <rect width="1024" height="1024" fill="url(#depth)"/>
    ${keysBand()}
    <rect width="1024" height="1024" fill="url(#shine)"/>
    ${markSvg()}
  </g>
</svg>`;
}

/** Adaptive-icon foreground: mark only, scaled into the 66% safe zone. */
export function foregroundSvg({ color = 'url(#mark)', glow = true } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">${DEFS}
  ${markSvg({ color, scale: 0.68, glow })}
</svg>`;
}

/** Small glyph for status-bar notifications (white on transparent). */
export function notificationSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  ${markSvg({ color: '#FFFFFF', scale: 1.25, strokeWidth: 64, glow: false })}
</svg>`;
}
