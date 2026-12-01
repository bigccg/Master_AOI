import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Diff,
  Download,
  History,
  RefreshCw,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { BackupDiffData, BackupListData } from '@/types/backup';
import {
  backupDownloadUrl,
  createBackupSnapshot,
  deleteBackupSnapshot,
  fetchBackupDiff,
  fetchBackupList,
  restoreBackupSnapshot,
  updateBackupSettings,
  uploadBackupFile,
} from '@/utility/Service/API/backupApi';
import { confirmAction, showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface BackupManagerModalProps {
  open: boolean;
  onClose: () => void;
  onRestored: () => Promise<void> | void;
}

const RETENTION_OPTIONS = [1, 3, 6, 12, 18, 24, 36, 60];

const TYPE_BADGE: Record<string, string> = {
  monthly_auto: 'badge-info',
  manual: 'badge-primary',
  pre_restore: 'badge-warning',
};

const BackupManagerModal: React.FC<BackupManagerModalProps> = ({
  open,
  onClose,
  onRestored,
}) => {
  const [data, setData] = useState<BackupListData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'monthly_auto' | 'manual' | 'pre_restore'>('all');
  const [newTitle, setNewTitle] = useState('');
  const [diffData, setDiffData] = useState<BackupDiffData | null>(null);
  const [retention, setRetention] = useState<number>(12);
  const [autoEnabled, setAutoEnabled] = useState<boolean>(true);

  const loadList = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchBackupList();
      setData(res);
      setRetention(res.settings?.retention_months ?? 12);
      setAutoEnabled(Boolean(res.settings?.auto_monthly_enabled));
    } catch (err) {
      setLoadError(
        err instanceof Error ? err.message : 'โหลดรายการ Backup ไม่สำเร็จ / Failed to load backups',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    setDiffData(null);
    setNewTitle('');
    void loadList();
  }, [open, loadList]);

  if (!open) return null;

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await createBackupSnapshot(newTitle.trim() || 'Manual Snapshot');
      setNewTitle('');
      if (res.data) setData(res.data);
      else await loadList();
      void showSuccessToast('สร้างจุดสำรองข้อมูลสำเร็จ', res.message || '');
    } catch (err) {
      await showApiError(err, 'สร้าง Snapshot ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSettings = async () => {
    setBusy(true);
    try {
      const res = await updateBackupSettings({
        retention_months: retention,
        auto_monthly_enabled: autoEnabled,
      });
      if (res.data) setData(res.data);
      void showSuccessToast('บันทึกการตั้งค่า Auto Backup สำเร็จ', res.message || '');
    } catch (err) {
      await showApiError(err, 'บันทึกการตั้งค่าไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleViewDiff = async (id: number) => {
    setBusy(true);
    try {
      const diff = await fetchBackupDiff(id);
      setDiffData(diff);
    } catch (err) {
      await showApiError(err, 'เปรียบเทียบข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (id: number, title: string) => {
    const ok = await confirmAction({
      title: 'กู้คืนข้อมูลทั้งระบบ / Restore Snapshot',
      text: `ต้องการกู้คืนข้อมูลกลับไปยัง "${title}" หรือไม่? ระบบจะสร้าง Pre-Restore Backup อัตโนมัติก่อนทับข้อมูลปัจจุบัน`,
      icon: 'warning',
      confirmButtonText: 'ยืนยันการกู้คืน / Restore',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await restoreBackupSnapshot(id);
      if (res.data) setData(res.data);
      setDiffData(null);
      await onRestored();
      void showSuccessToast('กู้คืนข้อมูลสำเร็จ', res.message || '');
    } catch (err) {
      await showApiError(err, 'กู้คืนข้อมูลไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    const ok = await confirmAction({
      title: 'ลบ Snapshot / Delete Snapshot',
      text: `ต้องการลบ "${title}" ถาวรหรือไม่?`,
      icon: 'warning',
      confirmButtonText: 'ลบ / Delete',
    });
    if (!ok) return;

    setBusy(true);
    try {
      const res = await deleteBackupSnapshot(id);
      if (res.data) setData(res.data);
      if (diffData?.snapshot?.id === id) setDiffData(null);
      void showSuccessToast('ลบ Snapshot สำเร็จ', res.message || '');
    } catch (err) {
      await showApiError(err, 'ลบ Snapshot ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const res = await uploadBackupFile(file);
      if (res.data) setData(res.data);
      else await loadList();
      void showSuccessToast('นำเข้าไฟล์ Backup สำเร็จ', res.message || '');
    } catch (err) {
      await showApiError(err, 'นำเข้าไฟล์ Backup ไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const snapshots = (data?.snapshots ?? []).filter((s) => {
    if (filter === 'all') return true;
    if (filter === 'manual') return s.snapshot_type === 'manual' || s.snapshot_type === 'uploaded';
    return s.snapshot_type === filter;
  });

  return (
    <dialog
      open
      className="modal modal-open z-[115]"
      onClick={onClose}
      aria-modal="true"
      aria-label="Data Backup Time-Machine"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-box max-w-4xl bg-base-100 border border-base-300 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/15 text-primary">
              <History size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base">
                Data Time-Machine / ระบบสำรองและกู้คืนข้อมูล
              </h3>
              {data ? (
                <p className="text-xs text-base-content/65 font-mono">
                  Current DB: {data.current.board_count} boards · {data.current.program_count} programs ·{' '}
                  {data.counts.total} snapshots
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadList()}
              disabled={loading || busy}
              className="btn btn-ghost btn-xs gap-1"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-circle btn-ghost"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {loading && !data ? (
          <div className="py-12 flex justify-center">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : loadError ? (
          <div role="alert" className="alert alert-error text-xs justify-between">
            <span>{loadError}</span>
            <button type="button" onClick={() => void loadList()} className="btn btn-xs">
              Retry
            </button>
          </div>
        ) : diffData ? (
          <div className="space-y-3 p-4 rounded-xl bg-base-200/50 border border-base-300">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-bold text-sm">
                  Diff vs Current DB: {diffData.snapshot.title}
                </h4>
                <p className="text-xs text-base-content/65 font-mono">
                  {diffData.snapshot.created_at} · {diffData.snapshot.checksum.slice(0, 12)}...
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDiffData(null)}
                className="btn btn-xs btn-ghost"
              >
                กลับรายการ / Back
              </button>
            </div>

            {diffData.is_identical ? (
              <div className="alert alert-success text-xs">
                <span>ข้อมูลปัจจุบันตรงกับ Snapshot นี้ทุกประการ / Identical to current database</span>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-base-100 border border-base-300">
                  <div className="text-base-content/60">+ Boards Added</div>
                  <div className="text-lg font-bold font-mono text-success">
                    +{diffData.boards_diff.added_since_snapshot_count}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-base-100 border border-base-300">
                  <div className="text-base-content/60">~ Boards Modified</div>
                  <div className="text-lg font-bold font-mono text-warning">
                    ~{diffData.boards_diff.modified_since_snapshot_count}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-base-100 border border-base-300">
                  <div className="text-base-content/60">- Boards Deleted</div>
                  <div className="text-lg font-bold font-mono text-error">
                    -{diffData.boards_diff.deleted_since_snapshot_count}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-base-100 border border-base-300">
                  <div className="text-base-content/60">Topology / Prog Diff</div>
                  <div className="text-lg font-bold font-mono">
                    {diffData.topology_diff_count +
                      diffData.programs_diff.added_since_snapshot_count +
                      diffData.programs_diff.modified_since_snapshot_count +
                      diffData.programs_diff.deleted_since_snapshot_count}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleRestore(diffData.snapshot.id, diffData.snapshot.title)}
                className="btn btn-warning btn-sm gap-1.5"
              >
                <RotateCcw size={14} />
                กู้คืน Snapshot นี้ / Restore
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
              <form onSubmit={handleCreate} className="p-3 rounded-xl bg-base-200/50 border border-base-300 space-y-2">
                <div className="font-bold">สร้างจุดสำรองข้อมูลใหม่ / Create Checkpoint</div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="คำอธิบาย Snapshot เช่น Before Line Change"
                    className="input input-bordered input-xs flex-1"
                  />
                  <button type="submit" disabled={busy} className="btn btn-primary btn-xs gap-1">
                    <Camera size={13} /> Save Snapshot
                  </button>
                </div>
              </form>

              <div className="p-3 rounded-xl bg-base-200/50 border border-base-300 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold">Auto Monthly Retention & JSON File</span>
                  <label className="btn btn-xs btn-outline gap-1 cursor-pointer">
                    <Upload size={12} />
                    Import .json
                    <input
                      type="file"
                      accept=".json,application/json"
                      onChange={handleUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Retention Months"
                    value={retention}
                    onChange={(e) => setRetention(Number(e.target.value))}
                    className="select select-bordered select-xs font-mono"
                  >
                    {RETENTION_OPTIONS.map((m) => (
                      <option key={m} value={m}>
                        {m} เดือน / months
                      </option>
                    ))}
                  </select>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      className="checkbox checkbox-xs checkbox-primary"
                      checked={autoEnabled}
                      onChange={(e) => setAutoEnabled(e.target.checked)}
                    />
                    <span>Auto Monthly</span>
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleSaveSettings}
                    className="btn btn-xs btn-secondary"
                  >
                    บันทึก / Apply
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { id: 'all', label: `All (${data?.counts.total ?? 0})` },
                { id: 'monthly_auto', label: `Monthly Auto (${data?.counts.monthly_auto ?? 0})` },
                { id: 'manual', label: `Manual (${data?.counts.manual ?? 0})` },
                { id: 'pre_restore', label: `Pre-Restore (${data?.counts.pre_restore ?? 0})` },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilter(t.id as typeof filter)}
                  className={`btn btn-xs ${
                    filter === t.id ? 'btn-primary' : 'btn-ghost border border-base-300'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
              {snapshots.length === 0 ? (
                <div className="text-center py-8 text-xs text-base-content/60">
                  ยังไม่มีจุดสำรองข้อมูลในหมวดนี้ / No snapshots in this category
                </div>
              ) : (
                snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-base-100 border border-base-300 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`badge badge-xs ${
                            TYPE_BADGE[snap.snapshot_type] || 'badge-ghost'
                          }`}
                        >
                          {snap.snapshot_type}
                        </span>
                        <span className="font-bold">{snap.title}</span>
                        <span className="font-mono text-[11px] text-base-content/55">
                          ({snap.period_ym})
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-base-content/65">
                        {snap.board_count} boards · {snap.program_count} programs ·{' '}
                        {snap.created_at} · #{snap.checksum.slice(0, 8)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleViewDiff(snap.id)}
                        className="btn btn-xs btn-ghost gap-1"
                        title="Compare with current DB"
                      >
                        <Diff size={12} /> Diff
                      </button>
                      <a
                        href={backupDownloadUrl(snap.id)}
                        className="btn btn-xs btn-ghost gap-1"
                        title="Download signed .json"
                      >
                        <Download size={12} /> JSON
                      </a>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleRestore(snap.id, snap.title)}
                        className="btn btn-xs btn-warning btn-outline gap-1"
                      >
                        <RotateCcw size={12} /> Restore
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(snap.id, snap.title)}
                        className="btn btn-xs btn-ghost text-error"
                        title="Delete snapshot"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
};

export default BackupManagerModal;
