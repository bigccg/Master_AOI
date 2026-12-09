// Shelf Rack Physical Map of one shelf: AOI components/rack-map.php +
// assets/js/components/rack-map.js (renderRackMap, "Magazine is Max" banner,
// Magazine pager, clicks). Drawn with Recharts: one chart per Magazine, its
// shelves a 10-column grid of cells coloured by status (G / D / G+D, Bare /
// Bad Mark by pcs_status, empty), a Recharts tooltip with shelf / code /
// product / status.
// Clicking a cell (or Enter / Space on it) calls onSlotClick — Task 4 opens the
// board modal there (edit an occupied shelf, add on an empty one). An empty
// shelf where adding is refused shows AOI's reason instead (rack-map.js).
// Add Magazine (api/magazine.php) is Task 4 too: onAddMagazine.
import { memo, useCallback, useState, type FormEvent, type KeyboardEvent } from 'react';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Pagination from '@mui/material/Pagination';
import { Scatter, ScatterChart, Tooltip, XAxis, YAxis, type TooltipContentProps, type TooltipValueType } from 'recharts';
import { Boxes, Plus } from 'lucide-react';
import { showFlash } from '@/aoi/flash';
import type { Rack, RackMagazine, RackShelf } from '@/aoi/types';
import { MAGAZINE_SIZE, RACK_PER_PAGE } from '../constants';
import { ordinal } from '../hooks/topology';
import { STATUS_LABEL, useStatusColors, type StatusColor } from './boardTheme';

export type RackSlotClick = { shelf: string; no: number; occupied: boolean; boardId?: string };

type Props = {
  rack: Rack;
  shelfPrefix: string;
  otherNoClass: string[];
  // insertBlockedReason() of the current zone / shelf ('' = may add)
  blockedReason: string;
  onSlotClick?: (slot: RackSlotClick) => void; // Task 4: board modal (edit / add)
  onAddMagazine?: () => Promise<void> | void; // Task 4: api/magazine.php
};

// A Magazine chart: 10 columns of COL_W px, one row of ROW_H px per 10 shelves
const COLS = 10;
const COL_W = 30;
const ROW_H = 32;
const CHART_W = COLS * COL_W;

// One cell of the chart
type Slot = {
  x: number; // column 1..10
  y: number; // row 1..n
  shelf: RackShelf;
  status: string; // G / D / GD / Bare / Bad Mark / empty
  label: string; // aria-label and tooltip: "A1 · code · product · status" or "A1 · Empty"
};

function slotsOf(m: RackMagazine, otherNoClass: string[]): Slot[] {
  return m.shelves.map((s, i) => {
    const d = s.occupied ? s.data : null;
    const status = d ? (otherNoClass.includes(d.pcs_status) ? d.pcs_status : (s.status ?? '')) : 'empty';
    const label = d
      ? `${s.shelf} · ${d.code} · ${d.product} · ${STATUS_LABEL[status] || status}`
      : `${s.shelf} · Empty`;
    return { x: (i % COLS) + 1, y: Math.floor(i / COLS) + 1, shelf: s, status, label };
  });
}

function SlotTip({ active, payload }: TooltipContentProps<TooltipValueType, string | number>) {
  if (!active || !payload?.length) return null;
  const s = payload[0].payload as Slot;
  const d = s.shelf.occupied ? s.shelf.data : null;
  return (
    <div className="rounded-box border border-base-300 bg-base-100 px-3 py-2 text-xs text-base-content shadow-md">
      <p className="font-mono font-semibold">{`Shelf ${s.shelf.shelf}`}</p>
      {d ? (
        <>
          <p className="font-mono">{d.code}</p>
          <p>{d.product}</p>
          <p className="text-base-content/70">{STATUS_LABEL[s.status] || s.status}</p>
        </>
      ) : (
        <p className="text-base-content/60">Empty</p>
      )}
    </div>
  );
}

type CellShapeProps = { cx?: number; cy?: number; payload?: Slot };

const MagazineChart = memo(function MagazineChart({
  m,
  otherNoClass,
  colorOf,
  outline,
  onSlot,
}: {
  m: RackMagazine;
  otherNoClass: string[];
  colorOf: (s: string) => StatusColor;
  outline: string;
  onSlot: (s: RackShelf) => void;
}) {
  const data = slotsOf(m, otherNoClass);
  const rows = Math.max(1, Math.ceil(data.length / COLS));
  const height = rows * ROW_H;

  // Recharts places the cell centre (cx, cy) on the column / row grid
  const Cell = ({ cx = 0, cy = 0, payload }: CellShapeProps) =>
    payload ? <SlotCell cx={cx} cy={cy} slot={payload} color={colorOf(payload.status)} outline={outline} onSlot={onSlot} /> : <g />;

  return (
    <div className="overflow-x-auto">
      <ScatterChart width={CHART_W} height={height} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} className="mx-auto">
        <XAxis type="number" dataKey="x" domain={[0.5, COLS + 0.5]} hide />
        <YAxis type="number" dataKey="y" domain={[0.5, rows + 0.5]} hide reversed />
        <Tooltip content={SlotTip} cursor={false} isAnimationActive={false} />
        <Scatter data={data} isAnimationActive={false} shape={Cell} />
      </ScatterChart>
    </div>
  );
});

// One shelf: a rounded square in its status colour with the shelf name
function SlotCell({
  cx,
  cy,
  slot,
  color,
  outline,
  onSlot,
}: {
  cx: number;
  cy: number;
  slot: Slot;
  color: StatusColor;
  outline: string;
  onSlot: (s: RackShelf) => void;
}) {
  const w = COL_W - 3;
  const h = ROW_H - 4;
  const empty = slot.status === 'empty';
  const onKey = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    onSlot(slot.shelf);
  };
  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={slot.label}
      data-slot={slot.shelf.shelf}
      data-occupied={slot.shelf.occupied ? 'true' : 'false'}
      data-status={slot.status}
      data-id={slot.shelf.data?.id}
      onClick={() => onSlot(slot.shelf)}
      onKeyDown={onKey}
      className="cursor-pointer outline-none [&:focus-visible>rect]:stroke-[2.5px] [&:hover>rect]:stroke-2"
    >
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={4}
        fill={color.fill}
        stroke={empty ? outline : color.fill}
        strokeOpacity={empty ? 0.18 : 1}
        strokeWidth={1}
      />
      <text
        x={cx}
        y={cy}
        textAnchor="middle"
        dominantBaseline="central"
        fill={color.text}
        fontSize={slot.shelf.shelf.length > 4 ? 8.5 : 10}
        fontWeight={empty ? 400 : 600}
        fontFamily='"JetBrains Mono", ui-monospace, monospace'
        pointerEvents="none"
      >
        {slot.shelf.shelf}
      </text>
    </g>
  );
}

function MaxBanner({ rack, sp, onAddMagazine }: { rack: Rack; sp: string; onAddMagazine?: Props['onAddMagazine'] }) {
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onAddMagazine) return;
    setSending(true);
    try {
      await onAddMagazine();
      setConfirming(false);
    } finally {
      setSending(false);
    }
  };
  let action;
  if (!rack.can_add_mag) {
    action = <span className="text-xs text-base-content/70">{rack.add_mag_note || 'ครบจำนวนสูงสุดแล้ว'}</span>;
  } else if (confirming) {
    action = (
      <form id="add-mag-confirm" onSubmit={submit} className="flex flex-wrap items-center gap-2 text-xs">
        <span>
          เพิ่ม <b>Magazine {ordinal(rack.mag_count + 1)}</b> (Shelf {rack.next_range[0]}-{rack.next_range[1]}) อีก{' '}
          {MAGAZINE_SIZE} Shelf ?
        </span>
        <Button type="submit" size="small" variant="contained" color="error" disableElevation disabled={sending} sx={{ textTransform: 'none' }}>
          ยืนยัน / Confirm
        </Button>
        <Button type="button" size="small" variant="outlined" color="inherit" onClick={() => setConfirming(false)} sx={{ textTransform: 'none' }}>
          ยกเลิก / Cancel
        </Button>
      </form>
    );
  } else {
    action = (
      <Button
        id="add-mag-btn"
        size="small"
        variant="outlined"
        color="error"
        startIcon={<Plus size={14} aria-hidden="true" />}
        onClick={() => setConfirming(true)}
        sx={{ textTransform: 'none', fontWeight: 600 }}
      >
        เพิ่ม Magazine / Add Magazine
      </Button>
    );
  }
  return (
    <Alert id="rack-max-banner" severity="error" variant="outlined" className="no-print" sx={{ alignItems: 'center', '& .MuiAlert-message': { width: '100%' } }}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs">
          <b>Magazine is Max</b>{' '}
          <span>{`— ชั้นวาง Shelf ${sp}1-${sp}${rack.capacity} เต็มทั้งหมดแล้ว กรุณาเพิ่ม Magazine เพื่อเปิดชั้นวางใหม่`}</span>
        </span>
        {action}
      </div>
    </Alert>
  );
}

const LEGEND: [string, string][] = [
  ['G', 'Good (G)'],
  ['D', 'Defect (D)'],
  ['GD', 'G+D'],
  ['Bare', 'Bare'],
  ['Bad Mark', 'Bad Mark'],
  ['empty', 'Empty'],
];

function RackMap({ rack, shelfPrefix: sp, otherNoClass, blockedReason, onSlotClick, onAddMagazine }: Props) {
  const [rackPage, setRackPage] = useState(1);
  const colors = useStatusColors();
  const pages = Math.ceil(rack.mag_count / RACK_PER_PAGE);
  const page = Math.min(Math.max(1, rackPage), Math.max(1, pages));
  const a = (page - 1) * RACK_PER_PAGE + 1;
  const b = Math.min(page * RACK_PER_PAGE, rack.mag_count);
  const shown = pages > 1 ? rack.magazines.filter((m) => m.mag >= a && m.mag <= b) : rack.magazines;

  const onSlot = useCallback(
    (s: RackShelf) => {
      if (s.occupied && s.data) {
        onSlotClick?.({ shelf: s.shelf, no: s.no, occupied: true, boardId: String(s.data.id) });
      } else if (blockedReason) {
        showFlash('err', blockedReason); // e.g. a disabled sheet opened by link
      } else {
        onSlotClick?.({ shelf: s.shelf, no: s.no, occupied: false });
      }
    },
    [onSlotClick, blockedReason],
  );

  return (
    <section id="rack-map" className="card card-border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-base-300 pb-2">
          <div className="flex min-w-0 items-center gap-2">
            <Boxes size={16} className="shrink-0 text-primary" aria-hidden="true" />
            <h2 id="rack-header-title" className="text-xs font-bold uppercase tracking-wider text-base-content">
              {`Shelf Rack Physical Map: Rack ${sp} (ตารางชั้นวางจริง)`}
            </h2>
            <Chip
              id="rack-header-counter"
              size="small"
              variant="outlined"
              label={`${rack.used_shelves}/${rack.capacity}`}
              sx={{ fontFamily: 'monospace', height: 22 }}
            />
          </div>
          <ul className="flex flex-wrap items-center gap-3 text-[11px] text-base-content/70" aria-label="Legend">
            {LEGEND.map(([k, label]) => (
              <li key={k} className="flex items-center gap-1">
                <span
                  className="size-2.5 rounded-sm border border-base-300"
                  style={{ backgroundColor: colors.of(k).fill }}
                  aria-hidden="true"
                />
                {label}
              </li>
            ))}
          </ul>
        </div>

        {rack.is_max ? <MaxBanner rack={rack} sp={sp} onAddMagazine={onAddMagazine} /> : null}

        <div id="rack-cards-container" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,322px),1fr))] gap-3">
          {shown.map((m) => (
            <div
              key={m.mag}
              data-mag={m.mag}
              className={`rounded-box border bg-base-100 p-2.5 ${m.full ? 'border-error/40' : 'border-base-300'}`}
            >
              <div className="mb-1.5 flex items-center justify-between">
                <h3 className="text-[11px] font-bold text-base-content">{m.title}</h3>
                <span className={`font-mono text-[10px] ${m.full ? 'font-bold text-error' : 'text-base-content/60'}`}>
                  {`${m.used}/${MAGAZINE_SIZE}${m.full ? ' · Full' : ''}`}
                </span>
              </div>
              <MagazineChart m={m} otherNoClass={otherNoClass} colorOf={colors.of} outline={colors.outline} onSlot={onSlot} />
            </div>
          ))}
        </div>

        {pages > 1 ? (
          <div id="rack-pager" className="no-print flex flex-col items-center justify-between gap-2 border-t border-base-300 pt-3 sm:flex-row">
            <p className="text-xs text-base-content/70">
              Showing Magazine <b className="font-semibold">{a}</b> to <b className="font-semibold">{b}</b> of{' '}
              <b className="font-semibold">{rack.mag_count}</b>
            </p>
            <Pagination
              size="small"
              shape="rounded"
              color="primary"
              count={pages}
              page={page}
              onChange={(_, p) => setRackPage(p)}
              aria-label="Rack map pagination"
              getItemAriaLabel={(type, p) =>
                type === 'page' ? `Magazine page ${p}` : type === 'next' ? 'Next page' : type === 'previous' ? 'Previous page' : type
              }
            />
          </div>
        ) : null}
      </div>
    </section>
  );
}

// a filter or search change re-renders the page, not the rack (same rack data)
export default memo(RackMap);
