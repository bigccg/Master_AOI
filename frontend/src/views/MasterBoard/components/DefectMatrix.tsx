// Defect Matrix (All Size Magazine of a zone, or of All Zones): AOI
// components/defect-matrix.php (section, legend) + assets/js/components/defect-matrix.js
// (matrix rows, footer totals per defect code, row + column highlight;
// loadDefectMatrix is useBoardLoads).
// Recharts: a stacked bar chart of boards per defect code (D and G+D) — the
// footer totals of AOI's table, drawn — above a compact matrix table (one row
// per board, a mark per defect). Hovering a bar highlights that defect's
// column; hovering a row highlights its defects.
import { memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Pagination from '@mui/material/Pagination';
import { useTheme } from '@mui/material/styles';
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis, type TooltipContentProps, type TooltipValueType } from 'recharts';
import { CircleCheck, FileSpreadsheet, Grid3x3, Info, MessageSquareText } from 'lucide-react';
import { postDefects } from '@/aoi/api/endpoints';
import { useDataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { MatrixRow, Topology } from '@/aoi/types';
import type { MatrixView } from '../hooks/boardQuery';
import { isAllZones, zoneMeta } from '../hooks/topology';
import { CellText, Spinner } from './cells';
import ConfirmGoodDialog from './ConfirmGoodDialog';
import OtherRemarkDialog from './OtherRemarkDialog';
import { useStatusColors } from './boardTheme';
import { useElementWidth } from './useElementWidth';

type Props = {
  topology: Topology;
  zone: string;
  view: MatrixView;
  busy: boolean;
  defectLabels: Record<string, string>;
  statusFilter: string;
  filtered: boolean;
  // counter before the matrix has loaded (kpi d + gd, as components/defect-matrix.php prints)
  initialCount: number | null;
  onRetry: () => void;
  // Edit Mode (board modal) — Task 4
  onOpen?: (id: string) => void;
  // "Export Excel (Defect Matrix)" -> Export Station — Task 5
  onExport?: () => void;
};

export function matrixTitleText(zone: string): string {
  if (isAllZones(zone)) return 'Defect Matrix: All Size Magazines — รวมทุกโซน (ตารางข้อบกพร่องทุก Shelf ทุกโซน)';
  return `Defect Matrix: All Size Magazines — โซน ${zone} (ตารางข้อบกพร่องทุก Shelf ในโซน)`;
}

export const defectEntries = (labels: Record<string, string>): [number, string][] =>
  Object.entries(labels)
    .map(([k, v]) => [Number(k), String(v)] as [number, string])
    .filter(([k]) => Number.isFinite(k))
    .sort((a, b) => a[0] - b[0]);

const hasOtherOf = (r: MatrixRow) => Boolean(r.other || String(r.other_text ?? '').trim() !== '');
const defectSet = (r: MatrixRow) => new Set((Array.isArray(r.defects) ? r.defects : []).map(Number));

// one bar per defect code (+ Other): boards with that defect, split by status
export type DefectBar = { code: string; name: string; label: string; D: number; GD: number; total: number };

export function defectBars(rows: MatrixRow[], entries: [number, string][]): DefectBar[] {
  const bars: DefectBar[] = [
    ...entries.map(([c, l]) => ({ code: String(c), name: String(c), label: l, D: 0, GD: 0, total: 0 })),
    { code: 'OTHER', name: 'Other', label: 'ข้อบกพร่องอื่นๆ', D: 0, GD: 0, total: 0 },
  ];
  const byCode = new Map(bars.map((b) => [b.code, b]));
  rows.forEach((r) => {
    const key = r.status === 'GD' ? 'GD' : 'D';
    const codes = [...defectSet(r)].map(String);
    if (hasOtherOf(r)) codes.push('OTHER');
    codes.forEach((c) => {
      const b = byCode.get(c);
      if (!b) return;
      b[key] += 1;
      b.total += 1;
    });
  });
  return bars;
}

function BarTip({ active, payload }: TooltipContentProps<TooltipValueType, string | number>) {
  if (!active || !payload?.length) return null;
  const b = payload[0].payload as DefectBar;
  return (
    <div className="rounded-box border border-base-300 bg-base-100 px-3 py-2 text-xs text-base-content shadow-md">
      <p className="font-semibold">{`${b.name} · ${b.label}`}</p>
      <p className="mt-1 flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-error" aria-hidden="true" /> Defect (D): <b className="font-mono">{b.D}</b>
      </p>
      <p className="flex items-center gap-1.5">
        <span className="size-2 rounded-full bg-warning" aria-hidden="true" /> Mixed (G+D): <b className="font-mono">{b.GD}</b>
      </p>
      <p className="mt-1 text-base-content/70">
        {'รวม Defect: '}
        <b className="font-mono">{b.total}</b>
      </p>
    </div>
  );
}

function StateBlock({ children, role }: { children: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-12 text-center text-xs text-base-content/60" role={role}>
      {children}
    </div>
  );
}

// Lag fix: a zone's matrix has hundreds of rows. Rows are drawn by window (only
// those in view + a margin, spacer rows keep the scroll height) from VIRTUAL_MIN
// rows up, every row has the fixed height ROW_H, and shelf / status use plain
// daisyUI badges (two MUI Chips per row were the heaviest part of the first draw).
// At most PAGE_SIZE rows are shown at a time; the user changes page.
export const PAGE_SIZE = 500;
const VIRTUAL_MIN = 120;
const ROW_H = 40;
const OVERSCAN = 12;
const STEP = 8; // the window moves in steps, so scrolling re-renders every STEP rows

const STATUS_BADGE: Record<string, string> = { G: 'badge-success', D: 'badge-error', GD: 'badge-warning' };
// Solid badges (no pale-on-white outline) at md size so Shelf / Zone / Status stay legible for older eyes
const ShelfBadge = ({ v }: { v: string }) => <span className="badge badge-info badge-md font-mono font-bold">{v}</span>;
const StatusBadge = ({ v }: { v: string }) =>
  STATUS_BADGE[v] ? <span className={`badge badge-md font-bold ${STATUS_BADGE[v]}`}>{v === 'GD' ? 'G+D' : v}</span> : <span>-</span>;

const TH = 'bg-base-200 text-xs font-bold text-base-content';
const ACTIVE = 'bg-warning/20';

const Spacer = ({ h, cols }: { h: number; cols: number }) => (
  <tr aria-hidden="true" style={{ height: h }}>
    <td colSpan={cols} style={{ padding: 0, border: 0 }} />
  </tr>
);

// A cell of the matrix as a button: click ticks / unticks it (the row's own click opens the board)
function TickButton({ on, label, disabled, onToggle, children }: { on: boolean; label: string; disabled: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={on}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className="inline-flex h-6 w-full min-w-6 cursor-pointer items-center justify-center rounded hover:bg-base-300/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary disabled:cursor-wait"
    >
      {children}
    </button>
  );
}

function DefectMatrix(p: Props) {
  const entries = useMemo(() => defectEntries(p.defectLabels), [p.defectLabels]);
  const allZones = isAllZones(p.zone);
  // Number Code, Shelf, [Zone], Product, G+D, one per defect code, Other
  const colCount = 4 + (allZones ? 1 : 0) + defectEntries(p.defectLabels).length + 1;
  const line = useDataLine();
  // ticks saved in this view, laid over the loaded rows until the next load
  const [patches, setPatches] = useState<Record<number, Pick<MatrixRow, 'defects' | 'other' | 'other_text' | 'status'>>>({});
  const [saving, setSaving] = useState(false);
  const [remark, setRemark] = useState<MatrixRow | null>(null);
  // the last defect of this board was taken off: ask before it becomes G
  const [askGood, setAskGood] = useState<{ row: MatrixRow; body: Record<string, unknown> } | null>(null);
  useEffect(() => setPatches({}), [p.view.rows]);
  const rows = useMemo(
    () =>
      Object.keys(patches).length
        ? p.view.rows.map((r) => (patches[r.id] ? { ...r, ...patches[r.id] } : r)).filter((r) => r.status !== 'G') // a G board leaves the matrix
        : p.view.rows,
    [p.view.rows, patches],
  );
  // a change made in a popup (Other remark, confirm to G): the server answer is what the row shows
  const change = async (r: MatrixRow, body: Record<string, unknown>) => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await postDefects({ id: r.id, ...body }, line);
      if (res.success) {
        setPatches((m) => ({
          ...m,
          [r.id]: { defects: res.defects as number[], other: Boolean(res.other), other_text: String(res.other_text ?? ''), status: String(res.status ?? r.status) },
        }));
        setRemark(null);
        setAskGood(null);
      } else if (res.needs_confirm) {
        setRemark(null);
        setAskGood({ row: r, body });
      } else {
        showFlash('err', (res.errors && res.errors[0]) || MSG.error);
      }
    } catch (err) {
      console.error(err);
      showFlash('err', err instanceof Error && err.message ? err.message : MSG.networkError);
    } finally {
      setSaving(false);
    }
  };
  // A tick shows at once and is saved behind it (taps on one board go to the server in order);
  // the server's answer replaces it when the last one is back, a refusal puts the row as it was.
  const chain = useRef(new Map<number, Promise<unknown>>());
  const pending = useRef(new Map<number, number>());
  const confirmed = useRef(new Map<number, Pick<MatrixRow, 'defects' | 'other' | 'other_text' | 'status'>>()); // last answer the server gave per board
  useEffect(() => {
    confirmed.current.clear();
  }, [p.view.rows]);
  const tick = (r: MatrixRow, code: number, on: boolean) => {
    const set = new Set((Array.isArray(r.defects) ? r.defects : []).map(Number));
    if (on) set.add(code);
    else set.delete(code);
    if (set.size === 0 && !hasOtherOf(r)) {
      void change(r, { code, on }); // the last defect: the server asks before the board becomes G
      return;
    }
    setPatches((m) => ({ ...m, [r.id]: { defects: [...set].sort((a, b) => a - b), other: r.other, other_text: r.other_text, status: r.status } }));
    pending.current.set(r.id, (pending.current.get(r.id) ?? 0) + 1);
    const run = async () => {
      let answer: Awaited<ReturnType<typeof postDefects>> | null = null;
      let failure = '';
      try {
        answer = await postDefects({ id: r.id, code, on }, line);
        if (!answer.success) failure = (answer.errors && answer.errors[0]) || MSG.error;
      } catch (err) {
        console.error(err);
        failure = err instanceof Error && err.message ? err.message : MSG.networkError;
      }
      const left = (pending.current.get(r.id) ?? 1) - 1;
      pending.current.set(r.id, left);
      if (failure) {
        showFlash('err', failure);
        if (left === 0)
          setPatches((m) => {
            const { [r.id]: _drop, ...rest } = m;
            const back = confirmed.current.get(r.id);
            return back ? { ...rest, [r.id]: back } : rest;
          });
      } else if (answer) {
        const res = answer;
        const done = { defects: res.defects as number[], other: Boolean(res.other), other_text: String(res.other_text ?? ''), status: String(res.status ?? r.status) };
        confirmed.current.set(r.id, done);
        if (left === 0) setPatches((m) => ({ ...m, [r.id]: done }));
      }
    };
    chain.current.set(r.id, (chain.current.get(r.id) ?? Promise.resolve()).then(run));
  };
  const ready = p.view.status === 'ready';
  const bars = useMemo(() => (ready ? defectBars(rows, entries) : []), [ready, rows, entries]);
  // Highlight by toggling a class on the cells of the hit columns, not by React
  // state: a re-render of every row (hundreds x ~20 cells) on each hover lagged.
  const tableRef = useRef<HTMLDivElement>(null);
  const lit = useRef<Element[]>([]);
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const curPage = Math.min(page, pages);
  const pageRows = useMemo(() => rows.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE), [rows, curPage]);
  // a new zone / status filter starts on page 1
  useEffect(() => setPage(1), [p.zone, p.statusFilter]);
  const virtual = pageRows.length >= VIRTUAL_MIN;
  const [range, setRange] = useState({ s: 0, e: 60 });
  const updateRange = useCallback(() => {
    const el = tableRef.current;
    if (!el) return;
    const first = Math.floor(el.scrollTop / ROW_H / STEP) * STEP - OVERSCAN;
    const s = Math.max(0, first);
    const e = Math.min(pageRows.length, Math.ceil((el.scrollTop + (el.clientHeight || 800)) / ROW_H) + OVERSCAN + STEP);
    setRange((r) => (r.s === s && r.e === e ? r : { s, e }));
  }, [pageRows.length]);
  useEffect(() => {
    if (virtual) updateRange();
  }, [virtual, updateRange, ready]);
  const highlight = useCallback((codes: string[] | null) => {
    lit.current.forEach((el) => el.classList.remove(ACTIVE));
    lit.current = [];
    const root = tableRef.current;
    if (!root || !codes?.length) return;
    codes.forEach((c) => root.querySelectorAll(`[data-defect-code="${c}"]`).forEach((el) => {
      el.classList.add(ACTIVE);
      lit.current.push(el);
    }));
  }, []);
  useEffect(() => {
    if (tableRef.current) tableRef.current.scrollTop = 0;
    highlight(null);
  }, [curPage, highlight]);
  const colors = useStatusColors();
  const theme = useTheme();
  const [chartRef, chartWidth] = useElementWidth<HTMLDivElement>(720);

  const open = (id: number) => {
    if (!p.onOpen) return;
    if ((window.getSelection?.()?.toString().length ?? 0) > 0) return;
    p.onOpen(String(id));
  };

  let body: ReactNode;
  if (p.view.status === 'loading') {
    body = (
      <StateBlock role="status">
        <Spinner />
        <span>{MSG.loading}</span>
      </StateBlock>
    );
  } else if (p.view.status === 'error') {
    body = (
      <StateBlock role="alert">
        <span className="text-sm font-medium text-error">{MSG.error}</span>
        <span>{MSG.errorHint}</span>
        <Button size="small" variant="outlined" onClick={p.onRetry} sx={{ mt: 1, textTransform: 'none', fontWeight: 600 }}>
          {MSG.retry}
        </Button>
      </StateBlock>
    );
  } else if (rows.length === 0) {
    const sub =
      p.statusFilter === 'G' ? MSG.matrixEmptyStatusG : p.filtered ? MSG.matrixEmptyFiltered : MSG.matrixEmptyNone;
    body = (
      <StateBlock>
        <span className="text-sm font-semibold text-base-content">{MSG.matrixEmptyTitle}</span>
        <span className="max-w-xl">{sub}</span>
      </StateBlock>
    );
  } else {
    body = (
      <>
        <div id="defect-matrix-chart" ref={chartRef} className="px-2 pt-3" aria-label="Defect Matrix chart" role="img">
          <BarChart
              width={Math.max(240, chartWidth - 16)}
              height={240}
              data={bars}
              margin={{ top: 4, right: 12, bottom: 4, left: -16 }}
              onMouseLeave={() => highlight(null)}
            >
              <CartesianGrid vertical={false} stroke={colors.divider} />
              <XAxis dataKey="name" tick={{ fill: colors.muted, fontSize: 11 }} tickLine={false} axisLine={{ stroke: colors.divider }} interval={0} />
              <YAxis allowDecimals={false} tick={{ fill: colors.muted, fontSize: 11 }} tickLine={false} axisLine={false} />
              <Tooltip content={BarTip} cursor={{ fill: theme.palette.action.hover }} />
              <Legend wrapperStyle={{ fontSize: 11, color: colors.muted }} iconType="circle" iconSize={8} />
              <Bar
                dataKey="D"
                name="Defect (D)"
                stackId="s"
                fill={colors.of('D').fill}
                isAnimationActive={false}
                onMouseEnter={(d: { payload?: DefectBar }) => d.payload && highlight([d.payload.code])}
              />
              <Bar
                dataKey="GD"
                name="Mixed (G+D)"
                stackId="s"
                fill={colors.of('GD').fill}
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
                onMouseEnter={(d: { payload?: DefectBar }) => d.payload && highlight([d.payload.code])}
              />
            </BarChart>
        </div>

        <div ref={tableRef} className="max-h-[calc(100vh-16rem)] min-h-[16rem] overflow-auto border-t border-base-300" onScroll={virtual ? updateRange : undefined} onPointerLeave={() => highlight(null)}>
          <table className="table table-sm table-zebra table-pin-rows table-pin-cols">
            <caption className="sr-only">Defect Matrix All Sheets</caption>
            <thead>
              <tr>
                <th scope="col" className={TH} title="Number Code">
                  Number Code
                </th>
                <th scope="col" className={TH} title="Shelf">
                  Shelf
                </th>
                {allZones ? (
                  <th scope="col" className={TH} title="Zone">
                    Zone
                  </th>
                ) : null}
                <th scope="col" className={TH} title="Product Model">
                  Product Model
                </th>
                <th scope="col" className={`${TH} text-center`} title="Board Classification (G+D)">
                  G+D
                </th>
                {entries.map(([code, label]) => (
                  <th
                    key={code}
                    scope="col"
                    className={`${TH} text-center font-mono`}
                    data-defect-code={code}
                    title={`${code} · ${label}`}
                  >
                    {code}
                  </th>
                ))}
                <th
                  scope="col"
                  className={`${TH} text-center`}
                  data-defect-code="OTHER"
                  title="Other · ข้อบกพร่องอื่นๆ"
                >
                  Other
                </th>
              </tr>
            </thead>
            <tbody>
              {virtual && range.s > 0 ? <Spacer h={range.s * ROW_H} cols={colCount} /> : null}
              {(virtual ? pageRows.slice(range.s, range.e) : pageRows).map((r) => {
                const set = defectSet(r);
                const otherText = String(r.other_text ?? '').trim();
                const hasOther = hasOtherOf(r);
                const keys = entries.filter(([c]) => set.has(c)).map(([c]) => String(c));
                if (hasOther) keys.push('OTHER');
                const otherTip = otherText !== '' ? otherText : 'OTHER (ไม่ได้ระบุรายละเอียด)';
                const zm = zoneMeta(p.topology, r.zone);
                return (
                  <tr
                    key={r.id}
                    className="dm-row hover:bg-base-200 cursor-pointer whitespace-nowrap"
                    style={virtual ? { height: ROW_H } : undefined}
                    data-id={r.id}
                    data-defects={keys.join(',')}
                    tabIndex={0}
                    onPointerEnter={() => highlight(keys)}
                    onFocus={() => highlight(keys)}
                    onClick={() => open(r.id)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return;
                      e.preventDefault();
                      open(r.id);
                    }}
                  >
                    <td className="font-mono" title={r.code}>
                      <CellText v={r.code} />
                    </td>
                    <td title={`${r.shelf}${allZones ? ` (${r.zone})` : ''}`}>
                      <ShelfBadge v={String(r.shelf ?? '')} />
                    </td>
                    {allZones ? (
                      <td title={zm.label}>
                        <span className="badge badge-success badge-md font-bold">{zm.short || r.zone}</span>
                      </td>
                    ) : null}
                    <td title={r.product}>
                      <CellText v={r.product} />
                    </td>
                    <td className="text-center" title={r.status === 'GD' ? 'G+D' : r.status}>
                      <StatusBadge v={r.status} />
                    </td>
                    {entries.map(([code, label]) =>
                      set.has(code) ? (
                        <td
                          key={code}
                          className={`is-hit text-center text-error`}
                          data-defect-code={code}
                          title={`${code} · ${label} (${r.shelf} · ${r.code}) — คลิกเพื่อลบ / click to remove`}
                        >
                          <TickButton on label={`ลบ Defect ${code} ${label} / Remove`} disabled={false} onToggle={() => tick(r, code, false)}>
                            <CircleCheck size={17} className="inline" aria-hidden="true" />
                          </TickButton>
                        </td>
                      ) : (
                        <td
                          key={code}
                          className={`text-center text-base-content/45`}
                          data-defect-code={code}
                          title={`${code} · ${label} — คลิกเพื่อเพิ่ม / click to add`}
                        >
                          <TickButton on={false} label={`เพิ่ม Defect ${code} ${label} / Add`} disabled={false} onToggle={() => tick(r, code, true)}>
                            <span aria-hidden="true">-</span>
                          </TickButton>
                        </td>
                      ),
                    )}
                    {hasOther ? (
                      <td className={`is-hit text-center text-error`} data-defect-code="OTHER" title={otherTip}>
                        <TickButton on label={`แก้ไข Other / Edit: ${otherTip}`} disabled={false} onToggle={() => setRemark(r)}>
                          {otherText !== '' ? (
                            <MessageSquareText size={17} className="inline" aria-hidden="true" />
                          ) : (
                            <CircleCheck size={17} className="inline" aria-hidden="true" />
                          )}
                        </TickButton>
                      </td>
                    ) : (
                      <td className={`text-center text-base-content/45`} data-defect-code="OTHER" title="Other — คลิกเพื่อเพิ่มรายละเอียด / click to add a remark">
                        <TickButton on={false} label="เพิ่ม Other / Add" disabled={false} onToggle={() => setRemark(r)}>
                          <span aria-hidden="true">-</span>
                        </TickButton>
                      </td>
                    )}
                  </tr>
                );
              })}
              {virtual && range.e < pageRows.length ? <Spacer h={(pageRows.length - range.e) * ROW_H} cols={colCount} /> : null}
            </tbody>
            <tfoot>
              <tr>
                <th className={`${TH} font-mono`} title="Total (รวมจำนวนบอร์ด)">
                  Total
                </th>
                <td className={`${TH} font-mono text-base-content`}>{rows.length}</td>
                {allZones ? <td className={`${TH} text-center font-mono text-base-content/50`}>-</td> : null}
                <td className={`${TH} text-right`} title="รวมจำนวนบอร์ดต่อรหัส Defect">
                  รวม Defect:
                </td>
                <td className={`${TH} text-center text-base-content/50`}>-</td>
                {bars.map((b) => (
                  <td
                    key={b.code}
                    className={`${TH} text-center font-mono ${b.total > 0 ? 'text-error' : 'text-base-content/40'}`}
                    data-defect-code={b.code}
                    title={`${b.code === 'OTHER' ? 'Other' : `${b.code} · ${b.label}`}: ${b.total}`}
                  >
                    {b.total}
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        {pages > 1 ? (
          <div id="defect-matrix-pagination" className="flex flex-wrap items-center justify-between gap-2 border-t border-base-300 px-3 py-2 text-xs text-base-content/70">
            <span>
              Showing {(curPage - 1) * PAGE_SIZE + 1} to {Math.min(curPage * PAGE_SIZE, rows.length)} of {rows.length} rows
            </span>
            <Pagination size="small" count={pages} page={curPage} onChange={(_, v) => setPage(v)} showFirstButton showLastButton />
          </div>
        ) : null}
      </>
    );
  }

  const counter = ready ? rows.length : p.initialCount;
  const legend: [string, string][] = [...entries.map(([c, l]) => [String(c), l] as [string, string]), ['OTHER', 'ข้อบกพร่องอื่นๆ']];

  return (
    <section id="defect-matrix" className="card card-border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-base-300 pb-2">
          <div className="flex min-w-0 items-center gap-2">
            <Grid3x3 size={16} className="shrink-0 text-primary" aria-hidden="true" />
            <h2 id="defect-matrix-title" className="text-xs font-bold uppercase tracking-wider text-base-content">
              {matrixTitleText(p.zone)}
            </h2>
            <Chip id="defect-matrix-counter" size="small" variant="outlined" label={counter === null ? '-' : `${counter} rows`} sx={{ fontFamily: 'monospace', height: 22 }} />
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px] text-base-content/70">
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-error" aria-hidden="true" /> Defect (D)
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2.5 rounded-sm bg-warning" aria-hidden="true" /> Mixed (G+D)
            </span>
            <span className="flex items-center gap-1">
              <CircleCheck size={13} className="text-error" aria-hidden="true" /> มี Defect
            </span>
            <span className="flex items-center gap-1">
              <MessageSquareText size={13} className="text-error" aria-hidden="true" /> Other (ชี้ดูรายละเอียด)
            </span>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              onClick={p.onExport}
              startIcon={<FileSpreadsheet size={14} className="text-success" aria-hidden="true" />}
              sx={{ textTransform: 'none', fontSize: 11, borderColor: 'divider' }}
            >
              Export Excel (Defect Matrix)
            </Button>
          </div>
        </div>

        <div
          id="defect-matrix-wrapper"
          className="overflow-hidden rounded-box border border-base-300"
          aria-busy={p.busy ? 'true' : 'false'}
        >
          {body}
        </div>

        <div
          id="defect-matrix-legend"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 rounded-box border border-base-300 bg-base-200/50 px-3 py-2 text-[11px] leading-relaxed text-base-content/70"
        >
          <span className="mr-1 flex items-center gap-1 font-bold uppercase tracking-wider text-base-content">
            <Info size={13} className="text-info" aria-hidden="true" />
            Legend:
          </span>
          {legend.map(([code, label], i) => (
            <span key={code} className="contents">
              {i > 0 ? <span className="select-none text-base-content/30">·</span> : null}
              <span
                className={`inline-flex items-center gap-1 rounded px-1 py-0.5 transition`}
                data-legend-code={code}
              >
                <b className="font-mono font-bold text-base-content">{code === 'OTHER' ? 'Other' : code}</b>
                <span>= {label}</span>
              </span>
            </span>
          ))}
        </div>
      </div>
      {askGood ? (
        <ConfirmGoodDialog
          code={askGood.row.code}
          busy={saving}
          onConfirm={() => void change(askGood.row, { ...askGood.body, confirm_good: true })}
          onClose={() => setAskGood(null)}
        />
      ) : null}
      {remark ? (
        <OtherRemarkDialog
          code={remark.code}
          initial={String(remark.other_text ?? '')}
          hasOther={hasOtherOf(remark)}
          busy={saving}
          onSave={(text) => void change(remark, { other: true, other_text: text })}
          onRemove={() => void change(remark, { other: false })}
          onClose={() => setRemark(null)}
        />
      ) : null}
    </section>
  );
}

export default memo(DefectMatrix);
