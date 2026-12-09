// Toast with undo: AOI assets/js/components/programs/toast-undo.js — one toast
// at a time (a new one replaces it), success 8 s with "เลิกทำ Ctrl+Z" and a
// shrinking progress bar, error 10 s with an optional "โหลดข้อมูลใหม่".
// Ctrl+Z itself is handled in useProgramsState (runUndo). MUI Snackbar.
import { useEffect } from 'react';
import Snackbar from '@mui/material/Snackbar';
import { Check, TriangleAlert } from 'lucide-react';
import type { ToastMsg } from '../hooks/useProgramsState';

type Props = { toast: ToastMsg | null; onUndo: () => void; onClose: () => void };

const OK_MS = 8000;
const ERR_MS = 10000;

export default function UndoToast({ toast, onUndo, onClose }: Props) {
  const ms = toast?.kind === 'err' ? ERR_MS : OK_MS;
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(onClose, ms);
    return () => clearTimeout(t);
  }, [toast, ms, onClose]);

  if (!toast) return null;
  return (
    <Snackbar open anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}>
      <div
          key={toast.id}
          role="alert"
          className={`relative flex min-w-[320px] max-w-[92vw] items-center gap-3 overflow-hidden rounded-box border bg-base-100 px-4 py-3 shadow-lg ${
            toast.kind === 'err' ? 'border-error/40' : 'border-base-300'
          }`}
        >
          <span
            className={`flex size-8 shrink-0 items-center justify-center rounded-full ${toast.kind === 'err' ? 'bg-error/10 text-error' : 'bg-success/10 text-success'}`}
            aria-hidden="true"
          >
            {toast.kind === 'err' ? <TriangleAlert size={16} /> : <Check size={16} />}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold">{toast.title}</div>
            <div className="truncate text-xs text-base-content/70">{toast.desc}</div>
          </div>
          {toast.undo ? (
            <button type="button" onClick={onUndo} className="btn btn-sm btn-ghost text-primary">
              เลิกทำ <kbd className="kbd kbd-xs ml-1 opacity-70">Ctrl+Z</kbd>
            </button>
          ) : null}
          {toast.reload ? (
            <button
              type="button"
              onClick={() => {
                const r = toast.reload;
                onClose();
                r?.();
              }}
              className="btn btn-sm btn-ghost text-error"
            >
              โหลดข้อมูลใหม่
            </button>
          ) : null}
          {toast.kind === 'ok' ? (
            <span
              aria-hidden="true"
              className="absolute bottom-0 left-0 h-0.5 bg-success/60"
              style={{ animation: `prog-toast-shrink ${ms}ms linear forwards` }}
            />
          ) : null}
          <style>{'@keyframes prog-toast-shrink { from { width: 100%; } to { width: 0%; } }'}</style>
      </div>
    </Snackbar>
  );
}
