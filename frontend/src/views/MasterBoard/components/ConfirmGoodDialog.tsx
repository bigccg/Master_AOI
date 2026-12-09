// Asked when the last defect of a board is taken off in the Defect Matrix: the board then
// becomes G (Master Good) and leaves the matrix. Esc / Cancel / backdrop keep it as it is.
import { useEffect, useRef } from 'react';
import { CircleCheck } from 'lucide-react';

type Props = { code: string; busy: boolean; onConfirm: () => void; onClose: () => void };

export default function ConfirmGoodDialog({ code, busy, onConfirm, onClose }: Props) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => cancel.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);
  return (
    <div
      className="no-print fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-good-title"
        aria-describedby="confirm-good-text"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            if (!busy) onClose();
          }
        }}
        className="w-full max-w-sm rounded-2xl border border-base-300 bg-base-100 p-6 text-center shadow-2xl"
      >
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-success/10 text-success" aria-hidden="true">
          <CircleCheck size={22} />
        </div>
        <h3 id="confirm-good-title" className="text-base font-bold tracking-tight">
          เปลี่ยนเป็น Good (G) หรือไม่? / Change to Good (G)?
        </h3>
        <div id="confirm-good-text" className="mt-2 space-y-1.5 text-xs leading-relaxed text-base-content/70">
          <p>
            นำ Defects ของบอร์ด <span className="font-mono font-semibold text-base-content">{code}</span> ออกครบแล้ว บอร์ดจะเปลี่ยนสถานะเป็น G (Master Good)
            และหายจากตาราง Defect Matrix
          </p>
          <p className="text-[11px] text-base-content/50">
            Every defect of {code} is removed: the board becomes G (Master Good) and leaves the Defect Matrix.
          </p>
        </div>
        <div className="mt-5 flex items-center justify-center gap-2">
          <button ref={cancel} type="button" disabled={busy} className="btn btn-ghost btn-sm text-xs" onClick={onClose}>
            ยกเลิก / Cancel
          </button>
          <button type="button" disabled={busy} className="btn btn-success btn-sm gap-1.5 text-xs" onClick={onConfirm}>
            เปลี่ยนเป็น G / Change to G
          </button>
        </div>
      </div>
    </div>
  );
}
