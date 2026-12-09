// Live auto-sync (no page refreshes), after AOI assets/js/core/live-sync.js:
// keeps the Master Board and the Programs page up to date in the background,
// so a save made on another machine shows up here without F5.
//  - every LIVE_SYNC_INTERVAL_MS (20 s), and at once when the tab becomes visible again;
//  - skipped while the user is busy — a popup is open or a field has focus —,
//    while the tab is hidden, or while the previous sync is still running;
// AOI shows the outcome in a "Live Sync" header badge with a "Sync Now"
// button; this app has no badge (user decision), so the outcome is only logged.
// onChange is the page's own refetch: AOI's live-sync calls loadTable() /
// loadProgramsData() on every tick, and those patch in only what the server
// changed, so the page decides what is new. It must say whether the server
// answered: true = ok; false (AOI: !res.ok, or a JSON answer with
// success !== true — apiGet resolves with such bodies) or a throw = AOI's
// 'offline' (logged; the next tick tries again).
// key names what is being synced
// (e.g. "board:<zone>:<sheet>"); a new key restarts the timer.
import { useEffect, useRef } from 'react';

export const LIVE_SYNC_INTERVAL_MS = 20000;

// isUserBusy(): an open popup (AOI .gm-overlay, or any aria-modal dialog here)
// or typing in a field.
function isUserBusy(): boolean {
  if (document.querySelector('.gm-overlay:not(.hidden), [aria-modal="true"]')) return true;
  const el = document.activeElement;
  return !!el && ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
}

export type LiveSyncRefetch = () => boolean | Promise<boolean>;

export function useLiveSync(key: string, onChange: LiveSyncRefetch): void {
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  });

  useEffect(() => {
    let syncing = false;
    let stopped = false;

    const run = async () => {
      if (syncing || stopped) return;
      if (isUserBusy()) return;
      if (document.visibilityState === 'hidden') return;
      syncing = true;
      try {
        const ok = await onChangeRef.current();
        if (ok !== true) console.warn('Live sync check paused: the server did not answer');
      } catch (err) {
        console.warn('Live sync check paused:', err);
      } finally {
        syncing = false;
      }
    };

    const timer = setInterval(() => void run(), LIVE_SYNC_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void run();
    };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [key]);
}
