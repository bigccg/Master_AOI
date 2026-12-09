// Programs table card: AOI components/programs/table.php + assets/js/
// components/programs/table.js — 9 columns (Product Model sticky, Side,
// Machine, 4-Stage Pipeline, Master Samples, Shelf, Technician, Updated,
// Remark), loading skeleton, empty / error states, paging footer.
// MUI Table (not DataGrid: per-cell click / keyboard / menu on the stepper and
// a sticky first column) in a daisyUI card; MUI Pagination pages like AOI
// (first 2, last 2, current ±1). A focused row takes 1–4 to toggle that stage.
import { memo, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import Pagination from '@mui/material/Pagination';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import { alpha, keyframes, type Theme } from '@mui/material/styles';
import { FilterX, Inbox, RotateCw, TableProperties, TriangleAlert, User, UserPlus } from 'lucide-react';
import type { ProgramRow, ProgramStage } from '@/aoi/types';
import { formatProgramDateTime, isFSide, machineBadge, masterSamples } from '../hooks/programRow';
import type { ProgView } from '../hooks/useProgramsState';
import type { PageSize } from '../hooks/programsQuery';
import Stepper from './Stepper';

// The Master Board: index.html at the app root (routes/config.tsx HOME_PATH)
const MASTER_BOARD_PATH = '/index.html';
const COLS = 9;

type RowActions = {
  onCycle: (id: number, stage: number) => void;
  onSet: (id: number, stage: number, to: number) => void;
  onMenu: (id: number, stage: number, x: number, y: number) => void;
  onAssign: (anchor: HTMLElement, id: number) => void;
  onNote: (id: number) => void;
};

type Props = RowActions & {
  view: ProgView;
  stages: Record<string, ProgramStage>;
  page: number;
  pageSize: PageSize;
  filtered: boolean;
  flashIds: ReadonlySet<number>;
  onPage: (page: number) => void;
  onRetry: () => void;
  onClear: () => void;
};

// Row height: always AOI's "สบายตา" (comfortable) density — the switch was removed (user 2026-12-07)
const ROW_PAD = '14px 12px';

const flash = keyframes`from { background-color: var(--flash-bg); } to { background-color: transparent; }`;

// Readability (user 2026-12-07 "มองยาก"): solid badges (no pale-on-pale soft
// badges), full-strength text, zebra rows instead of a pink tint on every
// overdue row (an overdue row gets a red bar on its Product cell).
const MACH_DOT = { omron: 'bg-info', yamaha: 'bg-secondary', tri: 'bg-accent' } as const;
const MASTER_TONE = { both: 'badge-error', d: 'badge-error', gd: 'badge-warning', none: 'badge-ghost' } as const;

const Row = memo(function Row({ r, flashing, ...a }: RowActions & { r: ProgramRow; flashing: boolean }) {
  const isOverdue = r.overdue_days > 0;
  const f = isFSide(r.side);
  const mach = machineBadge(r.machine_type);
  const master = masterSamples(r);
  const shelves = String(r.shelf || '').split(',').map((s) => s.trim()).filter(Boolean);
  const owner = String(r.owner || '').trim();
  const updatedTitle = r.updated_at ? formatProgramDateTime(r.updated_at) : '';
  const note = String(r.note || '').trim();
  const waitReason = String(r.wait_reason || '').trim();
  const noDefect = master.kind === 'none';

  let noteTitle = 'คลิกเพื่อแก้ไขหมายเหตุ';
  let noteInner = <span className="text-base-content/40">—</span>;
  if (waitReason) {
    noteTitle = `${note ? `${waitReason}: ${note}` : waitReason} (คลิกเพื่อแก้ไขหมายเหตุ)`;
    noteInner = <span className="badge badge-warning badge-sm">{waitReason}</span>;
  } else if (note) {
    noteTitle = `${note} (คลิกเพื่อแก้ไขหมายเหตุ)`;
    noteInner = <span className="line-clamp-2 text-sm">{note}</span>;
  } else if (noDefect) {
    noteTitle = 'ไม่มีแผ่น Defect ใน Master Board (คลิกเพื่อเพิ่มหมายเหตุ)';
    noteInner = <span className="badge badge-ghost badge-sm whitespace-nowrap">ไม่มีแผ่น Defect ใน Master Board</span>;
  }

  // 1-4 on the focused row toggles that stage (main.js initProgKeyboardShortcuts)
  const rowKey = (e: KeyboardEvent<HTMLTableRowElement>) => {
    if (e.target !== e.currentTarget || !['1', '2', '3', '4'].includes(e.key)) return;
    e.preventDefault();
    a.onCycle(r.id, parseInt(e.key, 10));
  };

  return (
    <TableRow
      hover
      data-id={r.id}
      data-density="comfortable"
      data-overdue={isOverdue ? 'true' : undefined}
      tabIndex={0}
      onKeyDown={rowKey}
      className={flashing ? 'is-live-flash' : undefined}
      sx={(t) => {
        // opaque cells (the sticky Product cell scrolls over the others): paper + zebra / hover tint
        const tint = (a: number) => `linear-gradient(${alpha(t.palette.text.primary, a)}, ${alpha(t.palette.text.primary, a)})`;
        return {
          '--flash-bg': alpha(t.palette.success.main, 0.18),
          ...(flashing ? { animation: `${flash} 1.3s ease-out` } : null),
          '& > td': {
            padding: ROW_PAD,
            color: t.palette.text.primary,
            borderBottomColor: alpha(t.palette.text.primary, 0.1),
            backgroundColor: t.palette.background.paper,
          },
          '&:nth-of-type(even) > td': { backgroundImage: tint(0.035) },
          '&:hover > td': { backgroundImage: tint(0.07) },
          '&:focus-visible': { outline: `2px solid ${t.palette.primary.main}`, outlineOffset: -2 },
        };
      }}
    >
      <TableCell
        sx={(t) => ({
          position: 'sticky',
          left: 0,
          zIndex: 1,
          boxShadow: isOverdue ? `inset 4px 0 0 ${t.palette.error.main}` : undefined,
        })}
      >
        <span className="font-mono text-sm font-semibold">{r.product_model}</span>
      </TableCell>
      <TableCell align="center">
        <span className={`badge badge-md font-mono font-bold ${f ? 'badge-success' : 'badge-info'}`} title={f ? 'F-Side' : 'B-Side'}>
          {f ? 'F' : 'B'}
        </span>
      </TableCell>
      <TableCell align="center">
        <span className="badge badge-md badge-outline gap-1.5 font-mono font-semibold" title={r.machine_type}>
          <span className={`size-2 rounded-full ${MACH_DOT[mach.kind]}`} aria-hidden="true" />
          {mach.label}
        </span>
      </TableCell>
      <TableCell align="center">
        <Stepper row={r} onCycle={a.onCycle} onSet={a.onSet} onMenu={a.onMenu} />
      </TableCell>
      <TableCell align="center">
        <span className={`badge badge-md whitespace-nowrap font-semibold ${MASTER_TONE[master.kind]}`} title={master.title}>
          {master.label}
        </span>
      </TableCell>
      <TableCell align="center">
        {shelves.length === 0 ? (
          <span className="text-base-content/40">—</span>
        ) : (
          <span className="inline-flex items-center gap-1">
            <span className="badge badge-outline badge-md font-mono font-semibold">{shelves[0]}</span>
            {shelves.length > 1 ? (
              <span className="badge badge-neutral badge-sm" title={r.shelf}>
                +{shelves.length - 1}
              </span>
            ) : null}
          </span>
        )}
      </TableCell>
      <TableCell align="center">
        <button
          type="button"
          onClick={(e: MouseEvent<HTMLButtonElement>) => a.onAssign(e.currentTarget, r.id)}
          title={owner ? `คลิกเพื่อเปลี่ยนผู้ทำ (${owner})` : 'คลิกเพื่อระบุผู้ทำ'}
          className={`btn btn-sm ${owner ? 'btn-ghost font-semibold' : 'btn-outline border-dashed border-base-content/40 font-normal'}`}
        >
          {owner ? <User size={13} aria-hidden="true" /> : <UserPlus size={13} aria-hidden="true" />}
          <span className="max-w-[95px] truncate">{owner || 'ระบุผู้ทำ'}</span>
        </button>
      </TableCell>
      <TableCell align="center">
        <span className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap text-sm">
          <span className="font-mono" title={updatedTitle}>
            {r.updated_rel || '-'}
          </span>
          {isOverdue ? (
            <span className="badge badge-error badge-sm font-semibold" title={`ค้างเกินกำหนด ${r.overdue_days} วัน`}>
              ค้าง {r.overdue_days} วัน
            </span>
          ) : null}
        </span>
      </TableCell>
      <TableCell>
        <button type="button" onClick={() => a.onNote(r.id)} title={noteTitle} className="w-full cursor-pointer rounded px-1 py-0.5 text-left hover:bg-base-200">
          {noteInner}
        </button>
      </TableCell>
    </TableRow>
  );
});

function StateRow({ children }: { children: ReactNode }) {
  return (
    <TableRow>
      <TableCell colSpan={COLS} sx={{ py: 6 }}>
        <div className="mx-auto flex max-w-lg flex-col items-center gap-2 text-center">{children}</div>
      </TableCell>
    </TableRow>
  );
}

export default function ProgramsTable(p: Props) {
  const { view } = p;
  const stageEntries = Object.entries(p.stages).sort(([a], [b]) => Number(a) - Number(b));
  const isAll = p.pageSize === 'all';
  const start = isAll ? 1 : (p.page - 1) * (p.pageSize as number) + 1;
  const end = isAll ? view.total : Math.min(p.page * (p.pageSize as number), view.total);

  let body: ReactNode;
  if (view.status === 'loading') {
    body = Array.from({ length: 8 }, (_, i) => (
      <TableRow key={i} data-skeleton="">
        {Array.from({ length: COLS }, (__, j) => (
          <TableCell key={j}>
            <div className={`skeleton mx-auto h-4 ${j === 3 ? 'w-40' : j === 0 ? 'w-32' : 'w-12'}`} />
          </TableCell>
        ))}
      </TableRow>
    ));
  } else if (view.status === 'error') {
    body = (
      <StateRow>
        <span className="flex size-12 items-center justify-center rounded-full bg-error/10 text-error">
          <TriangleAlert size={22} aria-hidden="true" />
        </span>
        <span className="font-semibold">โหลดข้อมูลโปรแกรมไม่สำเร็จ</span>
        <span className="text-sm text-base-content/70">
          ไม่สามารถดึงข้อมูลโปรแกรมจากระบบได้ชั่วคราว เนื่องจากการเชื่อมต่อขัดข้องหรือเซิร์ฟเวอร์ไม่ตอบสนอง กรุณากดโหลดข้อมูลใหม่อีกครั้ง
        </span>
        <button type="button" onClick={p.onRetry} className="btn btn-primary btn-sm mt-1">
          <RotateCw size={14} aria-hidden="true" />
          <span>โหลดข้อมูลใหม่</span>
        </button>
      </StateRow>
    );
  } else if (view.status === 'empty') {
    body = (
      <StateRow>
        <span className="flex size-12 items-center justify-center rounded-full bg-base-200 text-base-content/60">
          <Inbox size={22} aria-hidden="true" />
        </span>
        <span className="font-semibold">ยังไม่มีโปรแกรมที่ตรงกับตัวกรอง</span>
        <span className="text-sm text-base-content/70">
          ยังไม่มีโปรแกรมที่ตรงกับตัวกรอง — ลองล้างตัวกรอง โปรแกรมใหม่จะแสดงเองเมื่อมีบอร์ด Defect ถูกเพิ่มที่ Master Board
        </span>
        <div className="mt-1 flex flex-wrap justify-center gap-2">
          {p.filtered ? (
            <button type="button" onClick={p.onClear} className="btn btn-primary btn-sm">
              <FilterX size={14} aria-hidden="true" />
              <span>ล้างตัวกรอง</span>
            </button>
          ) : null}
          <Link to={MASTER_BOARD_PATH} className="btn btn-sm">
            <TableProperties size={14} aria-hidden="true" />
            <span>เปิดหน้า Master Board</span>
          </Link>
        </div>
      </StateRow>
    );
  } else {
    body = view.rows.map((r) => (
      <Row
        key={r.id}
        r={r}
        flashing={p.flashIds.has(r.id)}
        onCycle={p.onCycle}
        onSet={p.onSet}
        onMenu={p.onMenu}
        onAssign={p.onAssign}
        onNote={p.onNote}
      />
    ));
  }

  // header: bold, full-strength text on a grey band, firm line under it (opaque for the sticky header)
  const th = (t: Theme) => ({
    fontWeight: 700,
    fontSize: 13,
    whiteSpace: 'nowrap',
    color: t.palette.text.primary,
    backgroundColor: t.palette.background.paper,
    backgroundImage: `linear-gradient(${alpha(t.palette.text.primary, 0.07)}, ${alpha(t.palette.text.primary, 0.07)})`,
    borderBottom: `2px solid ${alpha(t.palette.text.primary, 0.2)}`,
  });

  return (
    <div className="card card-border overflow-hidden border-base-300 bg-base-100 shadow-sm">
      <TableContainer sx={{ maxHeight: '70vh' }}>
        <Table stickyHeader size="small" aria-label="ตารางติดตามสถานะโปรแกรม AOI" id="prog-table">
          <TableHead>
            <TableRow>
              <TableCell sx={(t) => ({ ...th(t), position: 'sticky', left: 0, zIndex: 3 })}>Product Model</TableCell>
              <TableCell align="center" sx={th}>Side</TableCell>
              <TableCell align="center" sx={th}>Machine</TableCell>
              <TableCell align="center" sx={th}>
                <div className="flex flex-col items-center gap-0.5">
                  <span>4-Stage Pipeline</span>
                  <span className="flex gap-2 text-[11px] font-medium text-base-content/80">
                    {stageEntries.map(([n, s]) => (
                      <span key={n} title={`ขั้น ${n} · ${s.label} — ${s.th}`}>
                        <b>{n}</b> {s.short}
                      </span>
                    ))}
                  </span>
                </div>
              </TableCell>
              <TableCell align="center" sx={th}>Master Samples</TableCell>
              <TableCell align="center" sx={th}>Shelf</TableCell>
              <TableCell align="center" sx={th}>Technician</TableCell>
              <TableCell align="center" sx={th}>Updated</TableCell>
              <TableCell sx={th}>Remark</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>{body}</TableBody>
        </Table>
      </TableContainer>

      <div className="flex flex-col items-center justify-between gap-3 border-t border-base-300 px-4 py-2.5 text-sm sm:flex-row">
        <div className="flex items-center gap-2">
          <span className="font-medium text-base-content/70">
            {view.status === 'loading' && view.total === 0 ? (
              'กำลังโหลดข้อมูล…'
            ) : view.total === 0 ? (
              'ไม่พบรายการที่ตรงกับเงื่อนไข'
            ) : (
              <>
                แสดง <strong className="font-semibold text-base-content">{`${start}–${end}`}</strong> จาก {view.total} รายการ
              </>
            )}
          </span>
          <span className="hidden text-base-content/30 sm:inline">·</span>
          <span className="hidden font-mono text-xs text-base-content/70 sm:inline">เชื่อมโยงข้อมูลสดจาก Master Board</span>
        </div>
        {!isAll && view.pages > 1 && view.total > 0 ? (
          <Pagination
            size="small"
            shape="rounded"
            count={view.pages}
            page={Math.min(p.page, view.pages)}
            boundaryCount={2}
            siblingCount={1}
            onChange={(_, pg) => p.onPage(pg)}
          />
        ) : null}
      </div>
    </div>
  );
}
