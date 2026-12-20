import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

/**
 * A tiny persisted store: synchronous reads at startup (no loading flash),
 * React subscriptions via useSyncExternalStore, write-through persistence.
 */
export function createPersistedStore<T extends object>(key: string, initial: T, migrate?: (raw: any) => T) {
  let state: T = initial;
  try {
    const raw = Storage.getItemSync(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      state = migrate ? migrate(parsed) : { ...initial, ...parsed };
    }
  } catch {
    state = initial;
  }
  const listeners = new Set<() => void>();

  const persist = () => {
    try {
      Storage.setItemSync(key, JSON.stringify(state));
    } catch {
      // Storage full or unavailable – keep in-memory state.
    }
  };

  return {
    get: () => state,
    set(update: Partial<T> | ((s: T) => T)) {
      state = typeof update === 'function' ? update(state) : { ...state, ...update };
      persist();
      listeners.forEach((l) => l());
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    useSelect<S>(selector: (s: T) => S): S {
      return useSyncExternalStore(
        this.subscribe,
        () => selector(state),
        () => selector(state),
      );
    },
  };
}
