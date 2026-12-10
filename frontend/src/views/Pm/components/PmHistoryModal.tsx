import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, History, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { getPmHistory } from '@/aoi/api/endpoints';
import type { PmLog, PmRow } from '@/aoi/types';
import { ModalShell } from '@/pages/ComponentGlobal/Modal/ModalShell';

type Props = {
  row: PmRow | null;
  isAdmin: boolean;
  onClose: () => void;
  onUndoLog: (logId: number) => Promise<void>;
};

export default function PmHistoryModal({ row, isAdmin, onClose, onUndoLog }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [logs, setLogs] = useState<PmLog[]>([]);
  const [undoingId, setUndoingId] = useState<number | null>(null);

  const load = useCallback(async (boardId: number) => {
    setLoading(true);
    setError('');
    try {
      const res = await getPmHistory(boardId);
      if (!res.success) {
        throw new Error(res.errors?.[0] || 'โหลดประวัติ PM ไม่สำเร็จ');
      }
      setLogs(res.logs ?? []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'โหลดประวัติ PM ไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!row) return;
    void load(row.board_id);
  }, [row, load]);

  if (!row) return null;

  const handleUndo = async (logId: number) => {
    setUndoingId(logId);
    setError('');
    try {
      await onUndoLog(logId);
      await load(row.board_id);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'ยกเลิกรายการไม่สำเร็จ');
    } finally {
      setUndoingId(null);
    }
  };

  return (
    <ModalShell titleId="pm-history-title" onClose={onClose} closable={undoingId === null}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="pm-history-title" className="text-lg font-bold text-base-content flex items-center gap-2">
            <History size={20} className="text-primary" />
            <span>ประวัติการทำ PM / PM History</span>
          </h2>
          <p className="mt-0.5 text-xs text-base-content/75">
            <span className="font-mono font-bold">{row.code}</span> · {row.product} · Shelf {row.shelf}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={undoingId !== null}
          className="btn btn-sm btn-circle btn-ghost"
          aria-label="ปิดหน้าต่าง"
        >
          <X size={16} />
        </button>
      </div>

      {error ? (
        <div role="alert" className="alert alert-error py-2 text-xs">
          <TriangleAlert size={15} />
          <span>{error}</span>
        </div>
      ) : null}

      <div className="max-h-[55vh] overflow-y-auto pr-1">
        {loading ? (
          <div className="flex flex-col gap-2 py-6">
            <div className="skeleton h-14 w-full" />
            <div className="skeleton h-14 w-full" />
          </div>
        ) : logs.length === 0 ? (
          <div className="rounded-2xl border border-base-300 bg-base-100/70 p-8 text-center text-sm text-base-content/65">
            ยังไม่มีประวัติการทำ PM สำหรับบอร์ดนี้
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {logs.map((l) => (
              <div
                key={l.id}
                className="rounded-2xl border border-base-300 bg-base-100/90 p-3.5 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="badge badge-neutral badge-sm font-mono font-bold">{l.due_display}</span>
                    <ArrowRight size={13} className="text-base-content/50" />
                    <span className="badge badge-success badge-sm font-mono font-bold">{l.next_due_display}</span>
                    {l.is_latest ? <span className="badge badge-primary badge-xs">ล่าสุด</span> : null}
                  </div>
                  <div className="mt-1.5 text-xs text-base-content/80">
                    ผู้ทำ: <strong>{l.completed_by}</strong> · เวลาบันทึก: <span className="font-mono">{l.completed_at}</span>
                  </div>
                  {l.note ? <p className="mt-1 text-xs text-base-content/70">หมายเหตุ: {l.note}</p> : null}
                </div>

                {isAdmin && l.is_latest ? (
                  <button
                    type="button"
                    disabled={undoingId !== null}
                    onClick={() => void handleUndo(l.id)}
                    data-testid={`pm-undo-log-${l.id}`}
                    className="btn btn-xs btn-error btn-outline gap-1 shrink-0"
                    title="Admin: ยกเลิกประวัติ PM ล่าสุดเพื่อย้อน Next Due กลับ"
                  >
                    {undoingId === l.id ? (
                      <span className="loading loading-spinner loading-xs" />
                    ) : (
                      <RotateCcw size={12} />
                    )}
                    <span>ยกเลิกรายการล่าสุด</span>
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="flex justify-end pt-1">
        <button type="button" onClick={onClose} disabled={undoingId !== null} className="btn btn-sm btn-ghost">
          ปิด
        </button>
      </div>
    </ModalShell>
  );
}
