// Master Board page state, after AOI:
//  - core/state.js            zone, sheet, filters, paging
//  - main.js, core/events.js  initial state from the URL; Back / Forward reads it again
//  - core/utils.js            syncBrowserUrl(): zone, sheet, q, shelf, period, board_type,
//                             status, other written to the URL (replace; other params kept)
//  - sheet-tabs.js            switchZone / switchSheet (page 1, shelf filter reset), applyTopology
//  - filters.js               300 ms search debounce, dropdowns, rows per page, clear / refresh,
//                             shelf / period options that no longer exist fall back to ALL
//  - pagination.js            goToPage()
// Loads: useBoardLoads.ts (sheet data, table); live sync: useLiveRefetch.ts;
// state shape and query builders: boardQuery.ts; zone helpers: topology.ts.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import type { BoardBootstrap, Topology } from '@/aoi/types';
import { browserSearch, NO_FILTERS, readUrlState, type BoardState, type FilterKey, type PageSize } from './boardQuery';
import { isAllZones, normalizeZone, resolveSheetInZone, zoneHasSheets } from './topology';
import { useBoardLoads } from './useBoardLoads';
import { useLiveRefetch } from './useLiveRefetch';

export * from './boardQuery';

export const SEARCH_DEBOUNCE_MS = 300;

export function useBoardState(boot: BoardBootstrap) {
  const topology: Topology = boot.topology;
  const location = useLocation();
  const navigate = useNavigate();

  const [state, setState] = useState<BoardState>(() => ({
    ...readUrlState(location.search, boot),
    page: 1,
    pageSize: boot.perPage > 0 ? boot.perPage : 10,
  }));
  const [searchInput, setSearchInputRaw] = useState(state.search);
  // refresh button / retry: load again with the same state
  const [reloadToken, setReloadToken] = useState(0);

  const stateRef = useRef(state);
  stateRef.current = state;

  const hasSheets = zoneHasSheets(topology, state.zone);
  const isAllSheets = state.sheet === 'ALL';
  const showMatrix = hasSheets && isAllSheets;
  const showRack = hasSheets && !isAllSheets;

  const loads = useBoardLoads({
    topology,
    state,
    stateRef,
    setState,
    reloadToken,
    initialDefectLabels: boot.defectLabels,
  });
  const flashIds = useLiveRefetch(topology, stateRef, loads);
  const { sheetData, table, tableRef, tableBusy, periodOptions, defectLabels } = loads;

  // ── topology changed (bootstrap refresh): a zone / sheet that no longer exists falls back (applyTopology) ──
  useEffect(() => {
    setState((s) => {
      const zone = normalizeZone(topology, s.zone);
      const sheet = resolveSheetInZone(topology, zone, s.sheet);
      if (zone === s.zone && sheet === s.sheet) return s;
      return { ...s, zone, sheet, page: 1, shelf: 'ALL' };
    });
  }, [topology]);

  // ── URL sync (syncBrowserUrl) and Back / Forward (core/events.js popstate) ──
  const written = useRef<string | null>(null);
  useEffect(() => {
    const next = browserSearch(location.search, state);
    written.current = next;
    if (next !== location.search) navigate({ pathname: location.pathname, search: next, hash: location.hash }, { replace: true });
    // location is read, not watched: this writes the URL for a new state only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.zone, state.sheet, state.search, state.shelf, state.period, state.board_type, state.status, state.other]);

  const seenSearch = useRef(location.search);
  useEffect(() => {
    if (location.search === seenSearch.current) return;
    seenSearch.current = location.search;
    if (location.search === written.current) return;
    // the URL changed from outside (Back / Forward, a menu link): read it again
    const fromUrl = readUrlState(location.search, { ...boot, zone: 'ALL', sheet: 'ALL' });
    written.current = browserSearch(location.search, { ...stateRef.current, ...fromUrl });
    setState((s) => ({ ...s, ...fromUrl, page: 1 }));
    setSearchInputRaw(fromUrl.search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search]);

  // ── search box: 300 ms debounce (filters.js setupSearch) ──
  useEffect(() => {
    const t = setTimeout(() => {
      const query = searchInput.trim();
      setState((s) => (query === s.search ? s : { ...s, search: query, page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [searchInput]);

  // ── filter options that no longer exist fall back to ALL (renderShelfFilterOptions / renderPeriodFilterOptions) ──
  const magOptions = sheetData?.mag_options;
  useEffect(() => {
    if (!magOptions) return;
    setState((s) =>
      s.shelf !== 'ALL' && !magOptions.some((o) => o.value === s.shelf) ? { ...s, shelf: 'ALL' } : s,
    );
  }, [magOptions]);
  useEffect(() => {
    if (!periodOptions) return;
    setState((s) =>
      s.period !== 'ALL' &&
      s.period !== 'THIS' &&
      !/^\d{4}-\d{2}(-\d{2})?$/.test(s.period) &&
      !periodOptions.some((o) => o.value === s.period)
        ? { ...s, period: 'ALL' }
        : s,
    );
  }, [periodOptions]);

  // ── actions ──
  const switchZone = useCallback(
    (newZone: string) => {
      const zone = normalizeZone(topology, newZone);
      setState((s) =>
        zone === s.zone ? s : { ...s, zone, sheet: resolveSheetInZone(topology, zone, s.sheet), page: 1, shelf: 'ALL' },
      );
    },
    [topology],
  );

  const switchSheet = useCallback(
    (newSheet: string) => {
      setState((s) => {
        const sheet = resolveSheetInZone(topology, s.zone, newSheet);
        return !sheet || sheet === s.sheet ? s : { ...s, sheet, page: 1, shelf: 'ALL' };
      });
    },
    [topology],
  );

  const setFilter = useCallback((key: FilterKey, value: string) => {
    setState((s) => ({ ...s, [key]: value, page: 1 }));
  }, []);

  const setPageSize = useCallback((pageSize: PageSize) => {
    setState((s) => ({ ...s, pageSize, page: 1 }));
  }, []);

  // pagination.js goToPage()
  const goToPage = useCallback(
    (p: number) => {
      setState((s) => {
        if (s.pageSize === 'all') return s;
        const totalPages = Math.max(1, Math.ceil(tableRef.current.total / s.pageSize));
        const next = Math.min(Math.max(1, p), totalPages);
        return next === s.page ? s : { ...s, page: next };
      });
    },
    [tableRef],
  );

  const clearFilters = useCallback(() => {
    setSearchInputRaw('');
    setState((s) => ({ ...s, ...NO_FILTERS, page: 1 }));
  }, []);

  const reload = useCallback(() => setReloadToken((n) => n + 1), []);

  const setSearchInput = useCallback((v: string) => setSearchInputRaw(v), []);

  return useMemo(
    () => ({
      topology,
      state,
      searchInput,
      setSearchInput,
      sheetData,
      table,
      tableBusy,
      periodOptions,
      defectLabels,
      flashIds,
      hasSheets,
      showMatrix,
      showRack,
      allZones: isAllZones(state.zone),
      switchZone,
      switchSheet,
      setFilter,
      setPageSize,
      goToPage,
      clearFilters,
      reload,
    }),
    [
      topology,
      state,
      searchInput,
      setSearchInput,
      sheetData,
      table,
      tableBusy,
      periodOptions,
      defectLabels,
      flashIds,
      hasSheets,
      showMatrix,
      showRack,
      switchZone,
      switchSheet,
      setFilter,
      setPageSize,
      goToPage,
      clearFilters,
      reload,
    ],
  );
}

export type Board = ReturnType<typeof useBoardState>;
