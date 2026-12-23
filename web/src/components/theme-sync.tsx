'use client';

import { useEffect } from 'react';

import { Colors } from '@/constants/theme';
import { useIsDark } from '@/hooks/use-theme';

/** Mirrors the palette into CSS variables (--background, --text, --accent, …) on <html>. */
export function ThemeSync() {
  const dark = useIsDark();
  useEffect(() => {
    const p = Colors[dark ? 'dark' : 'light'];
    const root = document.documentElement;
    for (const [k, v] of Object.entries(p)) root.style.setProperty(`--${k}`, v);
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', p.background);
  }, [dark]);
  return null;
}
