import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, CheckCircle2, User, X } from 'lucide-react';
import { ModalShell } from '@/pages/ComponentGlobal/Modal/ModalShell';
import type { OperatorOption, PmRow } from '@/aoi/types';
import { computePreviewNextDue, formatDisplayYm } from '../hooks/pmQuery';

const LAST_OPERATOR_KEY = 'aoi_pm_last_operator';

function loadLastOperator(): string {
  try {
    return localStorage.getItem(LAST_OPERATOR_KEY) ?? '';
  } catch {
    return '';
  }
}

function saveLastOperator(name: string): void {
  try {
    localStorage.setItem(LAST_OPERATOR_KEY, name);
  } catch {
    // ignore storage failures
  }
}

type Props = {
  row: PmRow | null;
  today: string;
  operators: OperatorOption[];
  isAdmin: boolean;
  onClose: () => void;
  onSubmit: (payload: { board_id: number; completed_by: string; note?: string; allow_early?: boolean }) => Promise<void>;
};

export default function PmCompleteModal({ row, today, operators, isAdmin, onClose, onSubmit }: Props) {
  const [operator, setOperator] = useState('');
  const [note, setNote] = useState('');
  const [allowEarly, setAllowEarly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!row) return;
    setOperator(loadLastOperator());
    setNote('');
    setAllowEarly(!row.export_enabled && isAdmin);
    setError('');
    setSaving(false);
  }, [row, isAdmin]);

  if (!row) return null;

  const nextPreviewYm = computePreviewNextDue(row.next_due_ym, today);
  const nextPreviewDisplay = formatDisplayYm(nextPreviewYm);
  const isEarlyMode = !row.export_enabled;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = operator.trim();
    if (!trimmed) {
      setError('กรุณาระบุชื่อผู้ทำ PM / Please enter operator name.');
      return;
    }
    if (isEarlyMode && !allowEarly) {
      setError('กรุณายืนยันการบันทึกก่อนกำหนด (Early PM)');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        board_id: row.board_id,
        completed_by: trimmed,
        note: note.trim(),
        allow_early: isEarlyMode ? allowEarly : false,
      });
      saveLastOperator(trimmed);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell titleId="pm-complete-title" onClose={onClose} closable={!saving} boxClassName="max-w-lg sm:max-w-lg">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="pm-complete-title" className="text-lg font-bold text-base-content flex items-center gap-2">
            <CheckCircle2 size={20} className="text-success" />
            <span>บันทึกทำ PM เสร็จ / Record PM Completion</span>
          </h2>
          <p className="mt-0.5 text-xs text-base-content/70">
            ยืนยันเมื่อดำเนินการ PM และเซ็นเอกสารเรียบร้อยแล้ว เพื่อเลื่อนรอบ Next Due ไปอีก 3 เดือน
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={saving}
          className="btn btn-sm btn-circle btn-ghost"
          aria-label="ปิดหน้าต่าง"
        >
          <X size={16} />
        </button>
      </div>

      <div className="rounded-2xl border border-base-300 bg-base-100/80 p-3.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-mono font-bold text-base-content">{row.code}</div>
            <div className="font-semibold text-base-content/85">{row.product}</div>
            <div className="text-xs text-base-content/65">
              {row.zone} · {row.sheet} · Shelf {row.shelf}
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl bg-base-200 px-3 py-2 font-mono font-bold">
            <span className="text-warning">{row.next_due_display}</span>
            <ArrowRight size={15} className="text-base-content/60" />
            <span className="text-success">{nextPreviewDisplay}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="pm-operator-input" className="label py-1 text-xs font-semibold">
            ผู้ทำ PM / Operator <span className="text-error">*</span>
          </label>
          <input
            id="pm-operator-input"
            data-autofocus
            type="text"
            maxLength={50}
            value={operator}
            onChange={(e) => setOperator(e.target.value)}
            placeholder="กรอกชื่อผู้ทำ PM หรือเลือกจากรายชื่อด้านล่าง"
            className="input input-bordered input-sm w-full bg-base-100"
            disabled={saving}
          />
          {operators.length > 0 ? (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {operators.slice(0, 12).map((op) => (
                <button
                  key={op.name}
                  type="button"
                  onClick={() => setOperator(op.name)}
                  disabled={saving}
                  className={`btn btn-xs gap-1 ${
                    operator.trim().toLowerCase() === op.name.toLowerCase()
                      ? 'btn-primary'
                      : 'btn-ghost border border-base-300'
                  }`}
                >
                  <User size={11} />
                  <span>{op.name}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="pm-note-input" className="label py-1 text-xs font-semibold">
            หมายเหตุ / Note (ไม่บังคับ)
          </label>
          <textarea
            id="pm-note-input"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="เช่น ทำความสะอาด / ตรวจสอบสภาพแผ่นเรียบร้อย"
            className="textarea textarea-bordered textarea-sm w-full bg-base-100"
            disabled={saving}
          />
        </div>

        {isEarlyMode && isAdmin ? (
          <label className="flex items-center gap-2 rounded-xl border border-warning/40 bg-warning/10 p-2.5 text-xs cursor-pointer">
            <input
              type="checkbox"
              className="checkbox checkbox-warning checkbox-xs"
              checked={allowEarly}
              onChange={(e) => setAllowEarly(e.target.checked)}
              disabled={saving}
            />
            <span>ยืนยันบันทึกทำ PM ก่อนกำหนด (Admin Early PM)</span>
          </label>
        ) : null}

        {error ? (
          <div role="alert" className="alert alert-error py-2 text-xs">
            <span>{error}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} disabled={saving} className="btn btn-sm btn-ghost">
            ยกเลิก
          </button>
          <button type="submit" disabled={saving} className="btn btn-sm btn-success gap-1.5">
            {saving ? <span className="loading loading-spinner loading-xs" /> : <CheckCircle2 size={15} />}
            <span>ยืนยันทำ PM เสร็จ</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
