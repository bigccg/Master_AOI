// Popup of the Defect Matrix's "Other" column: tick Other on a board and type the
// remark (AOI stores it as OTHER:<text>); on a board that already has one it shows the
// text to change, with a button to remove Other. Esc / Cancel / backdrop close it.
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { MessageSquareText, Trash2 } from 'lucide-react';

export const OTHER_MAX = 200;

type Props = {
  code: string;
  initial: string;
  hasOther: boolean;
  busy: boolean;
  onSave: (text: string) => void;
  onRemove: () => void;
  onClose: () => void;
};

export default function OtherRemarkDialog({ code, initial, hasOther, busy, onSave, onRemove, onClose }: Props) {
  const [text, setText] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = setTimeout(() => {
      ref.current?.focus();
      ref.current?.select();
    }, 30);
    return () => clearTimeout(t);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!busy) onSave(text.trim());
  };

  return (
    <div
      className="no-print fixed inset-0 z-[1300] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="other-remark-title"
        onSubmit={submit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            if (!busy) onClose();
          }
        }}
        className="w-full max-w-md rounded-2xl border border-base-300 bg-base-100 p-5 shadow-2xl"
      >
        <div className="mb-3 flex items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-error/10 text-error" aria-hidden="true">
            <MessageSquareText size={18} />
          </span>
          <div className="min-w-0">
            <h3 id="other-remark-title" className="text-base font-bold tracking-tight">
              Other · ข้อบกพร่องอื่นๆ
            </h3>
            <p className="text-xs text-base-content/60">
              บอร์ด <span className="font-mono">{code}</span> — พิมพ์รายละเอียด (Remark) / Type the remark
            </p>
          </div>
        </div>
        <label htmlFor="other-remark-text" className="mb-1 block text-xs font-semibold text-base-content/80">
          รายละเอียด <span className="font-normal text-base-content/50">(Remark)</span>
        </label>
        <textarea
          id="other-remark-text"
          ref={ref}
          rows={4}
          maxLength={OTHER_MAX}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="เช่น รอยขีดข่วนบริเวณมุมบอร์ด"
          className="textarea textarea-bordered w-full text-sm"
        />
        <p className="mt-1 text-right text-[11px] text-base-content/50">
          {[...text].length} / {OTHER_MAX}
        </p>
        <div className="mt-3 flex items-center justify-between gap-2">
          {hasOther ? (
            <button type="button" disabled={busy} onClick={onRemove} className="btn btn-ghost btn-sm gap-1.5 text-xs text-error">
              <Trash2 size={13} aria-hidden="true" />
              ลบ Other / Remove
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="btn btn-ghost btn-sm text-xs">
              ยกเลิก / Cancel
            </button>
            <button type="submit" disabled={busy} className="btn btn-primary btn-sm text-xs">
              บันทึก / Save
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
