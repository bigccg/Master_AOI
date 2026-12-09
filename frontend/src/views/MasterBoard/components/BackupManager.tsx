// Data Backup & Restore window ("Data Time-Machine", administrators), after AOI
// components/backup-manager.php + assets/js/components/backup-manager.js: timeline of
// snapshots with filters, manual commit, .json import / download, retention settings,
// diff inspector and atomic restore. Texts are AOI's. Backups are AOI data only
// (api/backup.php is not line-aware), so Master SPI has no button (aoi/AoiShell.tsx).
// A restore refreshes the bootstrap and emitDataChanged() reloads the page's table.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import {
  ArrowLeft, Bookmark, CalendarCheck, CircleAlert, CircleCheck, Download, FileUp, History, Layers, Loader2, Plus, RotateCw, Save, ShieldCheck,
  Trash2, X, ShieldHalf, FileDown, GitCompare,
} from 'lucide-react';
import { closeAdminModal, openAdminModalNow, subscribeAdminModal } from '@/aoi/adminModalsStore';
import { AdminAuthError } from '@/aoi/api/client';
import { backupDownloadUrl, getBackupDiff, getBackupList, postBackup, uploadBackup } from '@/aoi/api/endpoints';
import { useBootstrapState } from '@/aoi/BootstrapContext';
import { emitDataChanged } from '@/aoi/dataEvents';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { WriteResult } from '@/aoi/types';

type Snapshot = {
  id: number;
  snapshot_type: 'manual' | 'uploaded' | 'monthly_auto' | 'pre_restore';
  type_label: string;
  period_ym: string;
  period_label: string;
  title: string;
  board_count: number;
  program_count: number;
  last_number_code: string | null;
  checksum: string;
  short_hash: string;
  created_at: string;
};
type StatusCounts = { G?: number; D?: number; GD?: number };
type Current = { board_count: number; program_count: number; zone_count: number; sheet_count: number; last_number_code: string | null; status_counts?: StatusCounts };
type Settings = { retention_months: number; auto_monthly_enabled: boolean; options?: number[] };
type BmData = {
  snapshots: Snapshot[];
  counts: { total: number; monthly_auto: number; manual: number; pre_restore: number };
  current: Current;
  settings: Settings;
};
type DiffRow = { code: string; sheet: string; shelf: string; product: string; status?: string; side?: string; changes?: Record<string, { current?: string; snapshot?: string }> };
type DiffCounts = { added_since_snapshot_count?: number; deleted_since_snapshot_count?: number; modified_since_snapshot_count?: number };
type DiffData = {
  snapshot: Snapshot;
  current: Current;
  is_identical: boolean;
  boards_diff: DiffCounts & { added_since_snapshot?: DiffRow[]; deleted_since_snapshot?: DiffRow[]; modified_since_snapshot?: DiffRow[] };
  magazines_diff?: unknown[];
  programs_diff?: DiffCounts;
};
type Filter = 'all' | 'monthly_auto' | 'manual' | 'pre_restore';

const T = {
  title: 'สำรองและย้อนคืนข้อมูลรายเดือน / Data Backup & Time-Machine',
  subtitle: 'เปรียบเทียบความต่าง (Diff) และย้อนข้อมูลกลับ (Restore) เหมือน Git สำหรับฐานข้อมูล · ไม่กระทบโค้ดหรือระบบเว็บ',
  loading: 'กำลังซิงค์ไทม์ไลน์จุดสำรองข้อมูล... / Loading snapshots',
  loadFailed: 'ไม่สามารถโหลดข้อมูลจุดสำรองได้ กรุณาลองใหม่อีกครั้ง',
  netTitle: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้',
  netText: 'กรุณาตรวจสอบการเชื่อมต่อเครือข่ายแล้วลองใหม่',
  netFlash: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาลองใหม่',
};

const num = (n: unknown) => Number(n || 0).toLocaleString();
const firstErr = (r: WriteResult, fallback: string) => (r.errors && r.errors[0]) || r.error || fallback;
const asData = <T,>(r: WriteResult) => r.data as T;

export default function BackupManager() {
  const open = useSyncExternalStore(subscribeAdminModal, openAdminModalNow, openAdminModalNow);
  return open === 'backup' ? <BackupDialog /> : null;
}

const TYPE_ICON = { monthly_auto: CalendarCheck, pre_restore: ShieldCheck, uploaded: FileUp, manual: Bookmark } as const;
const TYPE_TONE: Record<string, string> = {
  monthly_auto: 'bg-success/10 text-success border-success/30',
  pre_restore: 'bg-warning/10 text-warning border-warning/30',
  uploaded: 'bg-info/10 text-info border-info/30',
  manual: 'bg-primary/10 text-primary border-primary/30',
};

function BackupDialog() {
  const { refresh } = useBootstrapState();
  const [data, setData] = useState<BmData | null>(null);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errTitle, setErrTitle] = useState('');
  const [errText, setErrText] = useState('');
  const [view, setView] = useState<'list' | 'diff'>('list');
  const [diff, setDiff] = useState<DiffData | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [confirmDelete, setConfirmDelete] = useState(0);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<{ msg: string; err: boolean } | null>(null);
  const [live, setLive] = useState('');
  const [ret, setRet] = useState(12);
  const [auto, setAuto] = useState(true);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const noticeT = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    return () => {
      opener?.focus?.({ preventScroll: true });
      clearTimeout(noticeT.current);
    };
  }, []);

  const syncSettings = (d: BmData) => {
    setRet(Number(d.settings?.retention_months || 12));
    setAuto(!!d.settings?.auto_monthly_enabled);
  };
  const adopt = (d: BmData) => {
    setData(d);
    syncSettings(d);
  };

  const flashNotice = (msg: string, err = false) => {
    if (!msg) return;
    setNotice({ msg, err });
    clearTimeout(noticeT.current);
    noticeT.current = setTimeout(() => setNotice(null), err ? 5200 : 3200);
  };
  const announce = (text: string) => {
    setLive('');
    setTimeout(() => setLive(text), 30);
  };

  const load = useCallback(async () => {
    setPhase('loading');
    setView('list');
    setDiff(null);
    setConfirmDelete(0);
    try {
      const res = await getBackupList();
      if (!res.success) {
        setErrTitle('โหลดข้อมูลไม่สำเร็จ');
        setErrText(firstErr(res, T.loadFailed));
        setPhase('error');
        return;
      }
      adopt(asData<BmData>(res));
      setPhase('ready');
    } catch (err) {
      console.error(err);
      if (err instanceof AdminAuthError) {
        setErrTitle('โหลดข้อมูลไม่สำเร็จ');
        setErrText(err.message || T.loadFailed);
      } else {
        setErrTitle(T.netTitle);
        setErrText(T.netText);
      }
      setPhase('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // one POST at a time; the page shows the busy state, failures flash AOI's message
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch (err) {
      console.error(err);
      showFlash('err', err instanceof AdminAuthError ? err.message || MSG.networkError : T.netFlash);
    } finally {
      setBusy(false);
    }
  };

  const fail = (res: WriteResult, fallback: string, inNotice = true) => {
    const err = firstErr(res, fallback);
    showFlash('err', err);
    if (inNotice) flashNotice(err, true);
  };

  const saveSettings = (months?: number) =>
    run(async () => {
      const retentionMonths = months ?? ret;
      const res = await postBackup('update_settings', { retention_months: retentionMonths, auto_monthly_enabled: auto });
      if (res.success) {
        adopt(asData<BmData>(res));
        showFlash('ok', String(res.message ?? ''));
        announce(String(res.message ?? ''));
        flashNotice(String(res.message ?? ''));
      } else fail(res, 'บันทึกตั้งค่าไม่สำเร็จ');
    });

  const createSnapshot = () =>
    run(async () => {
      const res = await postBackup('create', { title: draft.trim() });
      if (res.success) {
        adopt(asData<BmData>(res));
        setDraft('');
        showFlash('ok', String(res.message ?? ''));
        announce(String(res.message ?? ''));
        flashNotice(String(res.message ?? ''));
      } else fail(res, 'สร้างจุดสำรองไม่สำเร็จ');
    });

  const openDiff = (id: number) =>
    run(async () => {
      const res = await getBackupDiff(id);
      if (!res.success) {
        fail(res, 'ไม่สามารถเปรียบเทียบจุดสำรองได้');
        return;
      }
      setDiff(asData<DiffData>(res));
      setView('diff');
    });

  const restore = (id: number) =>
    run(async () => {
      const res = await postBackup('restore', { id });
      if (!res.success) {
        fail(res, 'กู้คืนข้อมูลไม่สำเร็จ', false);
        return;
      }
      showFlash('ok', String(res.message ?? ''));
      announce(String(res.message ?? ''));
      closeAdminModal();
      try {
        await refresh();
      } catch (err) {
        console.error('Backup restore: bootstrap refresh failed:', err);
      }
      emitDataChanged();
    });

  const deleteSnapshot = (id: number) =>
    run(async () => {
      const res = await postBackup('delete', { id });
      setConfirmDelete(0);
      if (res.success) {
        adopt(asData<BmData>(res));
        showFlash('ok', String(res.message ?? ''));
        flashNotice(String(res.message ?? ''));
      } else fail(res, 'ลบจุดสำรองไม่สำเร็จ', false);
    });

  const upload = (file: File) =>
    run(async () => {
      const fd = new FormData();
      fd.append('action', 'upload');
      fd.append('backup_file', file);
      const res = await uploadBackup(fd);
      if (res.success) {
        adopt(asData<BmData>(res));
        setFilter('all');
        showFlash('ok', String(res.message ?? ''));
        flashNotice(String(res.message ?? ''));
      } else fail(res, 'นำเข้าไฟล์สำรองไม่สำเร็จ');
    });

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const t = e.target as HTMLElement;
    if (e.key === 'Escape') {
      if (t.closest?.('select')) return; // an open dropdown closes itself first
      e.stopPropagation();
      if (t.id === 'bm-checkpoint-title' && draft) setDraft('');
      else if (confirmDelete) setConfirmDelete(0);
      else if (view === 'diff') setView('list');
      else closeAdminModal();
    } else if (e.key === 'Enter' && t.id === 'bm-checkpoint-title') {
      e.preventDefault();
      if (!busy) void createSnapshot();
    } else if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && view === 'list') {
      e.preventDefault();
      titleRef.current?.focus();
      titleRef.current?.select();
    }
  };

  const counts = data?.counts ?? { total: 0, monthly_auto: 0, manual: 0, pre_restore: 0 };
  const retMonths = Number(data?.settings?.retention_months || 12);
  const modeInfo = view === 'diff' && diff ? `snapshot #${diff.snapshot.id} (${diff.snapshot.period_ym})` : `${counts.total} snapshots · auto keep ${retMonths}m`;
  const autoOn = !!data?.settings?.auto_monthly_enabled;

  return (
    <div
      className="gm-overlay no-print fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) closeAdminModal();
      }}
    >
      <div
        id="bm-window"
        className="gm-window relative flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="bm-title"
        aria-describedby="bm-subtitle"
        onKeyDown={onKeyDown}
      >
        <header className="flex flex-wrap items-start gap-3 border-b border-base-200 px-5 py-3">
          <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">
            <History size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
              <span className="rounded border border-primary/30 bg-primary/10 px-1.5 py-0.5 text-primary">GIT-STYLE DATA TIME-MACHINE</span>
              <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 ${autoOn ? 'border-success/30 bg-success/10 text-success' : 'border-base-300 bg-base-200 text-base-content/60'}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${autoOn ? 'bg-success' : 'bg-base-content/40'}`} aria-hidden="true" />
                {data ? (autoOn ? `Auto Monthly · Keep ${retMonths}m` : 'Auto Monthly Paused') : 'Auto Monthly Active'}
              </span>
            </div>
            <h3 id="bm-title" className="text-base font-bold tracking-tight text-base-content">{T.title}</h3>
            <p id="bm-subtitle" className="text-xs text-base-content/60">{T.subtitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 text-xs" aria-label="มุมมองการทำงาน">
              <button
                type="button"
                disabled={phase !== 'ready'}
                onClick={() => setView('list')}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 ${view === 'list' ? 'border-primary/30 bg-primary/10 text-primary' : 'border-base-300'}`}
              >
                <span className="font-mono text-[10px]">1</span>
                <span>ไทม์ไลน์จุดสำรอง</span>
              </button>
              <span aria-hidden="true">›</span>
              <button
                type="button"
                disabled={!diff}
                onClick={() => diff && setView('diff')}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 disabled:opacity-40 ${view === 'diff' ? 'border-primary/30 bg-primary/10 text-primary' : 'border-base-300'}`}
              >
                <span className="font-mono text-[10px]">2</span>
                <span>เปรียบเทียบ &amp; กู้คืน</span>
              </button>
            </div>
            <button type="button" aria-label="ปิดหน้าต่าง / Close" onClick={() => closeAdminModal()} className="btn btn-ghost btn-sm btn-square">
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="relative min-h-0 flex-1">
          {notice ? (
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute left-1/2 top-2 z-10 flex -translate-x-1/2 items-center gap-1.5 rounded-full border px-3 py-1 text-xs shadow-md ${notice.err ? 'border-error/30 bg-error/10 text-error' : 'border-success/30 bg-success/10 text-success'}`}
            >
              {notice.err ? <CircleAlert size={13} /> : <CircleCheck size={13} />}
              <span>{notice.msg}</span>
            </div>
          ) : null}
          <div aria-busy={phase === 'loading' || busy} className={`max-h-[70vh] overflow-y-auto px-5 py-4 transition-opacity${busy ? ' pointer-events-none opacity-60' : ''}`}>
            {phase === 'loading' ? (
              <div role="status" className="flex flex-col items-center gap-2 py-12 text-sm text-base-content/60">
                <Loader2 size={20} className="animate-spin text-primary" aria-hidden="true" />
                {T.loading}
              </div>
            ) : phase === 'error' ? (
              <div role="alert" className="flex items-start gap-2 rounded-lg border border-error/30 bg-error/10 p-3 text-sm text-error">
                <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
                <div>
                  <b>{errTitle}</b>
                  <p className="mt-0.5 text-xs">{errText}</p>
                </div>
              </div>
            ) : data && view === 'diff' && diff ? (
              <DiffView d={diff} />
            ) : data ? (
              <ListView
                data={data}
                filter={filter}
                onFilter={(f) => {
                  setFilter(f);
                  setConfirmDelete(0);
                }}
                ret={ret}
                setRet={setRet}
                auto={auto}
                setAuto={setAuto}
                draft={draft}
                setDraft={setDraft}
                titleRef={titleRef}
                fileRef={fileRef}
                confirmDelete={confirmDelete}
                setConfirmDelete={setConfirmDelete}
                onSave={(m) => void saveSettings(m)}
                onCreate={() => void createSnapshot()}
                onDiff={(id) => void openDiff(id)}
                onDelete={(id) => void deleteSnapshot(id)}
                onUpload={(f) => void upload(f)}
              />
            ) : null}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-base-200 px-5 py-2.5">
          {phase === 'error' ? (
            <>
              <button type="button" className="btn btn-ghost btn-sm gap-1.5 text-xs" onClick={() => closeAdminModal()}>
                <X size={13} aria-hidden="true" />ปิด / Close
              </button>
              <button type="button" className="btn btn-sm gap-1.5 border-0 bg-primary text-xs text-primary-content hover:brightness-90" onClick={() => void load()}>
                <RotateCw size={13} aria-hidden="true" />ลองใหม่ / Retry
              </button>
            </>
          ) : view === 'diff' && diff ? (
            <>
              <button type="button" className="btn btn-ghost btn-sm gap-1.5 text-xs" onClick={() => setView('list')}>
                <ArrowLeft size={13} aria-hidden="true" />กลับไปไทม์ไลน์ / Back to Timeline
              </button>
              <button
                type="button"
                disabled={busy}
                className="btn btn-sm gap-1.5 border-0 bg-primary text-xs font-semibold text-primary-content hover:brightness-90"
                onClick={() => void restore(diff.snapshot.id)}
              >
                {busy ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <History size={13} aria-hidden="true" />}
                <span>ยืนยันย้อนข้อมูลกลับไปยังจุดนี้ / Restore Data Now</span>
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-ghost btn-sm gap-1.5 text-xs" onClick={() => closeAdminModal()}>
              <X size={13} aria-hidden="true" />
              <span>ปิดหน้าต่าง / Close</span>
            </button>
          )}
        </div>

        <footer className="flex items-center justify-between gap-2 border-t border-base-200 px-4 py-1.5 text-[10px] text-base-content/50">
          <span className="inline-flex items-center gap-1 font-semibold">
            <ShieldHalf size={9} aria-hidden="true" />
            <span>{view === 'diff' ? 'DIFF & RESTORE' : 'DATA TIME-MACHINE'}</span>
          </span>
          <b className="hidden sm:inline">{phase === 'ready' ? modeInfo : 'syncing snapshots...'}</b>
          <span className="space-x-2">
            <span><kbd>/</kbd> commit</span>
            <span><kbd>Esc</kbd> close / back</span>
          </span>
        </footer>
        <p className="sr-only" role="status" aria-live="polite">{live}</p>
      </div>
    </div>
  );
}

// ── list ────────────────────────────────────────────────────────────────

type ListProps = {
  data: BmData;
  filter: Filter;
  onFilter: (f: Filter) => void;
  ret: number;
  setRet: (n: number) => void;
  auto: boolean;
  setAuto: (b: boolean) => void;
  draft: string;
  setDraft: (s: string) => void;
  titleRef: React.RefObject<HTMLInputElement | null>;
  fileRef: React.RefObject<HTMLInputElement | null>;
  confirmDelete: number;
  setConfirmDelete: (id: number) => void;
  onSave: (months?: number) => void;
  onCreate: () => void;
  onDiff: (id: number) => void;
  onDelete: (id: number) => void;
  onUpload: (f: File) => void;
};

function Stat({ icon, label, value, tone, code }: { icon: React.ReactNode; label: string; value: string; tone: string; code?: boolean }) {
  return (
    <div className={`rounded-lg border p-2 ${tone}`}>
      <div className="flex items-center gap-1 text-[10px] font-medium opacity-80">{icon}{label}</div>
      <div className={`mt-0.5 font-bold ${code ? 'truncate font-mono text-xs' : 'text-lg'}`} title={code ? value : undefined}>{value}</div>
    </div>
  );
}

function ListView(p: ListProps) {
  const { data } = p;
  const cur = data.current;
  const sc = cur.status_counts ?? {};
  const total = Number(cur.board_count || 0);
  const pctG = total > 0 ? Math.round((Number(sc.G || 0) / total) * 100) : 0;
  const pctD = total > 0 ? Math.round((Number(sc.D || 0) / total) * 100) : 0;
  const pctGD = total > 0 ? Math.max(0, 100 - pctG - pctD) : 0;
  const retMonths = Number(data.settings.retention_months || 12);
  const options = [...(data.settings.options?.length ? data.settings.options : [1, 3, 6, 12, 18, 24, 36, 60])];
  if (!options.includes(retMonths)) options.push(retMonths);
  options.sort((a, b) => a - b);
  const usage = Math.min(100, Math.round((Number(data.counts.monthly_auto || 0) / Math.max(1, retMonths)) * 100));

  const all = data.snapshots;
  const filtered = all.filter((s) => (p.filter === 'all' ? true : p.filter === 'manual' ? s.snapshot_type === 'manual' || s.snapshot_type === 'uploaded' : s.snapshot_type === p.filter));
  const newestId = all.length ? Number(all[0].id) : 0;

  const tab = (f: Filter, icon: React.ReactNode, label: string, n: number) => (
    <button
      key={f}
      type="button"
      role="tab"
      aria-selected={p.filter === f}
      aria-controls="bm-timeline"
      onClick={() => p.onFilter(f)}
      className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-colors ${p.filter === f ? 'bg-base-100 font-semibold text-base-content shadow-sm' : 'text-base-content/60 hover:text-base-content'}`}
    >
      {icon}
      <span>{label}</span>
      <b className="rounded bg-base-200 px-1 text-[10px]">{n}</b>
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="grid gap-3 lg:grid-cols-2">
        <section aria-label="สถานะข้อมูลปัจจุบัน" className="rounded-xl border border-base-300 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">ข้อมูลในระบบปัจจุบัน (Live Database)</h4>
            <span className="rounded border border-success/30 bg-success/10 px-1.5 py-0.5 text-[10px] text-success">HEAD · ปัจจุบัน</span>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat tone="border-success/30 bg-success/10 text-success" icon={null} label="บอร์ดทั้งหมด" value={num(total)} />
            <Stat tone="border-primary/30 bg-primary/10 text-primary" icon={null} label="รหัสล่าสุด" value={cur.last_number_code || '—'} code />
            <Stat tone="border-warning/30 bg-warning/10 text-warning" icon={null} label="โปรแกรม AOI" value={num(cur.program_count)} />
            <Stat tone="border-info/30 bg-info/10 text-info" icon={null} label="โซน / ชีต" value={`${Number(cur.zone_count || 0)} / ${Number(cur.sheet_count || 0)}`} />
          </div>
          <div className="mt-2" title={`สัดส่วนสถานะบอร์ดปัจจุบัน: G ${sc.G || 0} · D ${sc.D || 0} · G+D ${sc.GD || 0}`}>
            <div className="flex h-2 overflow-hidden rounded-full bg-base-200">
              <span className="bg-success" style={{ width: `${pctG}%` }} />
              <span className="bg-warning/20" style={{ width: `${pctGD}%` }} />
              <span className="bg-error" style={{ width: `${pctD}%` }} />
            </div>
            <div className="mt-1 flex gap-3 text-[11px] text-base-content/60">
              <span>G: <b>{num(sc.G)}</b></span>
              <span>G+D: <b>{num(sc.GD)}</b></span>
              <span>D: <b>{num(sc.D)}</b></span>
            </div>
          </div>
        </section>

        <section aria-label="ตั้งค่าจำนวนเดือนสูงสุดที่เก็บ Auto Backup" className="rounded-xl border border-base-300 p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">ตั้งค่าเก็บ Auto Backup รายเดือน</h4>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs">
              <input type="checkbox" className="toggle toggle-xs toggle-success" checked={p.auto} onChange={(e) => p.setAuto(e.target.checked)} />
              <span>สำรองอัตโนมัติทุกเดือน</span>
            </label>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="bm-retention-months" className="text-xs text-base-content/70">เก็บย้อนหลัง</label>
            <select
              id="bm-retention-months"
              aria-label="จำนวนเดือนสูงสุดที่เก็บ Auto Backup"
              className="select select-xs"
              value={p.ret}
              onChange={(e) => p.setRet(Number(e.target.value))}
            >
              {options.map((m) => (
                <option key={m} value={m}>{`${m} เดือน${m === 12 ? ' (แนะนำ)' : ''} / Keep ${m} mo`}</option>
              ))}
            </select>
            <button type="button" className="btn btn-xs gap-1 border-0 bg-primary text-primary-content hover:brightness-90" onClick={() => p.onSave()}>
              <Save size={12} aria-hidden="true" />
              <span>บันทึกตั้งค่า</span>
            </button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-base-content/60">เลือกด่วน:</span>
            {[3, 6, 12, 24, 36].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  p.setRet(m);
                  p.onSave(m);
                }}
                className={`rounded-full border px-2 py-0.5 ${m === retMonths ? 'border-primary/30 bg-primary/10 text-primary' : 'border-base-300 hover:bg-base-200'}`}
              >
                {m} เดือน
              </button>
            ))}
            <span className="ml-auto text-[11px] text-base-content/60" title="จำนวน Auto Backup รายเดือนที่เก็บอยู่ในขณะนี้เทียบกับเพดานสูงสุด">
              เก็บอยู่ <b>{data.counts.monthly_auto} / {retMonths}</b> เดือน ({usage}%)
            </span>
          </div>
          <p className="mt-2 flex items-start gap-1.5 text-[11px] text-base-content/60">
            <ShieldCheck size={12} className="mt-0.5 shrink-0" aria-hidden="true" />
            ถ่ายสำเนาอัตโนมัติเดือนละ 1 ครั้ง และลบเฉพาะ Auto Backup ที่เก่าเกินกำหนด (Manual Checkpoint จะไม่ถูกลบ)
          </p>
        </section>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              ref={p.titleRef}
              type="text"
              id="bm-checkpoint-title"
              maxLength={120}
              value={p.draft}
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="done"
              aria-label="ชื่อจุดสำรอง (Commit Message)"
              placeholder="ตั้งชื่อจุดสำรอง (Commit Message) เช่น ก่อน Import ล็อตใหญ่ หรือ ก่อนปรับปรุงข้อมูลประจำเดือน…"
              onChange={(e) => p.setDraft(e.target.value)}
              className="input input-sm w-full pr-14 text-xs"
            />
            {p.draft ? (
              <button
                type="button"
                aria-label="ล้างชื่อจุดสำรอง"
                title="ล้างข้อความ (Esc) / Clear (Esc)"
                onClick={() => {
                  p.setDraft('');
                  p.titleRef.current?.focus();
                }}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-base-content/40 hover:text-base-content/70"
              >
                <X size={13} aria-hidden="true" />
              </button>
            ) : (
              <kbd aria-hidden="true" title="กด / เพื่อพิมพ์ชื่อจุดสำรอง" className="absolute right-2 top-1/2 -translate-y-1/2">/</kbd>
            )}
          </div>
          <button type="button" className="btn btn-sm gap-1.5 border-0 bg-primary text-xs text-primary-content hover:brightness-90" onClick={p.onCreate}>
            <Plus size={13} aria-hidden="true" />
            <span>สร้างจุดสำรองตอนนี้ (Commit)</span>
          </button>
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm gap-1.5 border border-base-300 text-xs"
          title="อัปโหลดไฟล์สำรองข้อมูล (.json) ที่เคยดาวน์โหลดไว้เข้าสู่ไทม์ไลน์"
          onClick={() => {
            if (p.fileRef.current) {
              p.fileRef.current.value = '';
              p.fileRef.current.click();
            }
          }}
        >
          <FileUp size={13} aria-hidden="true" />
          <span>นำเข้าไฟล์ .json</span>
        </button>
        <input
          ref={p.fileRef}
          type="file"
          className="hidden"
          accept=".json,application/json"
          aria-hidden="true"
          tabIndex={-1}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) p.onUpload(f);
          }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap gap-1 rounded-lg bg-base-200 p-1" role="tablist" aria-label="ตัวกรองประเภทจุดสำรอง">
          {tab('all', <Layers size={12} aria-hidden="true" />, 'ทั้งหมด', data.counts.total)}
          {tab('monthly_auto', <CalendarCheck size={12} aria-hidden="true" />, 'Auto รายเดือน', data.counts.monthly_auto)}
          {tab('manual', <Bookmark size={12} aria-hidden="true" />, 'สร้างเอง / นำเข้า', data.counts.manual)}
          {tab('pre_restore', <ShieldCheck size={12} aria-hidden="true" />, 'สำรองก่อนกู้คืน', data.counts.pre_restore)}
        </div>
        <span className="text-xs text-base-content/60">
          แสดง <b>{filtered.length}</b> จาก <b>{data.counts.total}</b> จุดสำรอง
        </span>
      </div>

      <div id="bm-timeline" role="tabpanel" aria-label="ไทม์ไลน์จุดสำรอง">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-base-300 py-8 text-center text-xs text-base-content/60">
            <b className="text-sm text-base-content">ยังไม่มีจุดสำรองข้อมูลในหมวดนี้ / No snapshots in this category</b>
            <span>คุณสามารถพิมพ์ชื่อและกดปุ่ม <b>&quot;สร้างจุดสำรองตอนนี้ (Commit)&quot;</b> ด้านบนเพื่อถ่ายสำเนาฐานข้อมูลปัจจุบันได้ทันที</span>
          </div>
        ) : (
          <ul className="space-y-2">
            {filtered.map((s) => {
              const Icon = TYPE_ICON[s.snapshot_type] ?? Bookmark;
              const confirming = p.confirmDelete === Number(s.id);
              return (
                <li key={s.id} data-bm-id={s.id} className={`flex flex-wrap items-center gap-3 rounded-xl border p-3 ${confirming ? 'border-error/30 bg-error/40' : 'border-base-300'}`}>
                  <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border ${TYPE_TONE[s.snapshot_type] ?? ''}`} aria-hidden="true">
                    <Icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${TYPE_TONE[s.snapshot_type] ?? ''}`}>
                        <Icon size={10} aria-hidden="true" />
                        {s.type_label}
                      </span>
                      {Number(s.id) === newestId ? <span className="rounded border border-warning/30 bg-warning/10 px-1.5 py-0.5 text-[10px] text-warning">ล่าสุด (LATEST)</span> : null}
                      <span className="text-sm font-semibold">{s.title}</span>
                      <span className="font-mono text-[10px] text-base-content/50" title={`HMAC-SHA256 Checksum: ${s.checksum}`}>{s.short_hash}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-base-content/60">
                      <span><b>{s.created_at}</b> · {s.period_label}</span>
                      <span>บอร์ด: <b>{num(s.board_count)}</b></span>
                      <span>รหัสล่าสุด: <b>{s.last_number_code || '—'}</b></span>
                      <span>โปรแกรม: <b>{num(s.program_count)}</b></span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {confirming ? (
                      <div role="group" aria-label="ยืนยันการลบจุดสำรอง" className="flex items-center gap-1.5 text-xs">
                        <span className="text-error">ยืนยันลบ?</span>
                        <button type="button" autoFocus className="btn btn-xs gap-1 border-0 bg-error text-error-content hover:brightness-90" onClick={() => p.onDelete(s.id)}>
                          <Trash2 size={12} aria-hidden="true" />
                          <span>ลบจริง</span>
                        </button>
                        <button type="button" className="btn btn-ghost btn-xs" onClick={() => p.setConfirmDelete(0)}>ยกเลิก</button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          title="เปรียบเทียบความต่าง (Diff) และย้อนข้อมูลกลับไปยังจุดนี้"
                          className="btn btn-xs gap-1 border border-primary/30 bg-primary/10 text-primary hover:bg-primary/15"
                          onClick={() => p.onDiff(s.id)}
                        >
                          <GitCompare size={12} aria-hidden="true" />
                          <span>เปรียบเทียบ / กู้คืน</span>
                        </button>
                        <a
                          href={backupDownloadUrl(s.id)}
                          aria-label="ดาวน์โหลดไฟล์สำรองข้อมูล (.json) เก็บไว้ในเครื่อง"
                          title="ดาวน์โหลดไฟล์สำรองข้อมูล (.json) เก็บไว้ในเครื่อง"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-base-300 text-base-content/70 hover:bg-base-200"
                        >
                          <Download size={13} aria-hidden="true" />
                        </a>
                        <button
                          type="button"
                          aria-label="ลบจุดสำรองนี้"
                          title="ลบจุดสำรองนี้"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-base-300 text-base-content/70 hover:bg-error/10 hover:text-error"
                          onClick={() => p.setConfirmDelete(Number(s.id))}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

// ── diff ────────────────────────────────────────────────────────────────

function DiffView({ d }: { d: DiffData }) {
  const snap = d.snapshot;
  const cur = d.current;
  const b = d.boards_diff ?? {};
  const pd = d.programs_diff ?? {};
  const magDiff = d.magazines_diff ?? [];
  const restoreBack = Number(b.deleted_since_snapshot_count || 0);
  const revertEdit = Number(b.modified_since_snapshot_count || 0);
  const removeNew = Number(b.added_since_snapshot_count || 0);

  type Row = { key: string; badge: React.ReactNode; r: DiffRow; detail: string };
  const rows: Row[] = [];
  (b.deleted_since_snapshot ?? []).forEach((r, i) =>
    rows.push({ key: `d${i}`, badge: <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${TYPE_TONE.monthly_auto}`}><Plus size={10} aria-hidden="true" /> กู้คืนกลับมา</span>, r,
      detail: `ถูกลบไปหลังจุดสำรองนี้ → จะถูกนำกลับมา (${r.status || '—'} / ${r.side || ''})` }),
  );
  (b.modified_since_snapshot ?? []).forEach((r, i) =>
    rows.push({ key: `m${i}`, badge: <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] ${TYPE_TONE.pre_restore}`}>ย้อนค่ากลับ</span>, r,
      detail: Object.entries(r.changes ?? {}).map(([field, v]) => `${field}: "${v.current || '—'}" → "${v.snapshot || '—'}"`).join(' · ') }),
  );
  (b.added_since_snapshot ?? []).forEach((r, i) =>
    rows.push({ key: `a${i}`, badge: <span className="inline-flex items-center gap-1 rounded border border-error/30 bg-error/10 px-1.5 py-0.5 text-[10px] text-error">ถอดบอร์ดใหม่ออก</span>, r,
      detail: 'ถูกเพิ่มหลังจุดสำรองนี้ → จะถูกถอดออกหากย้อนกลับไปจุดนี้' }),
  );

  const notes: string[] = [];
  if (magDiff.length > 0) notes.push(`Magazine เปลี่ยนแปลง ${magDiff.length} ชีต`);
  if (pd.added_since_snapshot_count || pd.deleted_since_snapshot_count || pd.modified_since_snapshot_count) {
    notes.push(`โปรแกรม AOI: กู้คืน +${pd.deleted_since_snapshot_count}, ย้อนค่า ~${pd.modified_since_snapshot_count}, ถอดออก -${pd.added_since_snapshot_count}`);
  }

  const kpi = (tone: string, top: string, title: string, desc: string) => (
    <div className={`rounded-xl border p-3 ${tone}`}>
      <div className="text-lg font-bold">{top}</div>
      <div className="text-xs font-semibold">{title}</div>
      <div className="text-[11px] opacity-70">{desc}</div>
    </div>
  );

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-base-300 p-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className={`rounded border px-1.5 py-0.5 text-[10px] ${TYPE_TONE[snap.snapshot_type] ?? ''}`}>{snap.type_label}</span>
            <span className="font-mono text-base-content/50">#{snap.short_hash}</span>
            <span className="text-base-content/60">{snap.created_at} ({snap.period_label})</span>
          </div>
          <h4 className="mt-1 text-sm font-bold">{snap.title}</h4>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <div>
            <div className="text-[10px] text-base-content/50">ปัจจุบัน (HEAD)</div>
            <b>{`${num(cur.board_count)} บอร์ด`}</b>
            <div><code>{cur.last_number_code || '—'}</code></div>
          </div>
          <FileDown size={16} className="-rotate-90 text-base-content/40" aria-hidden="true" />
          <div>
            <div className="text-[10px] text-base-content/50">หลังย้อนข้อมูล (Target)</div>
            <b>{`${num(snap.board_count)} บอร์ด`}</b>
            <div><code>{snap.last_number_code || '—'}</code></div>
          </div>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-3">
        {kpi('border-success/30 bg-success/10 text-success', `+${num(restoreBack)} บอร์ด`, 'กู้คืนบอร์ดที่ถูกลบกลับมา', 'มีอยู่ในจุดสำรองนี้ แต่ถูกลบไปในระบบปัจจุบัน')}
        {kpi('border-warning/30 bg-warning/10 text-warning', `~${num(revertEdit)} บอร์ด`, 'ย้อนค่าบอร์ดที่ถูกแก้ไข', 'ย้อน Shelf, Status, Product หรือ Defects กลับตามจุดสำรอง')}
        {kpi('border-error/30 bg-error/10 text-error', `-${num(removeNew)} บอร์ด`, 'ถอดบอร์ดที่เพิ่งเพิ่มหลังจุดสำรอง', `บอร์ดที่ถูกบันทึกเพิ่มหลังเวลา ${snap.created_at}`)}
      </div>

      {notes.length ? (
        <p className="flex items-start gap-1.5 text-xs text-base-content/70">
          <CircleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span><b>การเปลี่ยนแปลงตารางอื่น:</b> {notes.join(' · ')}</span>
        </p>
      ) : null}

      {rows.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-base-300">
          <table className="table table-xs">
            <thead>
              <tr>
                <th>การเปลี่ยนแปลงเมื่อกู้คืน</th>
                <th>Number Code</th>
                <th>Sheet · Shelf</th>
                <th>Product Model</th>
                <th>รายละเอียดการย้อนค่า (ปัจจุบัน → จุดสำรอง)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ key, badge, r, detail }) => (
                <tr key={key}>
                  <td>{badge}</td>
                  <td><code>{r.code}</code></td>
                  <td><b>{r.sheet}</b> · <span className="rounded bg-base-200 px-1 font-mono">{r.shelf}</span></td>
                  <td>{r.product}</td>
                  <td>{detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-1 rounded-xl border border-dashed border-base-300 py-6 text-center text-xs text-base-content/60">
          <b className="text-sm text-base-content">
            {d.is_identical ? 'ข้อมูลบอร์ดในระบบปัจจุบันตรงกับจุดสำรองนี้ทุกประการ (ไม่พบความต่าง)' : 'ข้อมูลบอร์ดตรงกันทั้งหมด (มีความต่างเฉพาะตารางโปรแกรมหรือ Magazine)'}
          </b>
          <span>คุณยังสามารถกดยืนยันย้อนข้อมูลเพื่อซิงค์ตารางทั้งหมดให้ตรงกับจุดสำรองนี้ได้</span>
        </div>
      )}

      <div className="flex items-start gap-2 rounded-xl border border-success/30 bg-success/10 p-3 text-xs text-success">
        <ShieldHalf size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <div>
          <b>ระบบป้องกันข้อมูลสูญหายอัตโนมัติ (Auto Pre-Restore Safety Backup)</b>
          <p className="mt-0.5">ก่อนเขียนทับฐานข้อมูล ระบบจะถ่ายสำเนาข้อมูลปัจจุบันเก็บไว้ในหมวด <b>&quot;สำรองก่อนกู้คืน&quot;</b> ให้อัตโนมัติทุกครั้ง หากย้อนผิดสามารถกด Undo กลับมายังจุดเดิมได้ทันที</p>
        </div>
      </div>
    </div>
  );
}
