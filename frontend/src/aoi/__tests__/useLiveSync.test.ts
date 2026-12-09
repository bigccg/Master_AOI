// useLiveSync — AOI's core/live-sync.js: two people on the same sheet; the
// second screen picks up the first one's save without a reload (Review
// Focus 1). Every 20 s, and right away when the tab becomes visible again,
// the page's refetch runs — unless the user is busy (a popup is open or
// they are typing in a field), the tab is hidden, or a sync is still running.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { LIVE_SYNC_INTERVAL_MS, useLiveSync } from '@/aoi/useLiveSync';

let visibility: DocumentVisibilityState = 'visible';

const setVisibility = (v: DocumentVisibilityState) => {
  visibility = v;
  document.dispatchEvent(new Event('visibilitychange'));
};

beforeEach(() => {
  vi.useFakeTimers();
  visibility = 'visible';
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
});

afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

const tick = async (ms = LIVE_SYNC_INTERVAL_MS) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

describe('useLiveSync', () => {
  it('uses live-sync.js interval (20 s)', () => {
    expect(LIVE_SYNC_INTERVAL_MS).toBe(20000);
  });

  it("another user's change on the server reaches this screen on the next tick", async () => {
    // Server revision: what the other user's save changes.
    let serverRows = ['A1'];
    let shown: string[] = [];
    const refetch = vi.fn(async () => {
      shown = [...serverRows];
      return true;
    });
    renderHook(() => useLiveSync('board:General:A150_Gen', refetch));

    await tick(LIVE_SYNC_INTERVAL_MS - 1);
    expect(refetch).not.toHaveBeenCalled();
    await tick(1);
    expect(shown).toEqual(['A1']);

    serverRows = ['A1', 'A2']; // saved on the other machine
    await tick();
    expect(shown).toEqual(['A1', 'A2']);
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('skips while the tab is hidden, syncs right away when it is visible again', async () => {
    const refetch = vi.fn(async () => true);
    renderHook(() => useLiveSync('k', refetch));
    setVisibility('hidden');
    await tick();
    expect(refetch).not.toHaveBeenCalled();
    await act(async () => {
      setVisibility('visible');
    });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('skips while the user types in a field', async () => {
    const refetch = vi.fn(async () => true);
    renderHook(() => useLiveSync('k', refetch));
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    await tick();
    expect(refetch).not.toHaveBeenCalled();
    input.blur();
    await tick();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('skips while a popup is open (AOI .gm-overlay or an aria-modal dialog)', async () => {
    const refetch = vi.fn(async () => true);
    renderHook(() => useLiveSync('k', refetch));
    const dlg = document.createElement('div');
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    document.body.appendChild(dlg);
    await tick();
    expect(refetch).not.toHaveBeenCalled();
    dlg.remove();
    const overlay = document.createElement('div');
    overlay.className = 'gm-overlay';
    document.body.appendChild(overlay);
    await tick();
    expect(refetch).not.toHaveBeenCalled();
    overlay.classList.add('hidden');
    await tick();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('does not start a second sync while one is running', async () => {
    let finish: () => void = () => {};
    const refetch = vi.fn(() => new Promise<boolean>((r) => (finish = () => r(true))));
    renderHook(() => useLiveSync('k', refetch));
    await tick();
    await tick();
    expect(refetch).toHaveBeenCalledTimes(1);
    await act(async () => finish());
    await tick();
    expect(refetch).toHaveBeenCalledTimes(2);
  });

  it('a failed refetch (throw or false) does not stop the next ticks', async () => {
    let n = 0;
    const refetch = vi.fn(async () => {
      n += 1;
      if (n === 1) throw new Error('down');
      return n !== 2;
    });
    renderHook(() => useLiveSync('k', refetch));
    await tick();
    await tick();
    await tick();
    expect(refetch).toHaveBeenCalledTimes(3);
  });

  it('uses the latest callback and stops on unmount', async () => {
    const first = vi.fn(async () => true);
    const second = vi.fn(async () => true);
    const { rerender, unmount } = renderHook(({ cb }) => useLiveSync('k', cb), { initialProps: { cb: first } });
    rerender({ cb: second });
    await tick();
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
    unmount();
    await tick();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
