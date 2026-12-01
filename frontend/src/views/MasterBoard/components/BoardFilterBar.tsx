import React, { useEffect, useState } from 'react';
import { Filter, RotateCcw, Search, AlertCircle } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import type { PeriodOption, SheetDataPayload } from '@/types/board';
import type { MasterBoardFilterState } from '../hooks/useMasterBoardState';

export interface BoardFilterBarProps {
  filters: MasterBoardFilterState;
  sheetData: SheetDataPayload | null;
  periodOptions: PeriodOption[];
  truncated?: boolean;
  onPatchFilters: (patch: Partial<MasterBoardFilterState>, resetPage?: boolean) => void;
  onResetFilters: () => void;
}

const BoardFilterBar: React.FC<BoardFilterBarProps> = ({
  filters,
  sheetData,
  periodOptions,
  truncated = false,
  onPatchFilters,
  onResetFilters,
}) => {
  const { data } = useBootstrap();
  const [searchDraft, setSearchDraft] = useState(filters.q);

  useEffect(() => {
    setSearchDraft(filters.q);
  }, [filters.q]);

  useEffect(() => {
    if (searchDraft === filters.q) return undefined;
    const t = window.setTimeout(() => {
      onPatchFilters({ q: searchDraft }, true);
    }, 220);
    return () => window.clearTimeout(t);
  }, [searchDraft, filters.q, onPatchFilters]);

  const boardTypes = data?.constants?.board_types ?? ['P-Board', 'D-Board', 'B-Board', 'C-Board'];
  const otherOptions = data?.constants?.other_options ?? ['Bare', 'Bad Mark'];
  const magOptions = sheetData?.mag_options ?? [];

  const hasActiveFilters = Boolean(
    filters.q ||
      filters.shelf !== 'ALL' ||
      filters.period !== 'ALL' ||
      filters.board_type !== 'ALL' ||
      filters.status !== 'ALL' ||
      filters.other !== 'ALL',
  );

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs">
      <div className="card-body p-3 sm:p-4 gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-base-content/70 mr-1">
            <Filter size={14} className="text-primary" />
            ตัวกรอง / Filters
          </div>

          <label className="input input-bordered input-sm flex items-center gap-2 w-full sm:w-56">
            <Search size={14} className="opacity-60 shrink-0" />
            <input
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="ค้นหา Product Model..."
              className="grow text-xs"
            />
          </label>

          <select
            aria-label="Shelf Range Filter"
            value={filters.shelf}
            onChange={(e) => onPatchFilters({ shelf: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Shelf: All Magazines</option>
            {magOptions.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Period Filter"
            value={filters.period}
            onChange={(e) => onPatchFilters({ period: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Period: All Months</option>
            <option value="THIS">เดือนนี้ / Current Month</option>
            {periodOptions.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label} ({p.count})
              </option>
            ))}
          </select>

          <select
            aria-label="Board Type Filter"
            value={filters.board_type}
            onChange={(e) => onPatchFilters({ board_type: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Board Type: All</option>
            {boardTypes.map((bt) => (
              <option key={bt} value={bt}>
                {bt}
              </option>
            ))}
          </select>

          <select
            aria-label="Status Filter"
            value={filters.status}
            onChange={(e) => onPatchFilters({ status: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">G+D Status: All</option>
            <option value="G">Good (G)</option>
            <option value="D">Defect (D)</option>
            <option value="GD">Good + Defect (G+D)</option>
          </select>

          <select
            aria-label="OTHER Filter"
            value={filters.other}
            onChange={(e) => onPatchFilters({ other: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">OTHER: All</option>
            {otherOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
            <option value="NONE">ไม่มี (None)</option>
          </select>

          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="btn btn-ghost btn-sm text-xs gap-1 text-error"
            >
              <RotateCcw size={13} />
              ล้างตัวกรอง / Reset
            </button>
          ) : null}
        </div>

        {truncated ? (
          <div role="status" className="alert alert-warning py-2 text-xs">
            <AlertCircle size={15} />
            <span>
              แสดงผลสูงสุดตามขีดจำกัดการแสดงผล (5,000 แถว) กรุณาใช้ตัวกรองหรือ Export Station เพื่อดูทั้งหมด
            </span>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default BoardFilterBar;
