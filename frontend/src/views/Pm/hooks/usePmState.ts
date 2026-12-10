import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getPmList, postPmComplete, postPmDelete } from '@/aoi/api/endpoints';
import type {
  OperatorOption,
  PmBootstrap,
  PmDueMonthOption,
  PmKpi,
  PmRow,
} from '@/aoi/types';
import { useLiveSync } from '@/aoi/useLiveSync';
import { LatestRequest } from '@/views/MasterBoard/hooks/latestRequest';
import {
  apiParams,
  DEFAULT_PM_QUERY,
  queryFromSearch,
  searchWithQuery,
  type PmPageSize,
  type PmQuery,
  type PmSortKey,
  type PmStatusFilter,
} from './pmQuery';

export type PmViewStatus = 'loading' | 'ready' | 'empty' | 'error';

export type PmViewState = {
  status: PmViewStatus;
  rows: PmRow[];
  total: number;
  pages: number;
  error: string;
};

const SEARCH_DEBOUNCE_MS = 200;

export function usePmState(boot: PmBootstrap, refreshBootstrap: () => Promise<void>) {
  const location = useLocation();
  const navigate = useNavigate();

  const [query, setQuery] = useState<PmQuery>(() => queryFromSearch(location.search));
  const [searchInput, setSearchInput] = useState<string>(() => queryFromSearch(location.search).search);
  const [kpi, setKpi] = useState<PmKpi | null>(boot.pmSummary ?? null);
  const [dueMonths, setDueMonths] = useState<PmDueMonthOption[]>([]);
  const [today, setToday] = useState<string>('');
  const [operators, setOperators] = useState<OperatorOption[]>(boot.pmOperators ?? []);
  const [view, setView] = useState<PmViewState>({
    status: 'loading',
    rows: [],
    total: 0,
    pages: 1,
    error: '',
  });

  const latestRef = useRef(new LatestRequest());

  useEffect(() => {
    const req = latestRef.current;
    return () => req.cancel();
  }, []);

  // Sync query to URL (replace)
  useEffect(() => {
    const nextSearch = searchWithQuery(query);
    if (nextSearch !== location.search) {
      navigate({ pathname: location.pathname, search: nextSearch }, { replace: true });
    }
  }, [query, location.pathname, location.search, navigate]);

  // Debounce searchInput -> query.search
  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === query.search) return;
    const t = window.setTimeout(() => {
      setQuery((prev) => ({ ...prev, search: trimmed, page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(t);
  }, [searchInput, query.search]);

  const loadList = useCallback(
    async (q: PmQuery, silent = false): Promise<boolean> => {
      const ticket = latestRef.current.start();
      if (!silent) {
        setView((prev) => ({ ...prev, status: 'loading', error: '' }));
      }
      try {
        const res = await getPmList(apiParams(q), { signal: ticket.signal });
        if (!ticket.current()) return true;
        if (!res || !res.success) {
          throw new Error('ไม่สามารถโหลดรายการแจ้งเตือน PM ได้ / Failed to load PM list.');
        }
        setKpi(res.kpi);
        setDueMonths(res.due_months ?? []);
        setToday(res.today ?? '');
        setView({
          status: res.data.length === 0 ? 'empty' : 'ready',
          rows: res.data,
          total: res.total,
          pages: Math.max(1, res.pages),
          error: '',
        });
        return true;
      } catch (err: unknown) {
        if (!ticket.current()) return true;
        if (!silent) {
          const msg = err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการโหลดข้อมูล PM';
          setView((prev) => ({ ...prev, status: 'error', error: msg }));
        }
        return false;
      } finally {
        ticket.end();
      }
    },
    [],
  );

  useEffect(() => {
    void loadList(query, false);
  }, [query, loadList]);

  // Background Live Sync every 20s (silent)
  useLiveSync('pm', async () => {
    if (latestRef.current.inflight) return true;
    return loadList(query, true);
  });

  const setZone = useCallback((zone: string) => {
    setQuery((prev) => ({ ...prev, zone, dueMonth: 'ALL', page: 1 }));
  }, []);

  const setStatus = useCallback((status: PmStatusFilter) => {
    setQuery((prev) => ({ ...prev, status, page: 1 }));
  }, []);

  const setDueMonth = useCallback((dueMonth: string) => {
    setQuery((prev) => ({ ...prev, dueMonth, page: 1 }));
  }, []);

  const setSort = useCallback((sort: PmSortKey) => {
    setQuery((prev) => ({ ...prev, sort, page: 1 }));
  }, []);

  const toggleSortDir = useCallback(() => {
    setQuery((prev) => ({ ...prev, dir: prev.dir === 'asc' ? 'desc' : 'asc', page: 1 }));
  }, []);

  const setPageSize = useCallback((pageSize: PmPageSize) => {
    setQuery((prev) => ({ ...prev, pageSize, page: 1 }));
  }, []);

  const goToPage = useCallback((page: number) => {
    setQuery((prev) => ({ ...prev, page: Math.max(1, page) }));
  }, []);

  const clearFilters = useCallback(() => {
    setSearchInput('');
    setQuery(DEFAULT_PM_QUERY);
  }, []);

  const reload = useCallback(() => {
    void loadList(query, false);
  }, [loadList, query]);

  const completePm = useCallback(
    async (payload: { board_id: number; completed_by: string; note?: string; allow_early?: boolean }) => {
      const res = await postPmComplete(payload);
      if (!res.success) {
        const msg = res.errors?.[0] || res.error || res.message || 'บันทึกการทำ PM ไม่สำเร็จ';
        throw new Error(msg);
      }
      // Keep newly entered operator name available immediately in the UI
      const opName = payload.completed_by.trim();
      if (opName) {
        setOperators((prev) => {
          if (prev.some((o) => o.name.toLowerCase() === opName.toLowerCase())) return prev;
          return [...prev, { name: opName, count: 1 }].sort((a, b) => a.name.localeCompare(b.name));
        });
      }
      await Promise.all([loadList(query, true), refreshBootstrap()]);
      return res;
    },
    [loadList, query, refreshBootstrap],
  );

  const undoPmLog = useCallback(
    async (logId: number) => {
      const res = await postPmDelete(logId);
      if (!res.success) {
        const msg = res.errors?.[0] || res.error || res.message || 'ยกเลิกรายการ PM ไม่สำเร็จ';
        throw new Error(msg);
      }
      await Promise.all([loadList(query, true), refreshBootstrap()]);
      return res;
    },
    [loadList, query, refreshBootstrap],
  );

  return {
    query,
    searchInput,
    setSearchInput,
    kpi,
    dueMonths,
    today,
    operators,
    view,
    setZone,
    setStatus,
    setDueMonth,
    setSort,
    toggleSortDir,
    setPageSize,
    goToPage,
    clearFilters,
    reload,
    completePm,
    undoPmLog,
  };
}
