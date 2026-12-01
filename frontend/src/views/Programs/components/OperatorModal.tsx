import React, { useState } from 'react';
import { Trash2, UserPlus, Users, X } from 'lucide-react';
import type {
  ProgramOperatorOption,
  ProgramRow,
  ProgramStageMutationResponse,
} from '@/types/program';
import {
  addProgramOperator,
  deleteProgramOperator,
  updateMeta,
} from '@/utility/Service/API/programsApi';
import { ApiError } from '@/utility/Service/API/apiClient';
import { showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface OperatorModalProps {
  open: boolean;
  program: ProgramRow | null;
  operators: ProgramOperatorOption[];
  onClose: () => void;
  onSaved: (res: ProgramStageMutationResponse) => void;
  onConflict?: () => Promise<void> | void;
  onOperatorsChanged: (
    operators: ProgramOperatorOption[],
    owners?: string[],
  ) => void;
}

const OperatorModal: React.FC<OperatorModalProps> = ({
  open,
  program,
  operators,
  onClose,
  onSaved,
  onConflict,
  onOperatorsChanged,
}) => {
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open || !program) return null;

  const assignOwner = async (ownerName: string) => {
    setBusy(true);
    try {
      const res = await updateMeta({
        id: program.id,
        owner: ownerName,
        operator: ownerName,
        version: program.version,
      });
      onSaved(res);
      if (Array.isArray(res.operators)) {
        onOperatorsChanged(res.operators, res.owners);
      }
      void showSuccessToast('อัปเดตผู้ทำสำเร็จ', res.message || '');
      onClose();
    } catch (err) {
      await showApiError(err, 'อัปเดตผู้ทำไม่สำเร็จ');
      if (err instanceof ApiError && err.status === 409) {
        await onConflict?.();
        onClose();
      }
    } finally {
      setBusy(false);
    }
  };

  const handleAddOperator = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setBusy(true);
    try {
      const res = await addProgramOperator(trimmed);
      setNewName('');
      if (Array.isArray(res.operators)) {
        onOperatorsChanged(res.operators, res.owners);
      }
      void showSuccessToast('เพิ่มรายชื่อผู้ทำสำเร็จ', trimmed);
    } catch (err) {
      await showApiError(err instanceof ApiError ? err : new Error('Add operator failed'), 'เพิ่มรายชื่อไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOperator = async (name: string) => {
    setBusy(true);
    try {
      const res = await deleteProgramOperator(name);
      if (Array.isArray(res.operators)) {
        onOperatorsChanged(res.operators, res.owners);
      }
      void showSuccessToast('ลบรายชื่อออกจากตัวเลือกแล้ว', name);
    } catch (err) {
      await showApiError(err, 'ลบรายชื่อไม่สำเร็จ');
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
      aria-label="Assign Technician"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-box max-w-lg bg-base-100 border border-base-300 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div className="flex items-center gap-2">
            <Users size={18} className="text-primary" />
            <div>
              <h3 className="font-bold text-sm">ระบุผู้รับผิดชอบ / Assign Technician</h3>
              <p className="text-xs font-mono text-base-content/65">
                {program.product_model} · {program.side}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="btn btn-xs btn-circle btn-ghost" aria-label="Close">
            <X size={15} />
          </button>
        </div>

        <form onSubmit={handleAddOperator} className="flex gap-2">
          <input
            type="text"
            maxLength={50}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="เพิ่มชื่อผู้ทำใหม่ / New operator name"
            className="input input-bordered input-sm flex-1 text-xs"
          />
          <button type="submit" disabled={busy || !newName.trim()} className="btn btn-primary btn-sm gap-1">
            <UserPlus size={14} />
            เพิ่มรายชื่อ / Add
          </button>
        </form>

        <div className="space-y-1.5 max-h-60 overflow-y-auto">
          {operators.length === 0 ? (
            <p className="text-xs text-base-content/60 text-center py-4">
              ยังไม่มีรายชื่อผู้ทำในระบบ กรุณาเพิ่มด้านบน
            </p>
          ) : (
            operators.map((op) => {
              const selected = program.owner === op.name;
              return (
                <div
                  key={op.name}
                  className={`flex items-center justify-between gap-2 p-2 rounded-lg border ${
                    selected ? 'border-primary bg-primary/10' : 'border-base-300 bg-base-200/40'
                  }`}
                >
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void assignOwner(op.name)}
                    className="btn btn-ghost btn-xs sm:btn-sm justify-start flex-1 font-semibold"
                  >
                    {op.name}
                  </button>
                  <span className="badge badge-ghost badge-xs font-mono">{op.count}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleDeleteOperator(op.name)}
                    aria-label={`Delete ${op.name} / ลบ ${op.name}`}
                    className="btn btn-ghost btn-xs text-error"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="modal-action pt-2 border-t border-base-300 justify-between">
          <button
            type="button"
            disabled={busy || !program.owner}
            onClick={() => void assignOwner('')}
            className="btn btn-ghost btn-xs text-warning"
          >
            ล้างผู้ทำ / Unassign
          </button>
          <button type="button" onClick={onClose} className="btn btn-sm btn-ghost">
            ปิด / Close
          </button>
        </div>
      </div>
    </dialog>
  );
};

export default OperatorModal;
