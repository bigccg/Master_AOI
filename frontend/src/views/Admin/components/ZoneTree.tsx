// Administrator console — the left: zones and their shelves as a tree.
import { Layers, Plus } from 'lucide-react';
import { dotColor, type TmData } from '@/views/MasterBoard/hooks/topologyForm';
import { selId, type Sel } from '../hooks/adminModel';

type Props = { data: TmData; sel: Sel | null; onPick: (s: Sel) => void };

export default function ZoneTree({ data, sel, onPick }: Props) {
  const cur = selId(sel);
  const row = (active: boolean) =>
    `flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition hover:bg-base-200 ${active ? 'bg-primary/10 font-semibold text-base-content' : 'text-base-content/80'}`;
  return (
    <nav aria-label="โซนและ Shelf / Zones and shelves" className="flex flex-col gap-1">
      <ul className="flex flex-col gap-0.5">
        {data.zones.map((z) => (
          <li key={z.key}>
            <button type="button" data-tree={`zone:${z.key}`} aria-current={cur === `zone:${z.key}` ? 'true' : undefined} className={row(cur === `zone:${z.key}`)} onClick={() => onPick({ kind: 'zone', key: z.key })}>
              <Layers size={13} className="shrink-0 text-base-content/60" aria-hidden="true" />
              <span className={`min-w-0 flex-1 truncate${z.is_active ? '' : ' opacity-50'}`}>{z.label}</span>
              <span className="font-mono text-[10px] text-base-content/50">{z.sheets.length}</span>
            </button>
            <ul className="ml-4 border-l border-base-300 pl-1.5">
              {z.sheets.map((s) => (
                <li key={s.key}>
                  <button type="button" data-tree={`sheet:${s.key}`} aria-current={cur === `sheet:${s.key}` ? 'true' : undefined} className={row(cur === `sheet:${s.key}`)} onClick={() => onPick({ kind: 'sheet', key: s.key })}>
                    <span className="inline-block size-2 shrink-0 rounded-sm" style={{ backgroundColor: dotColor(s.dot) }} aria-hidden="true" />
                    <span className={`min-w-0 flex-1 truncate${s.is_active ? '' : ' opacity-50'}`}>{s.key}</span>
                    <span className="font-mono text-[10px] text-base-content/50">{s.records}</span>
                  </button>
                </li>
              ))}
              {z.is_active ? (
                <li>
                  <button type="button" data-tree={`newsheet:${z.key}`} className={`${row(cur === `newsheet:${z.key}`)} text-base-content/50`} onClick={() => onPick({ kind: 'newsheet', zone: z.key })}>
                    <Plus size={12} aria-hidden="true" />
                    เพิ่ม Shelf
                  </button>
                </li>
              ) : null}
            </ul>
          </li>
        ))}
      </ul>
      <button type="button" data-tree="newzone" className={`${row(cur === 'newzone:')} mt-1 border border-dashed border-base-300`} onClick={() => onPick({ kind: 'newzone' })}>
        <Plus size={13} aria-hidden="true" />
        เพิ่มโซน / Add zone
      </button>
    </nav>
  );
}
