'use client';

import { useEffect, useState, type ReactNode } from 'react';

/**
 * Earworm keeps everything on the device (localStorage + IndexedDB), so pages render in the
 * browser only. This avoids hydration mismatches between the server's empty state and the
 * user's library.
 */
export function ClientGate({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <>{children}</> : null;
}
