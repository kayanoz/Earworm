'use client';

import { useSyncExternalStore } from 'react';

/**
 * A tiny persisted store on localStorage: synchronous reads at startup, React subscriptions via
 * useSyncExternalStore, write-through persistence. The app renders client-side only (see
 * ClientGate), so the server snapshot is never shown.
 */
export function createPersistedStore<T extends object>(key: string, initial: T, migrate?: (raw: any) => T) {
  let state: T = initial;
  let loaded = false;
  const load = () => {
    if (loaded || typeof window === 'undefined') return;
    loaded = true;
    try {
      const raw = window.localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = migrate ? migrate(parsed) : { ...initial, ...parsed };
      }
    } catch {
      state = initial;
    }
  };
  const listeners = new Set<() => void>();

  const persist = () => {
    try {
      window.localStorage.setItem(key, JSON.stringify(state));
    } catch {
      // Storage full or unavailable – keep in-memory state.
    }
  };

  const store = {
    get: () => {
      load();
      return state;
    },
    set(update: Partial<T> | ((s: T) => T)) {
      load();
      state = typeof update === 'function' ? update(state) : { ...state, ...update };
      persist();
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    useSelect<S>(selector: (s: T) => S): S {
      return useSyncExternalStore(
        store.subscribe,
        () => selector(store.get()),
        () => selector(initial),
      );
    },
  };
  // Another tab changed the data: pick it up.
  if (typeof window !== 'undefined') {
    window.addEventListener('storage', (e) => {
      if (e.key !== key || !e.newValue) return;
      try {
        state = migrate ? migrate(JSON.parse(e.newValue)) : { ...initial, ...JSON.parse(e.newValue) };
        listeners.forEach((l) => l());
      } catch {
        // ignore
      }
    });
  }
  return store;
}
