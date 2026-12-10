import { memo } from 'react';
import Pagination from '@mui/material/Pagination';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import {
  BellRing,
  CalendarCheck2,
  CalendarClock,
  CheckCircle2,
  FileDown,
  FilterX,
  History,
  Inbox,
  RotateCw,
  TriangleAlert,
} from 'lucide-react';
import type { PmRow, PmStatus } from '@/aoi/types';
import { formatThaiDate, type PmPageSize } from '../hooks/pmQuery';
import type { PmViewState } from '../hooks/usePmState';

type Props = {
  view: PmViewState;
  page: number;
  pageSize: PmPageSize;
  filtered: boolean;
  isAdmin: boolean;
  onPage: (page: number) => void;
  onRetry: () => void;
  onClear: () => void;
  onExport: (row: PmRow) => void;
  onComplete: (row: PmRow) => void;
  onHistory: (row: PmRow) => void;
};

const ROW_PAD = '13px 12px';

const STATUS_META: Record<
  PmStatus,
  { badge: string; bar: string; label: string; icon: typeof TriangleAlert }
> = {
  overdue: {
    badge: 'badge-error text-error-content',
    bar: 'border-l-4 border-l-error',
    label: 'เลยกำหนด',
    icon: TriangleAlert,
  },
  due_this_month: {
    badge: 'badge-warning text-warning-content',
    bar: 'border-l-4 border-l-warning',
    label: 'ถึงรอบเดือนนี้',
    icon: CalendarClock,
  },
  due_soon: {
    badge: 'badge-info text-info-content',
    bar: 'border-l-4 border-l-info',
    label: 'ใกล้ถึงรอบ ≤ 7 วัน',
    icon: BellRing,
  },
  normal: {
    badge: 'badge-success text-success-content',
    bar: 'border-l-4 border-l-transparent',
    label: 'ปกติ',
    icon: CalendarCheck2,
  },
};

function boardClassBadge(status: string, pcsStatus: string) {
  if (pcsStatus) {
    return <span className="badge badge-neutral badge-xs font-semibold">{pcsStatus}</span>;
  }
  if (status === 'G') return <span className="badge badge-success badge-xs font-bold">G</span>;
  if (status === 'D') return <span className="badge badge-error badge-xs font-bold">D</span>;
  if (status === 'GD') return <span className="badge badge-warning badge-xs font-bold">G+D</span>;
  return <span className="badge badge-ghost badge-xs">-</span>;
}

function dueSubtext(r: PmRow): string {
  if (r.pm_status === 'overdue') {
    return `เลยกำหนดมาแล้ว ${r.days_overdue} วัน`;
  }
  if (r.pm_status === 'due_this_month') {
    return 'ถึงกำหนด PM เดือนนี้';
  }
  if (r.pm_status === 'due_soon') {
    return `อีก ${r.days_until_due} วันถึงเดือนรอบ PM`;
  }
  return `แจ้งเตือน ${formatThaiDate(r.warn_start_date)}`;
}

const PmRowItem = memo(function PmRowItem({
  r,
  isAdmin,
  onExport,
  onComplete,
  onHistory,
}: {
  r: PmRow;
  isAdmin: boolean;
  onExport: (row: PmRow) => void;
  onComplete: (row: PmRow) => void;
  onHistory: (row: PmRow) => void;
}) {
  const meta = STATUS_META[r.pm_status];
  const StatusIcon = meta.icon;
  const canComplete = r.export_enabled || isAdmin;

  return (
    <TableRow
      hover
      className="odd:bg-base-100 even:bg-base-200/45"
      data-testid={`pm-row-${r.board_id}`}
    >
      <TableCell sx={{ padding: ROW_PAD }} className={meta.bar}>
        <div className="font-mono text-sm font-bold text-base-content">{r.code}</div>
        <div className="mt-0.5 text-xs text-base-content/65">
          {r.zone} · {r.sheet}
        </div>
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }}>
        <div className="font-semibold text-sm text-base-content">{r.product}</div>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-base-content/70">
          {boardClassBadge(r.status, r.pcs_status)}
          <span>{r.side || '-'}</span>
          {r.board_type ? <span>· {r.board_type}</span> : null}
        </div>
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }}>
        <span className="badge badge-outline font-mono font-semibold text-xs">{r.shelf}</span>
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }}>
        {r.last_pm_at ? (
          <div>
            <div className="text-xs font-semibold text-base-content">
              PM ล่าสุด: {formatThaiDate(r.last_pm_at.slice(0, 10))}
            </div>
            <div className="mt-0.5 text-xs text-base-content/65">
              โดย {r.last_pm_by || '-'} ({r.pm_count} ครั้ง)
            </div>
          </div>
        ) : (
          <div>
            <div className="text-xs font-medium text-base-content/80">สร้างเดือน {r.base_display}</div>
            <div className="mt-0.5 text-xs text-base-content/55">ยังไม่เคยบันทึก PM</div>
          </div>
        )}
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }}>
        <div className="font-mono text-base font-extrabold text-base-content" data-testid={`pm-next-due-${r.board_id}`}>
          {r.next_due_display}
        </div>
        <div className="mt-0.5 text-xs text-base-content/70">{dueSubtext(r)}</div>
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }}>
        <span className={`badge badge-sm gap-1.5 font-semibold whitespace-nowrap ${meta.badge}`}>
          <StatusIcon size={12} aria-hidden="true" />
          <span>{meta.label}</span>
        </span>
      </TableCell>

      <TableCell sx={{ padding: ROW_PAD }} align="right">
        <div className="flex items-center justify-end gap-1.5">
          <span
            title={
              r.export_enabled
                ? 'Export เอกสารสำหรับนำไปเซ็น PM'
                : `ยังไม่ถึงช่วงแจ้งเตือนล่วงหน้า 7 วัน (เปิดให้ Export วันที่ ${formatThaiDate(r.warn_start_date)})`
            }
          >
            <button
              type="button"
              disabled={!r.export_enabled}
              onClick={() => onExport(r)}
              data-testid={`pm-export-btn-${r.board_id}`}
              className={`btn btn-xs gap-1 whitespace-nowrap ${
                r.export_enabled ? 'btn-primary' : 'btn-disabled'
              }`}
            >
              <FileDown size={13} aria-hidden="true" />
              <span>Export เอกสาร</span>
            </button>
          </span>

          <span
            title={
              r.export_enabled
                ? 'บันทึกยืนยันทำ PM เสร็จและเลื่อนรอบ +3 เดือน'
                : isAdmin
                  ? 'Admin: บันทึกทำ PM ก่อนกำหนด (Early PM)'
                  : `เปิดให้บันทึกได้เมื่อเข้าช่วงแจ้งเตือนล่วงหน้า 7 วัน (${formatThaiDate(r.warn_start_date)})`
            }
          >
            <button
              type="button"
              disabled={!canComplete}
              onClick={() => onComplete(r)}
              data-testid={`pm-complete-btn-${r.board_id}`}
              className={`btn btn-xs gap-1 whitespace-nowrap ${
                canComplete ? 'btn-success' : 'btn-disabled'
              }`}
            >
              <CheckCircle2 size={13} aria-hidden="true" />
              <span>ทำ PM เสร็จ</span>
            </button>
          </span>

          <button
            type="button"
            onClick={() => onHistory(r)}
            data-testid={`pm-history-btn-${r.board_id}`}
            title="ดูประวัติการทำ PM ของบอร์ดนี้"
            className="btn btn-xs btn-ghost border border-base-300 gap-1 whitespace-nowrap"
          >
            <History size={13} aria-hidden="true" />
            <span>ประวัติ</span>
            {r.pm_count > 0 ? <span className="badge badge-xs font-mono">{r.pm_count}</span> : null}
          </button>
        </div>
      </TableCell>
    </TableRow>
  );
});

export default function PmTable({
  view,
  page,
  pageSize,
  filtered,
  isAdmin,
  onPage,
  onRetry,
  onClear,
  onExport,
  onComplete,
  onHistory,
}: Props) {
  const showPaging = view.status === 'ready' && pageSize !== 'all' && view.pages > 1;
  const startIdx = view.total === 0 ? 0 : pageSize === 'all' ? 1 : (page - 1) * pageSize + 1;
  const endIdx = pageSize === 'all' ? view.total : Math.min(view.total, page * pageSize);

  return (
    <section className="card card-border border-base-300 bg-base-100 shadow-sm overflow-hidden">
      <TableContainer className="overflow-x-auto">
        <Table size="small" aria-label="ตารางแจ้งเตือนรอบ PM บอร์ด AOI">
          <TableHead>
            <TableRow className="bg-base-200/80">
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Number Code</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Product / รายละเอียด</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Shelf</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>รอบอ้างอิง / PM ล่าสุด</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>Next Due</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }}>สถานะแจ้งเตือน</TableCell>
              <TableCell sx={{ fontWeight: 700, whiteSpace: 'nowrap' }} align="right">
                ดำเนินการ / Actions
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {view.status === 'loading' ? (
              Array.from({ length: 6 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={7} sx={{ padding: '14px 12px' }}>
                    <div className="skeleton h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))
            ) : view.status === 'error' ? (
              <TableRow>
                <TableCell colSpan={7} sx={{ padding: '36px 16px' }}>
                  <div className="flex flex-col items-center justify-center gap-2 text-center">
                    <TriangleAlert size={28} className="text-error" />
                    <p className="font-semibold text-error">{view.error || 'โหลดข้อมูล PM ไม่สำเร็จ'}</p>
                    <button type="button" onClick={onRetry} className="btn btn-sm btn-outline gap-1.5 mt-1">
                      <RotateCw size={14} />
                      <span>ลองใหม่อีกครั้ง</span>
                    </button>
                  </div>
                </TableCell>
              </TableRow>
            ) : view.status === 'empty' ? (
              <TableRow>
                <TableCell colSpan={7} sx={{ padding: '40px 16px' }}>
                  <div className="flex flex-col items-center justify-center gap-2 text-center text-base-content/70">
                    <Inbox size={32} className="text-base-content/40" />
                    <p className="font-semibold">
                      {filtered ? 'ไม่พบรายการบอร์ดที่ตรงกับตัวกรอง' : 'ยังไม่มีข้อมูลบอร์ด AOI ในระบบ'}
                    </p>
                    {filtered ? (
                      <button type="button" onClick={onClear} className="btn btn-sm btn-outline gap-1.5 mt-1">
                        <FilterX size={14} />
                        <span>ล้างตัวกรอง</span>
                      </button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ) : (
              view.rows.map((r) => (
                <PmRowItem
                  key={r.board_id}
                  r={r}
                  isAdmin={isAdmin}
                  onExport={onExport}
                  onComplete={onComplete}
                  onHistory={onHistory}
                />
              ))
            )}
          </TableBody>
        </Table>
      </TableContainer>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-200 bg-base-100 px-4 py-2.5 text-xs text-base-content/70">
        <span>
          แสดง {startIdx}–{endIdx} จากทั้งหมด <strong className="font-mono">{view.total}</strong> รายการ
        </span>
        {showPaging ? (
          <Pagination
            size="small"
            color="primary"
            count={view.pages}
            page={page}
            onChange={(_, p) => onPage(p)}
            siblingCount={1}
            boundaryCount={1}
          />
        ) : null}
      </div>
    </section>
  );
}
