import { useCallback, useEffect, useRef, useState } from 'react';

export type LiveSyncStatus = 'ok' | 'syncing' | 'offline';

const BUSY_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * Determines whether background auto-sync should pause so modals, form typing,
 * and background browser tabs are never interrupted.
 */
export function shouldSkipAutoSync(
  isModalOpen: boolean,
  activeTagName: string | null | undefined,
  visibilityState: string | null | undefined,
): boolean {
  if (isModalOpen) return true;
  if (visibilityState === 'hidden') return true;
  if (activeTagName && BUSY_TAGS.has(activeTagName.toUpperCase())) return true;
  return false;
}

export interface UseLiveSyncOptions {
  enabled?: boolean;
  isModalOpen?: boolean;
  intervalMs?: number;
  onSync: (manual: boolean) => Promise<void>;
}

export interface UseLiveSyncResult {
  status: LiveSyncStatus;
  syncNow: (manual?: boolean) => Promise<void>;
}

export function useLiveSync({
  enabled = true,
  isModalOpen = false,
  intervalMs = 20000,
  onSync,
}: UseLiveSyncOptions): UseLiveSyncResult {
  const [status, setStatus] = useState<LiveSyncStatus>('ok');
  const inFlightRef = useRef(false);
  const onSyncRef = useRef(onSync);
  const modalOpenRef = useRef(isModalOpen);

  useEffect(() => {
    onSyncRef.current = onSync;
  }, [onSync]);

  useEffect(() => {
    modalOpenRef.current = isModalOpen;
  }, [isModalOpen]);

  const syncNow = useCallback(async (manual = false) => {
    if (inFlightRef.current) return;

    const domModalOpen =
      typeof document !== 'undefined' &&
      Boolean(document.querySelector('dialog[open], .modal-open, .swal2-container'));
    const activeTag = typeof document !== 'undefined' ? document.activeElement?.tagName : null;
    const vis = typeof document !== 'undefined' ? document.visibilityState : 'visible';

    if (!manual && shouldSkipAutoSync(modalOpenRef.current || domModalOpen, activeTag, vis)) {
      return;
    }

    inFlightRef.current = true;
    setStatus('syncing');
    try {
      await onSyncRef.current(manual);
      setStatus('ok');
    } catch {
      setStatus('offline');
    } finally {
      inFlightRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!enabled) return undefined;

    const id = window.setInterval(() => {
      void syncNow(false);
    }, intervalMs);

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void syncNow(false);
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [enabled, intervalMs, syncNow]);

  return { status, syncNow };
}
