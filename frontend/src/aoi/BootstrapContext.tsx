// What AOI's PHP pages hand their JS before it runs (components/layout/scripts.php,
// components/programs/scripts.php: window.csrfToken, window.isAdmin,
// window.TOPOLOGY, DEFECT_LABELS, ...), read once from api/bootstrap.php.
//  - page selects the view ('board' | 'programs'); zone / sheet are the
//    board's starting place, resolved on the server like AOI's includes/request.php.
//  - line: the board's data line (aoi/dataLine.tsx; spi.html -> 'spi'): the
//    SPI board's bootstrap is its own (topology, Number Code), so a change of
//    line loads again and one line's data is never shown as the other's.
//    The request is built from these values only — never from the browser's
//    query string, where ?page= is AOI's table paging.
//  - The token becomes the token every POST sends (api/client.ts).
//  - The provider always renders its children (it wraps the whole app shell:
//    drawer and app bar stay mounted while loading or after a failure).
//    useBootstrapState() reports { status, value, retry, refresh };
//    <BootstrapGate> shows the spinner / AOI's load error + retry in place of
//    the page content until the data is in, so pages under it can call
//    useBootstrap(), whose data is always set.
//  - Only the newest request lands (stale answers are dropped); a load error
//    belongs to the page it happened on.
//  - refresh(): load again for the same page (e.g. isAdmin and the new token
//    after sign-in / sign-out); the current data stays shown meanwhile.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { getBootstrap } from './api/endpoints';
import { setCsrfToken } from './api/client';
import type { DataLine } from './dataLine';
import { MSG } from './messages';
import type { BoardBootstrap, Bootstrap, BootstrapPage, PmBootstrap, ProgramsBootstrap } from './types';

export type BootstrapValue =
  | { page: 'board'; data: BoardBootstrap; refresh: () => Promise<void> }
  | { page: 'programs'; data: ProgramsBootstrap; refresh: () => Promise<void> }
  | { page: 'pm'; data: PmBootstrap; refresh: () => Promise<void> };

export type BootstrapState = {
  status: 'loading' | 'error' | 'ready';
  value: BootstrapValue | null;
  retry: () => void;
  refresh: () => Promise<void>;
};

const BootstrapCtx = createContext<BootstrapState | null>(null);

type Props = { page: BootstrapPage; zone?: string; sheet?: string; line?: DataLine; children: ReactNode };

// What a load is for: page + data line ('programs' has no line).
const viewKey = (page: BootstrapPage, line: DataLine): string => (page === 'board' ? `board:${line}` : page);

type Loaded = { key: string; page: BootstrapPage; data: Bootstrap };

export function BootstrapProvider({ page, zone, sheet, line = 'aoi', children }: Props) {
  const key = viewKey(page, line);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  // The page (+ line) whose load failed: a failure belongs to that page only, so a
  // page change resets it in the same render (no error box for one frame).
  const [failedKey, setFailedKey] = useState<string | null>(null);
  // zone / sheet are where the board starts; switching zones later happens on
  // the page (api/sheet_data.php), not by reloading the bootstrap.
  const where = useRef({ zone, sheet });
  where.current = { zone, sheet };
  // Only the latest request may land: fast board -> programs -> board
  // navigation (or answers arriving out of order) must not let an older
  // answer overwrite the current data or the csrf token.
  const latest = useRef(0);

  const load = useCallback(async () => {
    const id = ++latest.current;
    const res = await getBootstrap(page, where.current.zone, where.current.sheet, line);
    if (id !== latest.current) return;
    if (!res || res.success !== true || !res.data) throw new Error('bootstrap failed');
    setCsrfToken(res.data.csrfToken);
    setLoaded({ key: viewKey(page, line), page, data: res.data });
    setFailedKey(null);
  }, [page, line]);

  const retry = useCallback(() => {
    setFailedKey(null);
    const id = latest.current + 1;
    load().catch((err: unknown) => {
      // a newer request has started meanwhile: its outcome decides
      if (latest.current !== id) return;
      console.error('bootstrap:', err);
      setFailedKey(key);
    });
  }, [load, key]);

  useEffect(() => {
    retry();
  }, [retry]);

  const state = useMemo<BootstrapState>(() => {
    // Another page's (or line's) data is never shown as this page's.
    const value = loaded && loaded.key === key ? ({ page, data: loaded.data, refresh: load } as BootstrapValue) : null;
    const status = value ? 'ready' : failedKey === key ? 'error' : 'loading';
    return { status, value, retry, refresh: load };
  }, [loaded, key, page, failedKey, load, retry]);

  return <BootstrapCtx.Provider value={state}>{children}</BootstrapCtx.Provider>;
}

export function useBootstrapState(): BootstrapState {
  const s = useContext(BootstrapCtx);
  if (!s) throw new Error('useBootstrapState() must be used inside <BootstrapProvider>');
  return s;
}

export function useOptionalBootstrapState(): BootstrapState | null {
  return useContext(BootstrapCtx);
}

// Page content: spinner while loading, AOI's load error + retry on failure.
export function BootstrapGate({ children }: { children: ReactNode }) {
  const { status, retry } = useBootstrapState();
  if (status === 'ready') return <>{children}</>;
  if (status === 'error') {
    return (
      <div role="alert" className="flex min-h-[40vh] flex-col items-center justify-center gap-2 p-6 text-center">
        <p className="font-semibold text-error">{MSG.error}</p>
        <p className="max-w-md text-sm text-base-content/70">{MSG.errorHint}</p>
        <button type="button" className="btn btn-sm btn-outline mt-2" onClick={retry}>
          {MSG.retry}
        </button>
      </div>
    );
  }
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center gap-2 text-sm text-base-content/70">
      <span className="loading loading-spinner loading-sm" aria-hidden="true" />
      {MSG.loading}
    </div>
  );
}

// For pages under <BootstrapGate>.
export function useBootstrap(): BootstrapValue {
  const { value } = useBootstrapState();
  if (!value) throw new Error('useBootstrap() is only available under <BootstrapGate> (bootstrap not loaded)');
  return value;
}

export function useBoardBootstrap(): { data: BoardBootstrap; refresh: () => Promise<void> } {
  const v = useBootstrap();
  if (v.page !== 'board') throw new Error('useBoardBootstrap() needs <BootstrapProvider page="board">');
  return v;
}

export function useProgramsBootstrap(): { data: ProgramsBootstrap; refresh: () => Promise<void> } {
  const v = useBootstrap();
  if (v.page !== 'programs') throw new Error('useProgramsBootstrap() needs <BootstrapProvider page="programs">');
  return v;
}

export function usePmBootstrap(): { data: PmBootstrap; refresh: () => Promise<void> } {
  const v = useBootstrap();
  if (v.page !== 'pm') throw new Error('usePmBootstrap() needs <BootstrapProvider page="pm">');
  return v;
}
