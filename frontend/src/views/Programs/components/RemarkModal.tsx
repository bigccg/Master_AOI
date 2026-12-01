import React, { useEffect, useState } from 'react';
import { MessageSquare, Save, X } from 'lucide-react';
import type { ProgramRow, ProgramStageMutationResponse } from '@/types/program';
import { ApiError } from '@/utility/Service/API/apiClient';
import { updateMeta } from '@/utility/Service/API/programsApi';
import { showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface RemarkModalProps {
  open: boolean;
  program: ProgramRow | null;
  onClose: () => void;
  onSaved: (res: ProgramStageMutationResponse) => void;
  onConflict?: () => Promise<void> | void;
}

const RemarkModal: React.FC<RemarkModalProps> = ({
  open,
  program,
  onClose,
  onSaved,
  onConflict,
}) => {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open && program) {
      setNote(program.note || '');
    }
  }, [open, program]);

  if (!open || !program) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await updateMeta({
        id: program.id,
        note: note.trim(),
        operator: program.owner || '',
        version: program.version,
      });
      onSaved(res);
      void showSuccessToast('บันทึกหมายเหตุสำเร็จ', res.message || '');
      onClose();
    } catch (err) {
      await showApiError(err, 'บันทึกหมายเหตุไม่สำเร็จ');
      if (err instanceof ApiError && err.status === 409) {
        await onConflict?.();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      open
      className="modal modal-open z-[120]"
      onClick={onClose}
      aria-modal="true"
      aria-label="Edit Program Remark"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-box max-w-md bg-base-100 border border-base-300 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div className="flex items-center gap-2">
            <MessageSquare size={18} className="text-primary" />
            <div>
              <h3 className="font-bold text-sm">หมายเหตุ / Program Remark</h3>
              <p className="text-xs font-mono text-base-content/65">
                {program.product_model} · {program.side}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-xs btn-circle btn-ghost" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <textarea
            rows={4}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="กรอกหมายเหตุหรือสาเหตุการรอ..."
            className="textarea textarea-bordered w-full text-sm"
          />

          <div className="modal-action pt-2 border-t border-base-300">
            <button type="button" onClick={onClose} className="btn btn-sm btn-ghost">
              ยกเลิก / Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-sm btn-primary gap-1.5">
              {busy ? <span className="loading loading-spinner loading-xs" /> : <Save size={14} />}
              บันทึก / Save
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
};

export default RemarkModal;
