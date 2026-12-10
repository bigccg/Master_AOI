// Confirm Insert dialog opened when clicking an empty shelf slot in Rack Map.
// AOI components/popups/rack-insert-confirm.php + rack-insert-confirm.js.
import { useEffect, useRef } from 'react';
import { Check, Layers } from 'lucide-react';

type Props = {
  shelf: string;
  onConfirm: () => void;
  onClose: () => void;
};

export default function RackInsertConfirm({ shelf, onConfirm, onClose }: Props) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => okRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);

  return (
    <div
      id="rack-insert-confirm"
      className="no-print fixed inset-0 z-[1350] flex items-center justify-center bg-base-content/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="rack-confirm-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-base-300 bg-base-100 text-center shadow-2xl"
      >
        <div className="p-6">
          <div
            className="mx-auto mb-3 flex size-12 items-center justify-center rounded-full bg-success/15 text-success"
            aria-hidden="true"
          >
            <Layers size={22} />
          </div>
          <h3 id="rack-confirm-title" className="text-base font-bold tracking-tight text-base-content">
            ยืนยันเพิ่มข้อมูล / Confirm Insert
          </h3>
          <p className="mt-2 text-xs leading-relaxed text-base-content/75">
            ยืนยันที่จะเพิ่มข้อมูลใน Shelf{' '}
            <span id="rack-confirm-shelf" className="badge badge-success badge-sm font-mono font-bold">
              {shelf}
            </span>{' '}
            หรือไม่?
            <br />
            <span className="mt-1 inline-block text-[11px] text-base-content/60">
              Insert new record into Shelf{' '}
              <strong id="rack-confirm-shelf2" className="font-mono font-bold text-success">
                {shelf}
              </strong>
              ?
            </span>
          </p>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost btn-sm text-xs">
              Cancel
            </button>
            <button
              ref={okRef}
              type="button"
              onClick={onConfirm}
              className="btn btn-success btn-sm gap-1.5 text-xs font-semibold"
            >
              <Check size={14} aria-hidden="true" />
              Confirm
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-base-200 bg-base-200/50 px-4 py-1.5 text-[10px] text-base-content/60">
          <span className="font-semibold text-success">CONFIRM</span>
          <span>rack → insert</span>
          <span>
            <kbd>Esc</kbd> cancel
          </span>
        </div>
      </div>
    </div>
  );
}
