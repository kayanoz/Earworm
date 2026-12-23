'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

import { ClientGate } from '@/components/client-gate';
import { Icon, type IconName } from '@/components/icon';
import { ThemeSync } from '@/components/theme-sync';
import { TourProvider } from '@/components/tour/tour';
import { haptic } from '@/components/ui/button';
import { ToastHost } from '@/components/ui/toast';
import { isBusy } from '@/services/jobs';
import { initPwa } from '@/services/pwa';
import { useSettings } from '@/store/settings';

let pwaStarted = false;

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: 'Library', icon: 'library' },
  { href: '/learn', label: 'Learn', icon: 'learn' },
  { href: '/settings', label: 'Settings', icon: 'settings' },
];

/** Height of the tab bar above the safe-area inset. Pages pad their bottom by at least this. */
export const TAB_BAR_HEIGHT = 72;

function normalize(path: string | null) {
  if (!path) return '/';
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path;
}

function TabBar({ path }: { path: string }) {
  return (
    <nav
      aria-label="Main"
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 40,
        background: 'var(--surface)',
        borderTop: '1px solid var(--border)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      <div style={{ maxWidth: 560, margin: '0 auto', height: TAB_BAR_HEIGHT, display: 'flex', flexDirection: 'row' }}>
        {TABS.map((t) => {
          const selected = path === t.href;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={selected ? 'page' : undefined}
              onClick={() => {
                if (!selected) haptic('selection');
                else window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                WebkitTapHighlightColor: 'transparent',
              }}
            >
              <span
                style={{
                  width: 64,
                  height: 32,
                  borderRadius: 16,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  background: selected ? 'var(--accentSoft)' : 'transparent',
                  transition: 'background-color 0.2s ease',
                }}
              >
                <Icon name={t.icon} size={24} color={selected ? 'var(--accent)' : 'var(--textTertiary)'} />
              </span>
              <span
                style={{
                  fontSize: 12,
                  lineHeight: '16px',
                  fontWeight: selected ? 700 : 600,
                  letterSpacing: 0.2,
                  color: selected ? 'var(--accentText)' : 'var(--textTertiary)',
                }}
              >
                {t.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function Shell({ children }: { children: ReactNode }) {
  const path = normalize(usePathname());
  const router = useRouter();
  const onboarded = useSettings((s) => s.onboarded);
  const showTabs = TABS.some((t) => t.href === path);
  const needsOnboarding = !onboarded && path !== '/onboarding';

  useEffect(() => {
    if (pwaStarted) return;
    pwaStarted = true;
    initPwa();
  }, []);

  useEffect(() => {
    if (needsOnboarding) router.replace('/onboarding');
  }, [needsOnboarding, router]);

  // Closing the tab mid-transcription loses the work: ask first.
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isBusy()) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  return (
    <TourProvider>
      {needsOnboarding ? null : children}
      {showTabs && !needsOnboarding ? <TabBar path={path} /> : null}
      <ToastHost />
    </TourProvider>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <ClientGate>
      <ThemeSync />
      <Shell>{children}</Shell>
    </ClientGate>
  );
}
