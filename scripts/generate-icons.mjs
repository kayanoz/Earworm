/**
 * Render every app icon / splash / notification asset from scripts/brand.mjs.
 * Usage: node scripts/generate-icons.mjs   (requires the @resvg/resvg-js dev dependency)
 */
import { Resvg } from '@resvg/resvg-js';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { backgroundSvg, foregroundSvg, fullIconSvg, notificationSvg } from './brand.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = (p) => join(root, 'assets', 'images', p);
mkdirSync(join(root, 'assets', 'images'), { recursive: true });

function render(svg, size, file) {
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: size }, background: 'rgba(0,0,0,0)' }).render().asPng();
  writeFileSync(file, png);
  console.log('✓', file.replace(root, '.'), `${size}px`);
}

render(fullIconSvg(), 1024, out('icon.png'));
render(fullIconSvg({ rounded: true }), 1024, out('splash-icon.png'));
render(backgroundSvg(), 1024, out('android-icon-background.png'));
render(foregroundSvg(), 1024, out('android-icon-foreground.png'));
render(foregroundSvg({ color: '#FFFFFF', glow: false }), 1024, out('android-icon-monochrome.png'));
render(notificationSvg(), 96, out('notification-icon.png'));
render(fullIconSvg({ rounded: true }), 48, out('favicon.png'));
render(fullIconSvg({ rounded: true }), 512, join(root, 'assets', 'brand', 'icon-512.png'));
