'use client';

import { useEffect, useSyncExternalStore } from 'react';

import { Icon, type IconName } from '@/components/icon';
import { Text } from '@/components/ui/text';
import { Radius, Spacing } from '@/constants/theme';

interface ToastData {
  id: number;
  message: string;
  icon?: IconName;
  tone?: 'default' | 'success' | 'error';
  action?: { label: string; onPress: () => void };
}

let current: ToastData | null = null;
let counter = 0;
const listeners = new Set<() => void>();

export function showToast(message: string, opts: Omit<ToastData, 'id' | 'message'> = {}) {
  current = { id: ++counter, message, ...opts };
  listeners.forEach((l) => l());
}

function dismiss(id: number) {
  if (current?.id === id) {
    current = null;
    listeners.forEach((l) => l());
  }
}

export function ToastHost() {
  const toast = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
    () => null,
  );

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => dismiss(toast.id), toast.action ? 5000 : 3000);
    return () => clearTimeout(t);
  }, [toast]);

  if (!toast) return null;
  const color = toast.tone === 'success' ? 'var(--success)' : toast.tone === 'error' ? 'var(--danger)' : 'var(--accentText)';
  return (
    <div
      style={{
        position: 'fixed',
        left: 0,
        right: 0,
        bottom: 'calc(env(safe-area-inset-bottom) + 92px)',
        zIndex: 1100,
        display: 'flex',
        justifyContent: 'center',
        pointerEvents: 'none',
        padding: `0 ${Spacing.lg}px`,
      }}
    >
      <div
        key={toast.id}
        role="status"
        aria-live="polite"
        className="ew-fade-in"
        style={{
          pointerEvents: 'auto',
          width: '100%',
          maxWidth: 520,
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          gap: Spacing.md,
          padding: `14px ${Spacing.lg}px`,
          borderRadius: Radius.lg,
          background: 'var(--elevated)',
          border: '1px solid var(--border)',
          boxShadow: '0 8px 18px rgba(0,0,0,0.18)',
        }}
      >
        <Icon name={toast.icon ?? (toast.tone === 'error' ? 'error' : toast.tone === 'success' ? 'checkCircle' : 'info')} size={20} color={color} />
        <Text variant="callout" style={{ flex: 1 }}>
          {toast.message}
        </Text>
        {toast.action ? (
          <button
            type="button"
            style={{ padding: 8, margin: -8 }}
            onClick={() => {
              toast.action?.onPress();
              dismiss(toast.id);
            }}
          >
            <Text variant="label" color="accentText">
              {toast.action.label}
            </Text>
          </button>
        ) : null}
      </div>
    </div>
  );
}
