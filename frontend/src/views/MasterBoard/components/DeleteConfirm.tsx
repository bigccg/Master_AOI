// Confirm Delete dialog for a board record (AOI components/popups/delete-confirm.php).
import { useEffect, useRef } from 'react';
import { Trash2 } from 'lucide-react';

type Props = {
  code: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
};

export default function DeleteConfirm({ code, busy, onConfirm, onClose }: Props) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => okRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      id="delete-board-confirm"
      className="no-print fixed inset-0 z-[1400] flex items-center justify-center bg-base-content/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-confirm-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            if (!busy) onClose();
          }
        }}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-error/30 bg-base-100 text-center shadow-2xl"
      >
        <div className="p-6">
          <div
            className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-error/15 text-error"
            aria-hidden="true"
          >
            <Trash2 size={22} />
          </div>
          <h3 id="delete-confirm-title" className="text-base font-bold tracking-tight text-base-content">
            ยืนยันการลบข้อมูล / Confirm Delete
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-base-content/75">
            ยืนยันที่จะลบรายการ{' '}
            <span id="delete-confirm-code" className="badge badge-error badge-sm font-mono font-bold">
              {code}
            </span>{' '}
            หรือไม่?
            <br />
            <span className="mt-1 inline-block text-[11px] text-base-content/60">
              Delete record{' '}
              <strong id="delete-confirm-code2" className="font-mono font-bold text-error">
                {code}
              </strong>
              ? การลบนี้ไม่สามารถย้อนกลับได้
            </span>
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button
              id="delete-confirm-cancel-btn"
              type="button"
              disabled={busy}
              onClick={onClose}
              className="btn btn-ghost btn-sm text-xs"
            >
              Cancel
            </button>
            <button
              ref={okRef}
              id="delete-confirm-ok-btn"
              type="button"
              disabled={busy}
              onClick={onConfirm}
              className="btn btn-error btn-sm gap-1.5 text-xs font-semibold"
            >
              <Trash2 size={13} aria-hidden="true" />
              Confirm
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-base-200 bg-base-200/50 px-4 py-1.5 text-[10px] text-base-content/60">
          <span className="inline-flex items-center gap-1 font-semibold text-error">
            <Trash2 size={10} aria-hidden="true" />
            DELETE
          </span>
          <span>board → delete</span>
          <span>
            <kbd>Esc</kbd> cancel
          </span>
        </div>
      </div>
    </div>
  );
}
