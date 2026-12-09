// Confirm popup for disabling / deleting a zone or shelf, after AOI
// components/popups/topology-confirm.php + assets/js/components/popups/topology-confirm.js:
// alertdialog, title, text (before + key pill + after) and the English line,
// "ยกเลิก / Cancel" (focused first) and the ask's own OK button; Esc / backdrop cancel.
import { useEffect, useRef } from 'react';
import { Check, Power, Trash2, UserRound } from 'lucide-react';
import { TM_COPY, type TmAsk } from '../hooks/topologyForm';

type Props = { ask: TmAsk; onAnswer: (ok: boolean) => void };

export default function TopologyConfirm({ ask, onAnswer }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const t = setTimeout(() => cancelRef.current?.focus(), 30);
    return () => clearTimeout(t);
  }, []);
  const Icon = ask.danger === 'delete' ? Trash2 : Power;

  return (
    <div
      className="gm-overlay no-print fixed inset-0 z-[1400] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onAnswer(false);
      }}
    >
      <div
        className="gm-window sm w-full max-w-sm rounded-2xl border border-base-300 bg-base-100 shadow-2xl"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="tm-confirm-title"
        aria-describedby="tm-confirm-text"
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onAnswer(false);
          }
        }}
      >
        <div className="p-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-error/10 text-error shadow-inner">
            <Icon size={22} aria-hidden="true" />
          </div>
          <h3 id="tm-confirm-title" className="text-base font-bold tracking-tight text-base-content">
            {ask.title}
          </h3>
          <div id="tm-confirm-text" className="mt-2 text-xs leading-relaxed text-base-content/70">
            <p>
              {ask.before}
              <code className="rounded bg-base-200 px-1.5 py-0.5 font-mono font-semibold text-base-content">{ask.key}</code>
              {ask.after}
            </p>
            <p className="mt-1.5 text-[11px] text-base-content/50">{ask.en}</p>
          </div>
          <div className="mt-5 flex items-center justify-center gap-2">
            <button ref={cancelRef} type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => onAnswer(false)}>
              {TM_COPY.cancel}
            </button>
            <button
              type="button"
              className="btn btn-sm gap-1.5 border-0 bg-error text-xs font-semibold text-error-content hover:brightness-90"
              onClick={() => onAnswer(true)}
            >
              <Check size={13} aria-hidden="true" />
              <span>{ask.ok}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 border-t border-base-200 px-4 py-1.5 text-[10px] text-base-content/50">
          <span className="inline-flex items-center gap-1 font-semibold">
            <UserRound size={9} aria-hidden="true" />
            {ask.mode}
          </span>
          <span>{ask.seg}</span>
          <span>
            <kbd>Esc</kbd> cancel
          </span>
        </div>
      </div>
    </div>
  );
}
