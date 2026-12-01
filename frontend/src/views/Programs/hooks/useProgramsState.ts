import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useBootstrap } from '@/context/BootstrapContext';
import { useLiveSync } from '@/hooks/useLiveSync';
import type {
  ProgramKpi,
  ProgramOperatorOption,
  ProgramRow,
  ProgramsListResponse,
} from '@/types/program';
import {
  fetchPrograms,
  undo as apiUndoProgram,
  updateStage as apiUpdateStage,
} from '@/utility/Service/API/programsApi';
import { ApiError } from '@/utility/Service/API/apiClient';
import { showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export type ProgramDensity = 'compact' | 'standard' | 'comfortable';

export interface ProgramsFilterState {
  q: string;
  machine: string;
  owner: string;
  status: string;
  stage: string;
  sort: string;
  dir: 'asc' | 'desc';
  page: number;
  pageSize: number | 'all';
}

export interface UndoToastItem {
  title: string;
  detail: string;
  programId: number;
  auditId: number;
}

const DENSITY_STORAGE_KEY = 'aoi_prog_density';

function readInitialDensity(): ProgramDensity {
  if (typeof window === 'undefined') return 'standard';
  try {
    const val = window.localStorage.getItem(DENSITY_STORAGE_KEY);
    if (val === 'compact' || val === 'standard' || val === 'comfortable') return val;
  } catch {
    // Ignore storage access errors
  }
  return 'standard';
}

const STAGE_NAMES: Record<number, string> = {
  1: 'Capture P/D',
  2: 'Make Good/Sheet',
  3: 'Master G+D',
  4: 'Run Test',
};

function statusLabel(val: number): string {
  if (val === 2) return 'เสร็จสมบูรณ์';
  if (val === 1) return 'กำลังดำเนินการ';
  if (val === 9) return 'ไม่ต้องทำ (N/A)';
  return 'ยังไม่ได้ทำ';
}

export function useProgramsState(isModalOpen = false) {
  const { loading: bootstrapLoading, data: bootstrapData } = useBootstrap();
  const [searchParams, setSearchParams] = useSearchParams();

  const filters = useMemo<ProgramsFilterState>(() => {
    const rawPage = Number(searchParams.get('page') || '1');
    const rawLimit = searchParams.get('limit') || '50';
    const pageSize: number | 'all' =
      rawLimit.toLowerCase() === 'all'
        ? 'all'
        : [10, 50, 100, 500].includes(Number(rawLimit))
          ? Number(rawLimit)
          : 50;

    return {
      q: searchParams.get('q') || '',
      machine: searchParams.get('machine') || 'ALL',
      owner: searchParams.get('owner') || 'ALL',
      status: searchParams.get('status') || 'ALL',
      stage: searchParams.get('stage') || 'ALL',
      sort: searchParams.get('sort') || 'updated_at',
      dir: searchParams.get('dir') === 'asc' ? 'asc' : 'desc',
      page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1,
      pageSize,
    };
  }, [searchParams]);

  const [density, setDensityState] = useState<ProgramDensity>(readInitialDensity);

  const setDensity = useCallback((next: ProgramDensity) => {
    setDensityState(next);
    try {
      window.localStorage.setItem(DENSITY_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const updateParams = useCallback(
    (patch: Partial<ProgramsFilterState>, resetPage = false) => {
      setSearchParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (resetPage && patch.page === undefined) {
            next.delete('page');
          }
          for (const [k, v] of Object.entries(patch)) {
            const paramKey = k === 'pageSize' ? 'limit' : k;
            if (v === undefined || v === null || v === '' || (v === 'ALL' && k !== 'pageSize')) {
              next.delete(paramKey);
            } else if (paramKey === 'page' && Number(v) <= 1) {
              next.delete('page');
            } else if (paramKey === 'limit' && String(v) === '50') {
              next.delete('limit');
            } else {
              next.set(paramKey, String(v));
            }
          }
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  const [rows, setRows] = useState<ProgramRow[]>([]);
  const [kpi, setKpi] = useState<ProgramKpi | null>(null);
  const [owners, setOwners] = useState<string[]>(bootstrapData?.programs?.owners ?? []);
  const [operators, setOperators] = useState<ProgramOperatorOption[]>(
    bootstrapData?.programs?.operators ?? [],
  );
  const [machines, setMachines] = useState<string[]>(
    bootstrapData?.constants?.program_machines ?? ['OMRON (2D)', 'YAMAHA (3D)', 'TRI INNOVATION'],
  );
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<UndoToastItem | null>(null);

  const seqRef = useRef(0);

  const loadPrograms = useCallback(async () => {
    const seq = ++seqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res: ProgramsListResponse = await fetchPrograms({
        q: filters.q,
        machine: filters.machine,
        owner: filters.owner,
        status: filters.status,
        stage: filters.stage,
        sort: filters.sort,
        dir: filters.dir,
        page: filters.page,
        limit: filters.pageSize,
      });
      if (seq !== seqRef.current) return;
      setRows(res.data ?? []);
      setKpi(res.kpi ?? null);
      if (Array.isArray(res.owners)) setOwners(res.owners);
      if (Array.isArray(res.operators)) setOperators(res.operators);
      if (Array.isArray(res.machines)) setMachines(res.machines);
      setTotal(res.total ?? 0);
      setPages(Math.max(1, res.pages ?? 1));
    } catch (err) {
      if (seq !== seqRef.current) return;
      setError(err instanceof Error ? err.message : 'โหลดข้อมูลโปรแกรมไม่สำเร็จ / Failed to load programs');
    } finally {
      if (seq === seqRef.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    if (bootstrapLoading) return;
    void loadPrograms();
  }, [bootstrapLoading, loadPrograms]);

  const { status: syncStatus, syncNow } = useLiveSync({
    enabled: !bootstrapLoading,
    isModalOpen,
    intervalMs: 20000,
    onSync: async () => {
      await loadPrograms();
    },
  });

  const applyProgramUpdate = useCallback((updated: ProgramRow | undefined) => {
    if (!updated) return;
    setRows((prev) => prev.map((r) => (r.id === updated.id ? { ...r, ...updated } : r)));
  }, []);

  const handleStageChange = useCallback(
    async (row: ProgramRow, stageNum: number, nextStatus: number) => {
      const snapshotRow = { ...row };
      const stageCol = `stage_${stageNum}` as 'stage_1' | 'stage_2' | 'stage_3' | 'stage_4';
      const byCol = `stage_${stageNum}_by` as
        | 'stage_1_by'
        | 'stage_2_by'
        | 'stage_3_by'
        | 'stage_4_by';

      setRows((prev) =>
        prev.map((r) =>
          r.id === row.id
            ? {
                ...r,
                [stageCol]: nextStatus,
                [byCol]: nextStatus === 0 ? '' : r[byCol] || r.owner || 'Operator',
              }
            : r,
        ),
      );

      try {
        const res = await apiUpdateStage(
          row.id,
          stageNum,
          nextStatus,
          row.version,
          row.owner || '',
        );
        if (res.program) applyProgramUpdate(res.program);
        if (res.kpi) setKpi(res.kpi);
        if (Array.isArray(res.owners)) setOwners(res.owners);
        if (Array.isArray(res.operators)) setOperators(res.operators);

        if (res.audit_id) {
          setUndoToast({
            title: `อัปเดตขั้น ${stageNum} (${STAGE_NAMES[stageNum] || `Stage ${stageNum}`}) สำเร็จ`,
            detail: `${row.product_model} · ${row.side} → ${statusLabel(nextStatus)}`,
            programId: row.id,
            auditId: res.audit_id,
          });
        }
      } catch (err) {
        setRows((prev) => prev.map((r) => (r.id === row.id ? snapshotRow : r)));
        if (err instanceof ApiError && err.status === 409) {
          await showApiError(err, 'ข้อมูลถูกแก้ไขโดยผู้อื่น — กรุณาโหลดใหม่');
          await loadPrograms();
        } else {
          await showApiError(err, 'บันทึกสถานะไม่สำเร็จ');
        }
      }
    },
    [applyProgramUpdate, loadPrograms],
  );

  const handleUndo = useCallback(
    async (programId: number, auditId: number) => {
      try {
        const res = await apiUndoProgram(programId, auditId);
        if (res.program) applyProgramUpdate(res.program);
        if (res.kpi) setKpi(res.kpi);
        setUndoToast(null);
        void showSuccessToast('เลิกทำสำเร็จ', res.message || '');
      } catch (err) {
        await showApiError(err, 'เลิกทำไม่สำเร็จ');
      }
    },
    [applyProgramUpdate],
  );

  const savedView = useMemo(() => {
    if (
      filters.status === 'ALL' &&
      filters.owner === 'ALL' &&
      filters.machine === 'ALL' &&
      filters.stage === 'ALL'
    ) {
      return 'all';
    }
    if (
      filters.status === 'overdue' &&
      filters.owner === 'ALL' &&
      filters.machine === 'ALL' &&
      filters.stage === 'ALL'
    ) {
      return 'overdue';
    }
    if (
      filters.owner === 'unassigned' &&
      filters.status === 'ALL' &&
      filters.machine === 'ALL' &&
      filters.stage === 'ALL'
    ) {
      return 'unassigned';
    }
    if (
      filters.status === 'complete' &&
      filters.owner === 'ALL' &&
      filters.machine === 'ALL' &&
      filters.stage === 'ALL'
    ) {
      return 'complete';
    }
    return '';
  }, [filters]);

  const applySavedView = useCallback(
    (key: 'all' | 'overdue' | 'unassigned' | 'complete') => {
      if (key === 'all') {
        updateParams({ status: 'ALL', owner: 'ALL', machine: 'ALL', stage: 'ALL' }, true);
      } else if (key === 'overdue') {
        updateParams({ status: 'overdue', owner: 'ALL', machine: 'ALL', stage: 'ALL' }, true);
      } else if (key === 'unassigned') {
        updateParams({ owner: 'unassigned', status: 'ALL', machine: 'ALL', stage: 'ALL' }, true);
      } else if (key === 'complete') {
        updateParams({ status: 'complete', owner: 'ALL', machine: 'ALL', stage: 'ALL' }, true);
      }
    },
    [updateParams],
  );

  const resetFilters = useCallback(() => {
    updateParams(
      { q: '', machine: 'ALL', owner: 'ALL', status: 'ALL', stage: 'ALL' },
      true,
    );
  }, [updateParams]);

  return {
    filters,
    updateParams,
    density,
    setDensity,
    rows,
    kpi,
    owners,
    setOwners,
    operators,
    setOperators,
    machines,
    total,
    pages,
    loading,
    error,
    syncStatus,
    syncNow,
    loadPrograms,
    applyProgramUpdate,
    handleStageChange,
    undoToast,
    setUndoToast,
    handleUndo,
    savedView,
    applySavedView,
    resetFilters,
    setKpi,
  };
}
