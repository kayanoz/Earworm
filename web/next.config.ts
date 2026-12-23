import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Cross-origin isolation (COOP + COEP) unlocks SharedArrayBuffer, which the multi-threaded
 * LiteRT runtime needs to transcribe on several cores. Everything the app loads is same-origin,
 * and link imports use CORS fetches, which isolation allows.
 */
const isolation = [
  { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
  { key: 'Cross-Origin-Embedder-Policy', value: 'require-corp' },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // web/ is its own project inside the mobile app's repo.
  turbopack: { root: path.resolve(__dirname) },
  async headers() {
    return [
      { source: '/:path*', headers: isolation },
      {
        source: '/(models|piano|litert)/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
