import type { Metadata, Viewport } from 'next';
import { Inter, Sora } from 'next/font/google';
import type { ReactNode } from 'react';

import { AppShell } from '@/components/app-shell';

import './globals.css';

const inter = Inter({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-inter', display: 'swap' });
const sora = Sora({ subsets: ['latin'], weight: ['600', '700'], variable: '--font-sora', display: 'swap' });

export const metadata: Metadata = {
  title: 'Earworm',
  description: 'Transcribe the piano in any song, watch it on a falling-notes keyboard, and learn the theory behind it. Runs entirely in your browser.',
  applicationName: 'Earworm',
  appleWebApp: { capable: true, title: 'Earworm', statusBarStyle: 'black-translucent' },
  icons: {
    icon: [{ url: '/icons/favicon.png' }, { url: '/icons/icon-192.png', sizes: '192x192' }],
    apple: [{ url: '/icons/apple-touch-icon.png', sizes: '180x180' }],
  },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0A0D0F',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${sora.variable}`} data-theme="dark" suppressHydrationWarning>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
