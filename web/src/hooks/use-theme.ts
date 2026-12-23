'use client';

import { useSyncExternalStore } from 'react';

import { Colors, type Palette } from '@/constants/theme';
import { useSettings } from '@/store/settings';

function subscribeScheme(cb: () => void) {
  const mq = window.matchMedia('(prefers-color-scheme: dark)');
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

/** True when the app is in dark mode (Settings → Appearance, or the device setting for "System"). */
export function useIsDark(): boolean {
  const mode = useSettings((s) => s.themeMode);
  const systemDark = useSyncExternalStore(
    subscribeScheme,
    () => window.matchMedia('(prefers-color-scheme: dark)').matches,
    () => true,
  );
  return mode === 'system' ? systemDark : mode === 'dark';
}

/** The active colour palette, for places that need raw values (canvas drawing). CSS uses var(--name). */
export function useColors(): Palette {
  return Colors[useIsDark() ? 'dark' : 'light'];
}
