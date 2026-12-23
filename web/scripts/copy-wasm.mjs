// Copies LiteRT.js's WebAssembly runtime into public/ so it is served from our own origin
// (required for cross-origin isolation, which the threaded runtime needs).
import { copyFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'node_modules', '@litertjs', 'core', 'wasm');
const dest = join(root, 'public', 'litert');
if (!existsSync(src)) {
  console.warn('copy-wasm: @litertjs/core not installed yet');
  process.exit(0);
}
mkdirSync(dest, { recursive: true });
for (const f of readdirSync(src)) {
  if (f.includes('jspi')) continue;
  copyFileSync(join(src, f), join(dest, f));
}
console.log('copy-wasm: LiteRT runtime copied to public/litert');
