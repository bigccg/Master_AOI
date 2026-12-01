import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBootstrap } from '@/context/BootstrapContext';
import { useLiveSync } from '@/hooks/useLiveSync';
import type {
  BoardsListResponse,
  MatrixResponse,
  SheetDataPayload,
} from '@/types/board';
import {
  fetchBoards,
  fetchDefectMatrix,
  fetchSheetData,
} from '@/utility/Service/API/boardsApi';
import { sanitizePageSize } from '../components/BoardDataGrid';

export type SortDirection = 'asc' | 'desc';

export interface MasterBoardFilterState {
  zone: string;
  sheet: string;
  q: string;
  shelf: string;
  period: string;
  board_type: string;
  status: string;
  other: string;
  page: number;
  pageSize: number;
  sort: string;
  dir: SortDirection;
}

export function useMasterBoardState(isModalOpen = false) {
  const {
    loading: bootstrapLoading,
    topology,
    normalizeZone,
    resolveSheetInZone,
  } = useBootstrap();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<MasterBoardFilterState>(() => {
    const rawZone = searchParams.get('zone') || topology.defaultZone || 'General';
    const zone = topology.zoneOrder.length > 0 ? normalizeZone(rawZone) : rawZone;
    const rawSheet = searchParams.get('sheet') || 'ALL';
    const sheet =
      topology.zoneOrder.length > 0 ? resolveSheetInZone(zone, rawSheet) : rawSheet;
    const pageRaw = Number(searchParams.get('page') || '1');
    const dirRaw = searchParams.get('dir') === 'desc' ? 'desc' : 'asc';

    return {
      zone,
      sheet,
      q: searchParams.get('q') || '',
      shelf: searchParams.get('shelf') || 'ALL',
      period: searchParams.get('period') || 'ALL',
      board_type: searchParams.get('board_type') || 'ALL',
      status: searchParams.get('status') || 'ALL',
      other: searchParams.get('other') || 'ALL',
      page: Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1,
      pageSize: sanitizePageSize(searchParams.get('pageSize') || '10'),
      sort: searchParams.get('sort') || 'shelf',
      dir: dirRaw,
    };
  }, [searchParams, topology, normalizeZone, resolveSheetInZone]);

  const updateParams = useCallback(
    (
      patch: Partial<
        MasterBoardFilterState & { edit?: string | null; manage?: string | null }
      >,
      resetPage = false,
    ) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (resetPage && patch.page === undefined) {
            next.delete('page');
          }
          for (const [k, v] of Object.entries(patch)) {
            if (v === null || v === undefined || v === '' || (k !== 'zone' && k !== 'sheet' && v === 'ALL')) {
              next.delete(k);
            } else if (k === 'page' && Number(v) <= 1) {
              next.delete('page');
            } else {
              next.set(k, String(v));
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [sheetData, setSheetData] = useState<SheetDataPayload | null>(null);
  const [boardsData, setBoardsData] = useState<BoardsListResponse | null>(null);
  const [matrixData, setMatrixData] = useState<MatrixResponse | null>(null);
  const [tableLoading, setTableLoading] = useState<boolean>(true);
  const [matrixLoading, setMatrixLoading] = useState<boolean>(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [matrixError, setMatrixError] = useState<string | null>(null);

  const reqSeqRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const reloadAll = useCallback(async () => {
    if (bootstrapLoading || topology.zoneOrder.length === 0) return;

    const seq = ++reqSeqRef.current;
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setTableLoading(true);
    setTableError(null);
    const showMatrix = filters.sheet === 'ALL';
    if (showMatrix) {
      setMatrixLoading(true);
      setMatrixError(null);
    }

    const offset = (filters.page - 1) * filters.pageSize;

    const sheetPromise = fetchSheetData({
      zone: filters.zone,
      sheet: filters.sheet,
      period: filters.period,
    });
    const boardsPromise = fetchBoards({
      zone: filters.zone,
      sheet: filters.sheet,
      search: filters.q,
      shelf: filters.shelf,
      period: filters.period,
      board_type: filters.board_type,
      status: filters.status,
      other: filters.other,
      sort: filters.sort,
      dir: filters.dir,
      limit: filters.pageSize,
      offset,
    });
    const matrixPromise = showMatrix
      ? fetchDefectMatrix({
          zone: filters.zone,
          sheet: filters.sheet,
          search: filters.q,
          shelf: filters.shelf,
          period: filters.period,
          board_type: filters.board_type,
          status: filters.status,
          other: filters.other,
        })
      : Promise.resolve(null);

    const [sheetRes, boardsRes, matrixRes] = await Promise.allSettled([
      sheetPromise,
      boardsPromise,
      matrixPromise,
    ]);

    if (ctrl.signal.aborted || seq !== reqSeqRef.current) return;

    if (sheetRes.status === 'fulfilled' && sheetRes.value?.data) {
      setSheetData(sheetRes.value.data);
    }

    if (boardsRes.status === 'fulfilled') {
      setBoardsData(boardsRes.value);
    } else {
      setTableError(
        boardsRes.reason instanceof Error
          ? boardsRes.reason.message
          : 'โหลดข้อมูลตารางไม่สำเร็จ / Failed to load boards table',
      );
    }

    if (showMatrix) {
      if (matrixRes.status === 'fulfilled') {
        setMatrixData(matrixRes.value);
      } else {
        setMatrixError(
          matrixRes.reason instanceof Error
            ? matrixRes.reason.message
            : 'โหลด Defect Matrix ไม่สำเร็จ / Failed to load Defect Matrix',
        );
      }
      setMatrixLoading(false);
    } else {
      setMatrixData(null);
      setMatrixLoading(false);
    }

    setTableLoading(false);
  }, [bootstrapLoading, topology.zoneOrder.length, filters]);

  useEffect(() => {
    void reloadAll();
  }, [reloadAll]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const { status: syncStatus, syncNow } = useLiveSync({
    enabled: !bootstrapLoading && topology.zoneOrder.length > 0,
    isModalOpen,
    intervalMs: 20000,
    onSync: async () => {
      await reloadAll();
    },
  });

  const editParamId = useMemo(() => {
    const raw = Number(searchParams.get('edit') || '0');
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : null;
  }, [searchParams]);

  const manageParam = searchParams.get('manage') === '1';

  return {
    filters,
    updateParams,
    sheetData,
    boardsData,
    matrixData,
    tableLoading,
    matrixLoading,
    tableError,
    matrixError,
    syncStatus,
    syncNow,
    reloadAll,
    editParamId,
    manageParam,
  };
}
