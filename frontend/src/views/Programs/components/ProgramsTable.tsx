import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Circle,
  Clock,
  MessageSquare,
  RotateCcw,
  Slash,
  User,
  UserPlus,
} from 'lucide-react';
import type { ProgramRow } from '@/types/program';
import type { ProgramDensity } from '../hooks/useProgramsState';

export interface ProgramsTableProps {
  rows: ProgramRow[];
  loading: boolean;
  error?: string | null;
  density: ProgramDensity;
  sort: string;
  dir: 'asc' | 'desc';
  page?: number;
  pages?: number;
  total?: number;
  onSortChange: (col: string, dir: 'asc' | 'desc') => void;
  onPageChange?: (page: number) => void;
  onStageChange: (row: ProgramRow, stageNum: number, nextStatus: number) => Promise<void> | void;
  onOpenOperatorModal: (row: ProgramRow) => void;
  onOpenRemarkModal: (row: ProgramRow) => void;
  onRetry?: () => void;
}

const STAGES: Array<{ num: 1 | 2 | 3 | 4; short: string; label: string }> = [
  { num: 1, short: 'Capture', label: 'Capture P/D' },
  { num: 2, short: 'Good', label: 'Make Good / Sheet' },
  { num: 3, short: 'G+D', label: 'Master Good+Defect' },
  { num: 4, short: 'Test', label: 'Run Test Program' },
];

const STATUS_MENU: Array<{ val: 0 | 1 | 2 | 9; label: string }> = [
  { val: 0, label: 'ยังไม่เริ่ม / Not Started (0)' },
  { val: 1, label: 'กำลังดำเนินการ / In Progress (1)' },
  { val: 2, label: 'เสร็จสมบูรณ์ / Complete (2)' },
  { val: 9, label: 'ไม่ต้องทำ / N/A (9)' },
];

function getStageStatusLabel(val: number): string {
  if (val === 2) return 'เสร็จสมบูรณ์ / Complete';
  if (val === 1) return 'กำลังดำเนินการ / In Progress';
  if (val === 9) return 'ไม่ต้องทำ / N/A';
  return 'ยังไม่เริ่ม / Not Started';
}

function stepButtonClasses(val: number): string {
  if (val === 2) return 'btn-success text-success-content border-success';
  if (val === 1) return 'btn-warning text-warning-content border-warning';
  if (val === 9) return 'btn-neutral btn-outline opacity-65';
  return 'btn-ghost border border-base-300 text-base-content/55 hover:border-primary';
}

const ProgramsTable: React.FC<ProgramsTableProps> = ({
  rows,
  loading,
  error = null,
  density,
  sort,
  dir,
  page = 1,
  pages = 1,
  total = rows.length,
  onSortChange,
  onPageChange,
  onStageChange,
  onOpenOperatorModal,
  onOpenRemarkModal,
  onRetry,
}) => {
  const [confirmState, setConfirmState] = useState<{
    row: ProgramRow;
    stageNum: number;
    fromVal: number;
    toVal: number;
  } | null>(null);

  const [ctxMenu, setCtxMenu] = useState<{
    row: ProgramRow;
    stageNum: number;
    currVal: number;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    if (!ctxMenu) return undefined;
    const close = () => setCtxMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCtxMenu(null);
    };
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [ctxMenu]);

  const toggleSort = (col: string) => {
    if (sort === col) {
      onSortChange(col, dir === 'asc' ? 'desc' : 'asc');
    } else {
      onSortChange(col, col === 'updated_at' ? 'desc' : 'asc');
    }
  };

  const renderSortIcon = (col: string) => {
    if (sort !== col) return null;
    return dir === 'asc' ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
  };

  const densityRowPad =
    density === 'compact' ? 'py-1.5' : density === 'comfortable' ? 'py-3.5' : 'py-2.5';

  const requestStageConfirm = (row: ProgramRow, stageNum: number, nextVal: number) => {
    const col = `stage_${stageNum}` as 'stage_1' | 'stage_2' | 'stage_3' | 'stage_4';
    const currVal = Number(row[col] ?? 0);
    setConfirmState({ row, stageNum, fromVal: currVal, toVal: nextVal });
  };

  const handleConfirm = async () => {
    if (!confirmState) return;
    const target = confirmState;
    setConfirmState(null);
    await onStageChange(target.row, target.stageNum, target.toVal);
  };

  if (error) {
    return (
      <div role="alert" className="alert alert-error justify-between">
        <span className="text-sm">{error}</span>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn btn-sm">
            Retry
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-base-300 bg-base-200/50">
        <span className="text-xs font-bold uppercase tracking-wider text-base-content/75">
          AOI Program Tracking Matrix
        </span>
        <span className="badge badge-ghost badge-sm font-mono">{total.toLocaleString()} models</span>
      </div>

      <div className="overflow-x-auto">
        <table className="table table-xs sm:table-sm w-full">
          <thead>
            <tr className="bg-base-200/40 text-base-content/75">
              <th className="sticky left-0 z-20 bg-base-200">
                <button
                  type="button"
                  onClick={() => toggleSort('product_model')}
                  className="flex items-center gap-1 font-bold hover:text-primary cursor-pointer"
                >
                  Product Model {renderSortIcon('product_model')}
                </button>
              </th>
              <th>Side</th>
              <th>
                <button
                  type="button"
                  onClick={() => toggleSort('machine_type')}
                  className="flex items-center gap-1 font-bold hover:text-primary cursor-pointer"
                >
                  Machine {renderSortIcon('machine_type')}
                </button>
              </th>
              <th className="text-center">4-Stage Pipeline</th>
              <th>Master Samples</th>
              <th>Shelf</th>
              <th>
                <button
                  type="button"
                  onClick={() => toggleSort('owner')}
                  className="flex items-center gap-1 font-bold hover:text-primary cursor-pointer"
                >
                  Technician {renderSortIcon('owner')}
                </button>
              </th>
              <th>
                <button
                  type="button"
                  onClick={() => toggleSort('updated_at')}
                  className="flex items-center gap-1 font-bold hover:text-primary cursor-pointer"
                >
                  Updated {renderSortIcon('updated_at')}
                </button>
              </th>
              <th>Remark</th>
            </tr>
          </thead>

          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center py-10">
                  <span className="loading loading-spinner loading-md text-primary" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={9} className="text-center py-10 text-xs text-base-content/60">
                  ไม่พบรายการโปรแกรม AOI ตามเงื่อนไขที่เลือก / No matching AOI programs
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const isFSide = (r.side || 'F-Side').trim().toUpperCase().startsWith('F');
                const mach = (r.machine_type || '').toUpperCase();
                const machShort = mach.includes('3D') || mach.includes('YAMAHA')
                  ? '3D'
                  : mach.includes('TRI')
                    ? 'TRI'
                    : '2D';

                const tipMaster =
                  r.master_d === 0 && r.master_gd === 0
                    ? 'ไม่มีแผ่น Defect ใน Master Board'
                    : [
                        r.master_d > 0
                          ? `Defect ${r.master_d}${r.master_d_shelves ? ` · ${r.master_d_shelves}` : ''}`
                          : '',
                        r.master_gd > 0
                          ? `G+D ${r.master_gd}${r.master_gd_shelves ? ` · ${r.master_gd_shelves}` : ''}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' | ');

                const shelfParts = (r.shelf || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);

                return (
                  <tr key={r.id} className="hover">
                    <td className={`sticky left-0 z-10 bg-base-100 font-mono font-bold ${densityRowPad}`}>
                      <div className="flex items-center gap-1.5">
                        <span className="truncate max-w-44" title={r.product_model}>
                          {r.product_model}
                        </span>
                        {r.overdue_days > 0 ? (
                          <span
                            title={`ค้างเกิน SLA ${r.overdue_days} วัน`}
                            className="badge badge-error badge-xs"
                          >
                            !
                          </span>
                        ) : null}
                      </div>
                    </td>

                    <td className={densityRowPad}>
                      <span
                        title={isFSide ? 'F-Side' : 'B-Side'}
                        className={`badge badge-xs font-mono font-bold ${
                          isFSide ? 'badge-info' : 'badge-secondary'
                        }`}
                      >
                        {isFSide ? 'F' : 'B'}
                      </span>
                    </td>

                    <td className={densityRowPad}>
                      <span
                        title={r.machine_type}
                        className={`badge badge-xs font-mono font-bold ${
                          machShort === '3D'
                            ? 'badge-accent'
                            : machShort === 'TRI'
                              ? 'badge-warning'
                              : 'badge-primary'
                        }`}
                      >
                        {machShort}
                      </span>
                    </td>

                    <td className={densityRowPad}>
                      <div className="flex items-center justify-center gap-1">
                        {STAGES.map((st, idx) => {
                          const sCol = `stage_${st.num}` as
                            | 'stage_1'
                            | 'stage_2'
                            | 'stage_3'
                            | 'stage_4';
                          const byCol = `stage_${st.num}_by` as
                            | 'stage_1_by'
                            | 'stage_2_by'
                            | 'stage_3_by'
                            | 'stage_4_by';
                          const atCol = `stage_${st.num}_at` as
                            | 'stage_1_at'
                            | 'stage_2_at'
                            | 'stage_3_at'
                            | 'stage_4_at';
                          const val = Number(r[sCol] ?? 0);
                          const by = r[byCol];
                          const at = r[atCol];
                          const nextVal = val === 2 ? 0 : 2;
                          const tip = `${st.label}: ${getStageStatusLabel(val)}${
                            by ? ` (${by}${at ? ` @ ${at}` : ''})` : ''
                          }`;

                          return (
                            <React.Fragment key={st.num}>
                              <button
                                type="button"
                                aria-label={`Stage ${st.num}: ${st.short} (${getStageStatusLabel(val)})`}
                                title={tip}
                                onClick={() => requestStageConfirm(r, st.num, nextVal)}
                                onContextMenu={(e) => {
                                  e.preventDefault();
                                  setCtxMenu({
                                    row: r,
                                    stageNum: st.num,
                                    currVal: val,
                                    x: e.clientX,
                                    y: e.clientY,
                                  });
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === '0') {
                                    e.preventDefault();
                                    requestStageConfirm(r, st.num, 0);
                                  } else if (e.key === '2') {
                                    e.preventDefault();
                                    requestStageConfirm(r, st.num, 2);
                                  }
                                }}
                                className={`btn btn-xs h-7 px-2 gap-1 font-mono ${stepButtonClasses(val)}`}
                              >
                                {val === 2 ? (
                                  <Check size={12} />
                                ) : val === 1 ? (
                                  <Clock size={12} />
                                ) : val === 9 ? (
                                  <Slash size={11} />
                                ) : (
                                  <Circle size={11} />
                                )}
                                <span className="hidden xl:inline text-[10px]">{st.short}</span>
                              </button>
                              {idx < STAGES.length - 1 ? (
                                <span className="text-base-content/25 text-xs select-none">›</span>
                              ) : null}
                            </React.Fragment>
                          );
                        })}
                      </div>
                    </td>

                    <td className={densityRowPad}>
                      {r.has_master_defect ? (
                        <Link
                          to={`/index.html?q=${encodeURIComponent(r.product_model)}`}
                          title={tipMaster}
                          className={`badge badge-xs font-semibold hover:opacity-80 ${
                            r.master_d > 0 && r.master_gd > 0
                              ? 'badge-warning'
                              : r.master_d > 0
                                ? 'badge-error'
                                : 'badge-info'
                          }`}
                        >
                          {r.master_d > 0 && r.master_gd > 0
                            ? 'Defect + G+D'
                            : r.master_d > 0
                              ? 'Defect'
                              : 'Good+Defect'}
                        </Link>
                      ) : (
                        <span className="text-base-content/40 text-xs" title={tipMaster}>
                          —
                        </span>
                      )}
                    </td>

                    <td className={densityRowPad}>
                      {shelfParts.length > 0 ? (
                        <div className="inline-flex items-center gap-1">
                          <span className="badge badge-outline badge-xs font-mono">
                            {shelfParts[0]}
                          </span>
                          {shelfParts.length > 1 ? (
                            <span
                              className="badge badge-ghost badge-xs font-mono"
                              title={r.shelf}
                            >
                              +{shelfParts.length - 1}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-base-content/40">—</span>
                      )}
                    </td>

                    <td className={densityRowPad}>
                      <button
                        type="button"
                        onClick={() => onOpenOperatorModal(r)}
                        className={`btn btn-xs gap-1 max-w-32 ${
                          r.owner ? 'btn-ghost border border-base-300' : 'btn-outline btn-primary'
                        }`}
                        title={r.owner ? `เปลี่ยนผู้ทำ (${r.owner})` : 'คลิกเพื่อระบุผู้ทำ'}
                      >
                        {r.owner ? <User size={12} /> : <UserPlus size={12} />}
                        <span className="truncate">{r.owner || 'ระบุผู้ทำ'}</span>
                      </button>
                    </td>

                    <td className={densityRowPad} title={r.updated_at || undefined}>
                      <div className="text-xs font-mono whitespace-nowrap">
                        {r.updated_rel || '-'}
                      </div>
                      {r.overdue_days > 0 ? (
                        <div className="text-[10px] text-error font-semibold">
                          +{r.overdue_days}d overdue
                        </div>
                      ) : null}
                    </td>

                    <td className={densityRowPad}>
                      <button
                        type="button"
                        onClick={() => onOpenRemarkModal(r)}
                        title={r.note || 'เพิ่มหมายเหตุ / Add remark'}
                        className="btn btn-xs btn-ghost border border-base-300 gap-1 max-w-36"
                      >
                        <MessageSquare size={12} className="shrink-0" />
                        <span className="truncate text-[11px]">{r.note || 'หมายเหตุ'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {pages > 1 && onPageChange ? (
        <div className="flex items-center justify-between px-4 py-2.5 border-t border-base-300 bg-base-200/30 text-xs">
          <span className="font-mono text-base-content/70">
            Page {page} / {pages}
          </span>
          <div className="join">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              className="btn btn-xs join-item"
            >
              Prev
            </button>
            <button
              type="button"
              disabled={page >= pages}
              onClick={() => onPageChange(page + 1)}
              className="btn btn-xs join-item"
            >
              Next
            </button>
          </div>
        </div>
      ) : null}

      {ctxMenu ? (
        <div
          role="menu"
          style={{
            position: 'fixed',
            left: Math.max(8, Math.min(ctxMenu.x, window.innerWidth - 220)),
            top: Math.max(8, Math.min(ctxMenu.y, window.innerHeight - 170)),
            zIndex: 140,
          }}
          className="bg-base-100 border border-base-300 shadow-2xl rounded-xl p-1.5 w-56 space-y-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2.5 py-1 text-[11px] font-bold text-base-content/60 border-b border-base-300 mb-1">
            Stage {ctxMenu.stageNum} · {ctxMenu.row.product_model}
          </div>
          {STATUS_MENU.map((opt) => (
            <button
              key={opt.val}
              type="button"
              role="menuitem"
              onClick={() => {
                const target = ctxMenu;
                setCtxMenu(null);
                if (opt.val !== target.currVal) {
                  requestStageConfirm(target.row, target.stageNum, opt.val);
                }
              }}
              className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between hover:bg-base-200 ${
                ctxMenu.currVal === opt.val ? 'bg-primary/15 font-bold text-primary' : ''
              }`}
            >
              <span>{opt.label}</span>
            </button>
          ))}
        </div>
      ) : null}

      {confirmState ? (
        <dialog
          open
          className="modal modal-open z-[125]"
          onClick={() => setConfirmState(null)}
          role="alertdialog"
          aria-modal="true"
          aria-label="Confirm stage change"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="modal-box max-w-md bg-base-100 border border-base-300 shadow-2xl space-y-3"
          >
            <h3 className="font-bold text-base">
              {confirmState.toVal === 2
                ? 'ยืนยันการอัปเดตสถานะเป็นเสร็จสมบูรณ์?'
                : `ยืนยันเปลี่ยนสถานะขั้นที่ ${confirmState.stageNum}?`}
            </h3>
            <div className="p-3 rounded-xl bg-base-200/70 border border-base-300 text-xs space-y-1">
              <div className="font-mono font-bold text-sm">
                {confirmState.row.product_model} ({confirmState.row.side})
              </div>
              <div>
                {getStageStatusLabel(confirmState.fromVal)} →{' '}
                <strong className="text-primary">
                  {getStageStatusLabel(confirmState.toVal)}
                </strong>
              </div>
            </div>
            <div className="modal-action pt-1">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="btn btn-sm btn-ghost"
              >
                ยกเลิก / Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm()}
                className={`btn btn-sm gap-1 ${
                  confirmState.toVal === 2 ? 'btn-success' : 'btn-primary'
                }`}
              >
                {confirmState.toVal === 2 ? <Check size={14} /> : <RotateCcw size={14} />}
                ยืนยัน / Confirm
              </button>
            </div>
          </div>
        </dialog>
      ) : null}
    </div>
  );
};

export default ProgramsTable;
