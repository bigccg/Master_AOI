// State of the Programs page, after AOI assets/js/components/programs/
// state.js (progState, URL sync, localStorage), api.js (loadProgramsData,
// apiUpdateStage / apiUpdateMeta / apiAddOperator / apiDeleteOperator /
// apiUndoAction), stepper.js (requestProgStageChange -> confirm ->
// applyProgStageUpdate with optimistic update and undo), table.js (technician,
// remark) and toast-undo.js (one toast at a time, Ctrl+Z = undo).
//  - loads: one api/programs.php GET per query; a newer query drops the older
//    answer (LatestRequest); live sync (20 s) refetches the same query in
//    place, without the loading view, and only if nothing else is loading.
//  - URL: the query is written back (replace), like syncProgUrl().
//  - never creates programs (api/program_save.php is refused by AOI).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { getPrograms, postProgramStage, postProgramUndo } from '@/aoi/api/endpoints';
import type { OperatorOption, ProgramRow, ProgramsBootstrap, ProgramsKpi, WriteResult } from '@/aoi/types';
import { useLiveSync } from '@/aoi/useLiveSync';
import { LatestRequest } from '@/views/MasterBoard/hooks/latestRequest';
import { nextStageStatus, STAGE_NAMES, stageStatusLabel, stageVal, withStage } from './programRow';
import {
  apiParams,
  applySavedView,
  EMPTY_FILTERS,
  queryFromSearch,
  searchWithQuery,
  type PageSize,
  type ProgFilterKey,
  type ProgQuery,
  type SavedView,
} from './programsQuery';

export type ViewStatus = 'loading' | 'ready' | 'empty' | 'error';
export type ProgView = { status: ViewStatus; rows: ProgramRow[]; total: number; pages: number };

export type ToastMsg = {
  id: number;
  kind: 'ok' | 'err';
  title: string;
  desc: string;
  undo?: () => Promise<void>;
  reload?: () => void;
};
export type StageConfirmReq = { row: ProgramRow; stage: number; from: number; to: number; user: string };

const SEARCH_DEBOUNCE_MS = 200;
const DEFAULT_USER = 'Thanapol';

function getStored(key: string, fallback: string): string {
  try {
    return localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}
function setStored(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // quota / private mode
  }
}
// initProgState(): legacy Quick Add keys are purged
function purgeQuickAddKeys(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('aoi_quick_')) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    // storage blocked
  }
}

class ProgError extends Error {
  readonly conflict: boolean;
  constructor(message: string, conflict: boolean) {
    super(message);
    this.conflict = conflict;
  }
}

// AOI api.js: a refused answer -> Error(json.errors.join(' ') || fallback); 409 / conflict marked
function okOrThrow(res: WriteResult, fallback: string): WriteResult {
  if (res && res.success === true) return res;
  const msg = Array.isArray(res?.errors) && res.errors.length ? res.errors.join(' ') : fallback;
  throw new ProgError(msg, !!res?.conflict || res?.status_code === 409);
}

const errMessage = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useProgramsState(boot: ProgramsBootstrap) {
  const location = useLocation();
  const navigate = useNavigate();

  const [query, setQuery] = useState<ProgQuery>(() => queryFromSearch(location.search));
  const [searchInput, setSearchInputState] = useState(query.search);
  const [view, setView] = useState<ProgView>({ status: 'loading', rows: [], total: 0, pages: 1 });
  const [kpi, setKpi] = useState<ProgramsKpi | null>(null);
  const [owners, setOwners] = useState<string[]>(boot.programOwners ?? []);
  const [operators, setOperators] = useState<OperatorOption[]>(boot.programOperators ?? []);
  const [currentUser, setCurrentUser] = useState(() => getStored('aoi_prog_user', DEFAULT_USER));
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [confirm, setConfirm] = useState<StageConfirmReq | null>(null);
  const [flashIds, setFlashIds] = useState<ReadonlySet<number>>(new Set());

  useEffect(purgeQuickAddKeys, []);

  // refs for callbacks that outlive a render (async POSTs, timers, live sync)
  const queryRef = useRef(query);
  queryRef.current = query;
  const viewRef = useRef(view);
  viewRef.current = view;
  const kpiRef = useRef(kpi);
  kpiRef.current = kpi;
  const userRef = useRef(currentUser);
  userRef.current = currentUser;
  const confirmRef = useRef(confirm);
  confirmRef.current = confirm;
  const loader = useRef(new LatestRequest());
  const toastSeq = useRef(0);
  const flashTimers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  useEffect(() => {
    const timers = flashTimers.current;
    const l = loader.current;
    return () => {
      l.cancel();
      timers.forEach((t) => clearTimeout(t));
    };
  }, []);

  // ── toast (toast-undo.js) ────────────────────────────────────────────
  const showToast = useCallback((m: Omit<ToastMsg, 'id'>) => setToast({ ...m, id: ++toastSeq.current }), []);
  const showError = useCallback(
    (title: string, desc: string, reload?: () => void) => showToast({ kind: 'err', title, desc, reload }),
    [showToast],
  );
  const closeToast = useCallback(() => setToast(null), []);

  // ── loads ─────────────────────────────────────────────────────────────
  // silent = live sync: no loading view, keeps what it has on failure; returns
  // whether the server answered (useLiveSync).
  const load = useCallback(async (silent = false): Promise<boolean> => {
    const l = loader.current;
    if (silent && l.inflight) return true;
    const t = l.start();
    if (!silent) setView((v) => ({ ...v, status: 'loading' }));
    try {
      const res = await getPrograms(apiParams(queryRef.current), { signal: t.signal });
      if (!t.current()) return true;
      if (!res || res.success !== true) {
        throw new Error((res as unknown as WriteResult)?.error || 'ไม่สามารถโหลดข้อมูลโปรแกรมได้');
      }
      const rows = Array.isArray(res.data) ? res.data : [];
      const next: ProgView = {
        status: rows.length > 0 ? 'ready' : 'empty',
        rows,
        total: res.total || 0,
        pages: res.pages || 1,
      };
      if (silent) {
        const prev = viewRef.current;
        const same =
          prev.status === next.status &&
          prev.total === next.total &&
          prev.pages === next.pages &&
          JSON.stringify(prev.rows) === JSON.stringify(rows);
        if (!same) {
          const before = new Map(prev.rows.map((r) => [r.id, JSON.stringify(r)]));
          const changed = rows.filter((r) => before.has(r.id) && before.get(r.id) !== JSON.stringify(r)).map((r) => r.id);
          setView(next);
          changed.forEach(flashRow);
        }
        if (res.kpi && JSON.stringify(res.kpi) !== JSON.stringify(kpiRef.current)) setKpi(res.kpi);
      } else {
        setView(next);
        if (res.kpi) setKpi(res.kpi);
      }
      if (Array.isArray(res.owners)) setOwners(res.owners);
      if (Array.isArray(res.operators)) setOperators(res.operators);
      return true;
    } catch (err) {
      if (!t.current()) return true;
      if (silent) return false;
      console.error('AOI Programs load error:', err);
      setView((v) => ({ ...v, status: 'error' }));
      return false;
    } finally {
      t.end();
    }
    // flashRow is stable (refs only)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const queryKey = JSON.stringify(apiParams(query));
  useEffect(() => {
    void load(false);
  }, [queryKey, load]);

  useLiveSync('programs', () => load(true));

  // syncProgUrl(): replace, other params kept
  const searchRef = useRef(location.search);
  searchRef.current = location.search;
  useEffect(() => {
    const next = searchWithQuery(searchRef.current, query);
    if (next !== searchRef.current) navigate({ pathname: location.pathname, search: next, hash: location.hash }, { replace: true });
    // only the query decides; location is read through searchRef
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  // ── command bar ───────────────────────────────────────────────────────
  const debounce = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(debounce.current), []);
  const setSearchInput = useCallback((v: string) => {
    setSearchInputState(v);
    clearTimeout(debounce.current);
    debounce.current = setTimeout(() => {
      const val = v.trim();
      setQuery((q) => (q.search === val ? q : { ...q, search: val, page: 1 }));
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  const setFilter = useCallback((key: ProgFilterKey, value: string) => setQuery((q) => ({ ...q, [key]: value, page: 1 })), []);
  const setPageSize = useCallback((size: PageSize) => setQuery((q) => ({ ...q, pageSize: size, page: 1 })), []);
  const goToPage = useCallback((page: number) => setQuery((q) => (q.page === page ? q : { ...q, page })), []);
  const savedView = useCallback((v: SavedView) => setQuery((q) => applySavedView(q, v)), []);
  const clearFilters = useCallback(() => {
    clearTimeout(debounce.current);
    setSearchInputState('');
    setQuery((q) => ({ ...q, ...EMPTY_FILTERS, page: 1 }));
  }, []);

  // ── rows ──────────────────────────────────────────────────────────────
  function flashRow(id: number) {
    setFlashIds((s) => new Set(s).add(id));
    clearTimeout(flashTimers.current.get(id));
    flashTimers.current.set(
      id,
      setTimeout(() => {
        flashTimers.current.delete(id);
        setFlashIds((s) => {
          const n = new Set(s);
          n.delete(id);
          return n;
        });
      }, 1300),
    );
  }

  const putRow = useCallback((p: ProgramRow, flash = true) => {
    setView((v) => ({ ...v, rows: v.rows.map((r) => (r.id === p.id ? p : r)) }));
    if (flash) flashRow(p.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const findRow = (id: number) => viewRef.current.rows.find((r) => r.id === id);

  const syncOperatorLists = (res: WriteResult, fallbackName: string | null) => {
    if (Array.isArray(res.owners)) setOwners(res.owners as string[]);
    if (Array.isArray(res.operators)) setOperators(res.operators as OperatorOption[]);
    else if (fallbackName) {
      setOperators((ops) =>
        ops.some((o) => o.name.toLowerCase() === fallbackName.toLowerCase())
          ? ops
          : [...ops, { name: fallbackName, count: 0 }].sort((a, b) => a.name.localeCompare(b.name)),
      );
    }
  };

  const undoCall = async (programId: number, auditId: unknown): Promise<WriteResult> =>
    okOrThrow(
      await postProgramUndo({ program_id: programId, audit_id: auditId, operator: userRef.current || DEFAULT_USER }),
      'ไม่สามารถเลิกทำรายการได้ กรุณาลองใหม่อีกครั้ง',
    );

  // ── stages (stepper.js) ───────────────────────────────────────────────
  // Every status change asks first (StageConfirm); nothing is saved until confirmed.
  const requestStageChange = useCallback((id: number, stage: number, to: number) => {
    if (confirmRef.current) return;
    const row = findRow(id);
    if (!row) return;
    const from = stageVal(row, stage);
    if (from === to) return;
    setConfirm({ row, stage, from, to, user: (userRef.current || '').trim() });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cycleStage = useCallback(
    (id: number, stage: number) => {
      const row = findRow(id);
      if (row) requestStageChange(id, stage, nextStageStatus(stageVal(row, stage)));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [requestStageChange],
  );

  const applyStageUpdate = async (id: number, stage: number, to: number) => {
    const original = findRow(id);
    if (!original) return;
    const oldStatus = stageVal(original, stage);
    const user = userRef.current || DEFAULT_USER;
    putRow(to === 0 ? withStage(original, stage, 0, '', '') : withStage(original, stage, to, user, new Date().toISOString()));
    try {
      const res = okOrThrow(
        await postProgramStage({ action: 'stage', id, stage, status: to, version: original.version, operator: user, note: null }),
        'ไม่สามารถบันทึกสถานะขั้นตอนได้ กรุณาลองใหม่อีกครั้ง',
      );
      if (res.program) putRow(res.program as ProgramRow, false);
      if (res.kpi) setKpi(res.kpi as ProgramsKpi);
      if (Array.isArray(res.owners)) setOwners(res.owners as string[]);
      const sName = STAGE_NAMES[stage] || `ขั้นที่ ${stage}`;
      showToast({
        kind: 'ok',
        title: `อัปเดตขั้น ${stage} (${sName}) สำเร็จ`,
        desc: `${original.product_model} · ${original.side} → ${stageStatusLabel(to)}`,
        undo: async () => {
          const u = await undoCall(id, res.audit_id);
          if (u.program) putRow(u.program as ProgramRow);
          if (u.kpi) setKpi(u.kpi as ProgramsKpi);
          showToast({ kind: 'ok', title: 'เลิกทำสำเร็จ', desc: `คืนค่า ${original.product_model} (${original.side}) เป็น ${stageStatusLabel(oldStatus)}` });
        },
      });
    } catch (err) {
      console.error('Stage update failed:', err);
      putRow(original, false);
      if (err instanceof ProgError && err.conflict) {
        showError('ข้อมูลถูกแก้ไขโดยผู้อื่น', 'มีผู้ใช้อื่นอัปเดตรายการนี้ไปแล้ว กรุณากดโหลดข้อมูลใหม่', () => void load(false));
      } else {
        showError('บันทึกสถานะไม่สำเร็จ', errMessage(err));
      }
    }
  };

  const resolveConfirm = (ok: boolean) => {
    const c = confirmRef.current;
    confirmRef.current = null;
    setConfirm(null);
    if (ok && c) void applyStageUpdate(c.row.id, c.stage, c.to);
  };

  // ── technician (table.js openOperatorDropdown) ────────────────────────
  const assignOwner = async (id: number, owner: string, isNew: boolean) => {
    const row = findRow(id);
    if (!row) return;
    const clean = owner.trim();
    if (!isNew && clean === (row.owner || '').trim()) return;
    if (clean !== '') {
      userRef.current = clean;
      setCurrentUser(clean);
      setStored('aoi_prog_user', clean);
    }
    try {
      const res = okOrThrow(
        await postProgramStage({ owner: clean, action: 'meta', id, version: row.version, operator: userRef.current || DEFAULT_USER }),
        'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
      );
      if (res.program) putRow(res.program as ProgramRow);
      syncOperatorLists(res, clean);
      showToast({
        kind: 'ok',
        title: clean ? (isNew ? 'เพิ่มและระบุผู้ทำสำเร็จ' : 'อัปเดตผู้ทำสำเร็จ') : 'ล้างค่าผู้ทำสำเร็จ',
        desc: `${row.product_model} (${row.side}) → ${clean || 'ยังไม่มอบหมาย'}`,
        undo: res.audit_id
          ? async () => {
              const u = await undoCall(id, res.audit_id);
              if (u.program) putRow(u.program as ProgramRow);
              showToast({ kind: 'ok', title: 'เลิกทำสำเร็จ', desc: `คืนค่าผู้ทำของ ${row.product_model} เรียบร้อย` });
            }
          : undefined,
      });
    } catch (err) {
      showError('อัปเดตผู้ทำไม่สำเร็จ', errMessage(err));
    }
  };

  const addOperator = async (name: string): Promise<boolean> => {
    if (!name) return false;
    try {
      const res = okOrThrow(
        await postProgramStage({ action: 'add_operator', name, operator: userRef.current || name }),
        'ไม่สามารถเพิ่มผู้ทำใหม่ได้',
      );
      syncOperatorLists(res, name);
      showToast({ kind: 'ok', title: 'บันทึกตัวเลือกสำเร็จ', desc: `เพิ่มผู้ทำ "${name}" เข้าสู่ระบบเรียบร้อย` });
      return true;
    } catch (err) {
      showError('เพิ่มผู้ทำไม่สำเร็จ', errMessage(err));
      return false;
    }
  };

  const deleteOperator = async (name: string): Promise<void> => {
    try {
      const res = okOrThrow(
        await postProgramStage({ action: 'delete_operator', name, operator: userRef.current || '' }),
        'ไม่สามารถลบผู้ทำได้',
      );
      syncOperatorLists(res, null);
      showToast({ kind: 'ok', title: 'ลบตัวเลือกสำเร็จ', desc: `ลบผู้ทำ "${name}" ออกจากรายการตัวเลือกแล้ว` });
    } catch (err) {
      showError('ลบผู้ทำไม่สำเร็จ', errMessage(err));
    }
  };

  // ── remark (table.js edit-note) ───────────────────────────────────────
  const saveNote = async (id: number, newNote: string) => {
    const row = findRow(id);
    if (!row) return;
    const clean = newNote.trim();
    if (clean === (row.note || '')) return;
    try {
      const res = okOrThrow(
        await postProgramStage({ note: clean, action: 'meta', id, version: row.version, operator: userRef.current || DEFAULT_USER }),
        'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองใหม่อีกครั้ง',
      );
      if (res.program) putRow(res.program as ProgramRow);
      showToast({
        kind: 'ok',
        title: 'บันทึกหมายเหตุสำเร็จ',
        desc: `${row.product_model} (${row.side})`,
        undo: res.audit_id
          ? async () => {
              const u = await undoCall(id, res.audit_id);
              if (u.program) putRow(u.program as ProgramRow);
              showToast({ kind: 'ok', title: 'เลิกทำสำเร็จ', desc: `คืนค่าหมายเหตุของ ${row.product_model} เรียบร้อย` });
            }
          : undefined,
      });
    } catch (err) {
      showError('บันทึกหมายเหตุไม่สำเร็จ', errMessage(err));
    }
  };

  // ── undo (toast button or Ctrl+Z) ─────────────────────────────────────
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const runUndo = useCallback(async () => {
    const action = toastRef.current?.undo;
    if (!action) return;
    toastRef.current = null;
    setToast(null);
    try {
      await action();
    } catch (err) {
      showError('เลิกทำไม่สำเร็จ', errMessage(err));
    }
  }, [showError]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const a = document.activeElement;
      if (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA')) return;
      if (!toastRef.current?.undo) return;
      e.preventDefault();
      void runUndo();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [runUndo]);

  const reload = useCallback(() => void load(false), [load]);

  return useMemo(
    () => ({
      query,
      searchInput,
      view,
      kpi,
      owners,
      operators,
      currentUser,
      toast,
      confirm,
      flashIds,
      setSearchInput,
      setFilter,
      setPageSize,
      goToPage,
      savedView,
      clearFilters,
      reload,
      requestStageChange,
      cycleStage,
      resolveConfirm,
      assignOwner,
      addOperator,
      deleteOperator,
      saveNote,
      runUndo,
      closeToast,
    }),
    // the action functions read refs; the state values are what changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [query, searchInput, view, kpi, owners, operators, currentUser, toast, confirm, flashIds],
  );
}

export type ProgramsState = ReturnType<typeof useProgramsState>;
