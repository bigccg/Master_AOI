// Defect selection panel shown alongside BoardModal when classification is D or GD.
// Parses and serializes AOI's comma-separated defects string ("1,3,OTHER:detail").
import { AlertTriangle, Bug, Check, Info, RotateCcw } from 'lucide-react';

export type DefectSelection = {
  codes: string[];
  otherChecked: boolean;
  otherText: string;
};

export function parseDefectsString(raw: string): DefectSelection {
  const parts = raw
    ? raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    : [];
  const codes: string[] = [];
  let otherChecked = false;
  let otherText = '';
  for (const part of parts) {
    if (part === 'OTHER') {
      otherChecked = true;
    } else if (part.startsWith('OTHER:')) {
      otherChecked = true;
      otherText = part.slice(6);
    } else {
      codes.push(part);
    }
  }
  return { codes, otherChecked, otherText };
}

export function serializeDefects(sel: DefectSelection): string {
  const out = [...sel.codes];
  if (sel.otherChecked) {
    const clean = sel.otherText.trim().replace(/\s*\r?\n\s*/g, ' ');
    out.push(clean ? `OTHER:${clean}` : 'OTHER');
  }
  return out.join(',');
}

type Props = {
  defectLabels: Record<string, string>;
  selection: DefectSelection;
  onChange: (next: DefectSelection) => void;
};

export default function DefectPanel({ defectLabels, selection, onChange }: Props) {
  const entries = Object.entries(defectLabels);
  const selectedCount = selection.codes.length + (selection.otherChecked ? 1 : 0);

  const toggleCode = (code: string) => {
    const exists = selection.codes.includes(code);
    const codes = exists ? selection.codes.filter((c) => c !== code) : [...selection.codes, code];
    onChange({ ...selection, codes });
  };

  const toggleOther = (checked: boolean) => {
    onChange({
      ...selection,
      otherChecked: checked,
      otherText: checked ? selection.otherText : '',
    });
  };

  const clearAll = () => {
    onChange({ codes: [], otherChecked: false, otherText: '' });
  };

  return (
    <section
      id="defect-panel"
      role="region"
      aria-labelledby="defect-panel-title"
      className="flex w-full flex-col overflow-hidden rounded-2xl border border-error/35 bg-base-100 shadow-2xl lg:w-[340px] lg:shrink-0"
    >
      <header className="flex items-center gap-2.5 border-b border-error/20 bg-error/10 px-4 py-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error" aria-hidden="true">
          <AlertTriangle size={16} />
        </span>
        <div className="min-w-0">
          <h3 id="defect-panel-title" className="text-sm font-bold text-base-content">
            Select Defects / เลือกข้อบกพร่อง
          </h3>
        </div>
      </header>

      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-4 max-h-[60vh]">
        <p className="flex items-center gap-1.5 text-xs text-base-content/70">
          <Info size={14} className="shrink-0 text-error" aria-hidden="true" />
          <span>กรุณาเลือกข้อบกพร่องอย่างน้อย 1 รายการ</span>
        </p>

        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-1">
          {entries.map(([code, label]) => {
            const checked = selection.codes.includes(code);
            return (
              <label
                key={code}
                className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors ${
                  checked
                    ? 'border-error bg-error/10 font-semibold text-base-content'
                    : 'border-base-300 bg-base-100 text-base-content/80 hover:border-error/40 hover:bg-base-200/60'
                }`}
              >
                <input
                  type="checkbox"
                  name="defect[]"
                  value={code}
                  checked={checked}
                  onChange={() => toggleCode(code)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={`flex size-4 shrink-0 items-center justify-center rounded border transition-colors ${
                    checked ? 'border-error bg-error text-error-content' : 'border-base-content/30 bg-base-100'
                  }`}
                >
                  {checked ? <Check size={11} strokeWidth={3} /> : null}
                </span>
                <span className="leading-snug">
                  <span className="font-mono font-bold text-error">{code}.</span> {label}
                </span>
              </label>
            );
          })}

          <label
            className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-xs transition-colors sm:col-span-2 lg:col-span-1 ${
              selection.otherChecked
                ? 'border-error bg-error/10 font-semibold text-base-content'
                : 'border-base-300 bg-base-100 text-base-content/80 hover:border-error/40 hover:bg-base-200/60'
            }`}
          >
            <input
              id="defect-other-checkbox"
              type="checkbox"
              name="defect_other"
              value="1"
              checked={selection.otherChecked}
              onChange={(e) => toggleOther(e.target.checked)}
              className="sr-only"
            />
            <span
              aria-hidden="true"
              className={`flex size-4 shrink-0 items-center justify-center rounded border transition-colors ${
                selection.otherChecked ? 'border-error bg-error text-error-content' : 'border-base-content/30 bg-base-100'
              }`}
            >
              {selection.otherChecked ? <Check size={11} strokeWidth={3} /> : null}
            </span>
            <span>OTHER</span>
          </label>

          {selection.otherChecked ? (
            <div id="defect-other-note" className="sm:col-span-2 lg:col-span-1">
              <textarea
                id="defect-other-text"
                name="defect_other_text"
                rows={3}
                value={selection.otherText}
                onChange={(e) => onChange({ ...selection, otherText: e.target.value })}
                placeholder="ระบุรายละเอียด Other..."
                className="textarea textarea-bordered w-full rounded-xl text-xs"
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-base-300 px-4 py-2.5">
        <span className="inline-flex items-center gap-1.5 text-xs text-base-content/70">
          <Bug size={13} className="text-error" aria-hidden="true" />
          เลือกแล้ว <b id="gm-defect-count" className="text-base-content">{selectedCount}</b> รายการ
        </span>
        <button type="button" onClick={clearAll} className="btn btn-ghost btn-xs gap-1 text-xs">
          <RotateCcw size={12} aria-hidden="true" />
          ล้างที่เลือก
        </button>
      </div>

      <footer className="flex items-center justify-between gap-2 border-t border-base-200 bg-base-200/50 px-4 py-1.5 text-[10px] text-base-content/60">
        <span className="inline-flex items-center gap-1 font-semibold text-error">
          <Bug size={10} aria-hidden="true" />
          DEFECT
        </span>
        <span>{entries.length} codes</span>
        <span>
          เลือก <b>Master [G]</b> เพื่อพับเก็บ
        </span>
      </footer>
    </section>
  );
}
