// Administrator console — the middle: the Rack Map of the zone in view, drawn from the manager data.
// The shelf being edited redraws as the form changes (prefix, colour); a new shelf shows as a dashed ghost.
import { Plus } from 'lucide-react';
import { dotColor, type TmData, type TmSheet, type TmValues, type TmZone } from '@/views/MasterBoard/hooks/topologyForm';
import { cellFlags, fillPercent, type Sel } from '../hooks/adminModel';

type Props = {
  data: TmData;
  zone: TmZone;
  sel: Sel | null;
  preview: TmValues | null;
  onPick: (s: Sel) => void;
};

function Magazines({ flags, size, prefix, color }: { flags: boolean[]; size: number; prefix: string; color: string }) {
  const mags = Math.ceil(flags.length / size);
  return (
    <div className="flex flex-wrap gap-2">
      {Array.from({ length: mags }, (_, m) => (
        <div key={m} className="grid grid-cols-10 gap-[3px] rounded-md border border-base-300/70 bg-base-200/40 p-1.5" title={`Magazine ${m + 1}`}>
          {flags.slice(m * size, (m + 1) * size).map((on, i) => (
            <span
              key={i}
              data-cell
              data-on={on ? '1' : undefined}
              title={`${prefix}${m * size + i + 1}${on ? '' : ' · ว่าง'}`}
              className="size-2.5 rounded-[3px] border"
              style={on ? { backgroundColor: color, borderColor: color } : { borderColor: 'color-mix(in oklab, var(--color-base-content) 22%, transparent)' }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function RackPane({ data, zone, sel, preview, onPick }: Props) {
  const size = data.rules.magazine_size;
  const editing = sel?.kind === 'sheet' ? sel.key : null;
  const total = zone.sheets.reduce((n, s) => n + s.records, 0);

  const view = (s: TmSheet): TmSheet => {
    if (s.key !== editing || !preview) return s;
    const p = preview.shelf_prefix.trim().toUpperCase();
    return { ...s, prefix: p || s.prefix, dot: preview.dot_color || s.dot, label: preview.label.trim() || s.label };
  };

  const ghostPrefix = preview?.shelf_prefix.trim().toUpperCase() || '?';

  return (
    <section aria-label={`Rack Map ${zone.key}`} className="flex min-w-0 flex-col gap-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-bold">
          {zone.label} <code className="ml-1 text-[11px] font-normal text-base-content/60">{zone.key}</code>
        </h2>
        <p className="text-[11px] text-base-content/60">
          {zone.sheets.length} Shelf · {total} รายการ · {zone.is_active ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
        </p>
      </header>

      {zone.sheets.length === 0 && sel?.kind !== 'newsheet' ? (
        <p className="rounded-xl border border-dashed border-base-300 p-6 text-center text-xs text-base-content/60">ยังไม่มี Shelf ในโซนนี้ / No shelves yet</p>
      ) : null}

      {zone.sheets.map((raw) => {
        const s = view(raw);
        const flags = cellFlags(s, size);
        const on = s.key === editing;
        return (
          <article
            key={s.key}
            data-rack-sheet={s.key}
            aria-current={on ? 'true' : undefined}
            className={`rounded-2xl border bg-base-100/70 p-3 shadow-sm backdrop-blur transition ${on ? 'border-primary ring-2 ring-primary/30' : 'border-base-300'}${s.is_active ? '' : ' opacity-60'}`}
          >
            <button type="button" onClick={() => onPick({ kind: 'sheet', key: s.key })} className="flex w-full cursor-pointer items-center gap-2 text-left" aria-label={`เลือก Shelf ${s.key}`}>
              <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: dotColor(s.dot) }} aria-hidden="true" />
              <span className="text-[13px] font-semibold">{s.label}</span>
              <code className="text-[11px] text-base-content/60">{s.key}</code>
              {s.is_active ? null : <span className="rounded bg-base-200 px-1.5 text-[10px]">ปิดใช้งาน</span>}
              <span className="ml-auto font-mono text-[11px] text-base-content/70">
                {s.prefix}1…{s.prefix}{flags.length} · {fillPercent(s, size)}%
              </span>
            </button>
            <div className="mt-2">
              <Magazines flags={flags} size={size} prefix={s.prefix} color={dotColor(s.dot)} />
            </div>
          </article>
        );
      })}

      {sel?.kind === 'newsheet' && sel.zone === zone.key ? (
        <article id="ghost-sheet" aria-label="Shelf ใหม่" className="rounded-2xl border-2 border-dashed border-primary/60 bg-primary/5 p-3">
          <p className="flex items-center gap-2 text-[13px] font-semibold">
            <span className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: dotColor(preview?.dot_color ?? '') }} aria-hidden="true" />
            {preview?.label.trim() || 'Shelf ใหม่'}
            <span className="ml-auto font-mono text-[11px] text-base-content/70">
              {ghostPrefix}1…{ghostPrefix}{size}
            </span>
          </p>
          <div className="mt-2">
            <Magazines flags={new Array<boolean>(size).fill(false)} size={size} prefix={ghostPrefix} color={dotColor(preview?.dot_color ?? '')} />
          </div>
        </article>
      ) : zone.is_active ? (
        <button type="button" onClick={() => onPick({ kind: 'newsheet', zone: zone.key })} className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-dashed border-base-300 py-2.5 text-xs text-base-content/70 hover:border-primary hover:text-primary">
          <Plus size={13} aria-hidden="true" />
          เพิ่ม Shelf ในโซนนี้
        </button>
      ) : null}
    </section>
  );
}
