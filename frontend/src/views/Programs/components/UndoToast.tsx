import React, { useEffect } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { UndoToastItem } from '../hooks/useProgramsState';

export interface UndoToastProps {
  toast: UndoToastItem | null;
  onUndo: (programId: number, auditId: number) => Promise<void> | void;
  onDismiss: () => void;
}

const UndoToast: React.FC<UndoToastProps> = ({ toast, onUndo, onDismiss }) => {
  useEffect(() => {
    if (!toast) return undefined;

    const timer = window.setTimeout(() => onDismiss(), 10000);
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName;
      if (targetTag === 'INPUT' || targetTag === 'TEXTAREA' || targetTag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        void onUndo(toast.programId, toast.auditId);
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [toast, onUndo, onDismiss]);

  if (!toast) return null;

  return (
    <div className="toast toast-end toast-bottom z-[130]">
      <div
        role="status"
        className="alert bg-base-100 border border-primary/40 shadow-xl text-xs sm:text-sm gap-3"
      >
        <div className="min-w-0">
          <div className="font-bold">{toast.title}</div>
          <div className="text-xs text-base-content/70 truncate">{toast.detail}</div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => void onUndo(toast.programId, toast.auditId)}
            className="btn btn-primary btn-xs gap-1"
          >
            <RotateCcw size={13} />
            เลิกทำ (Ctrl+Z)
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="btn btn-ghost btn-xs btn-circle"
            aria-label="Dismiss"
          >
            <X size={14} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default UndoToast;
