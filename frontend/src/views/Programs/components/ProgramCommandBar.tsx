import React, { useEffect, useState } from 'react';
import { FileDown, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react';
import { programsExportUrl } from '@/utility/Service/API/programsApi';
import type { ProgramDensity, ProgramsFilterState } from '../hooks/useProgramsState';

export interface ProgramCommandBarProps {
  filters: ProgramsFilterState;
  machines: string[];
  owners: string[];
  density: ProgramDensity;
  savedView: string;
  onPatchFilters: (patch: Partial<ProgramsFilterState>, resetPage?: boolean) => void;
  onSavedView: (key: 'all' | 'overdue' | 'unassigned' | 'complete') => void;
  onDensityChange: (next: ProgramDensity) => void;
  onResetFilters: () => void;
}

const STATUS_LABELS: Record<string, string> = {
  complete: 'เสร็จสมบูรณ์ / Complete',
  wait_master: 'รอ Master / Wait Master',
  queued: 'รอทำโปรแกรม / Queued',
  overdue: 'ค้าง > 14 วัน / Overdue',
};

const DENSITY_OPTIONS: Array<{ value: ProgramDensity; label: string }> = [
  { value: 'compact', label: 'กะทัดรัด' },
  { value: 'standard', label: 'มาตรฐาน' },
  { value: 'comfortable', label: 'สบายตา' },
];

const ProgramCommandBar: React.FC<ProgramCommandBarProps> = ({
  filters,
  machines,
  owners,
  density,
  savedView,
  onPatchFilters,
  onSavedView,
  onDensityChange,
  onResetFilters,
}) => {
  const [draftSearch, setDraftSearch] = useState(filters.q);

  useEffect(() => {
    setDraftSearch(filters.q);
  }, [filters.q]);

  useEffect(() => {
    if (draftSearch === filters.q) return undefined;
    const t = window.setTimeout(() => {
      onPatchFilters({ q: draftSearch }, true);
    }, 200);
    return () => window.clearTimeout(t);
  }, [draftSearch, filters.q, onPatchFilters]);

  const chips: Array<{ key: keyof ProgramsFilterState; label: string }> = [];
  if (filters.machine !== 'ALL') chips.push({ key: 'machine', label: `Machine: ${filters.machine}` });
  if (filters.owner !== 'ALL') {
    chips.push({
      key: 'owner',
      label: `Technician: ${filters.owner === 'unassigned' ? 'ยังไม่มอบหมาย' : filters.owner}`,
    });
  }
  if (filters.status !== 'ALL') {
    chips.push({ key: 'status', label: `Status: ${STATUS_LABELS[filters.status] || filters.status}` });
  }
  if (filters.stage !== 'ALL') {
    chips.push({ key: 'stage', label: `ค้างขั้น ${filters.stage}` });
  }

  const nextDensity = () => {
    const idx = DENSITY_OPTIONS.findIndex((d) => d.value === density);
    onDensityChange(DENSITY_OPTIONS[(idx + 1) % DENSITY_OPTIONS.length].value);
  };
  const currentDensityLabel =
    DENSITY_OPTIONS.find((d) => d.value === density)?.label || 'มาตรฐาน';

  const exportHref = programsExportUrl({
    q: filters.q,
    machine: filters.machine,
    owner: filters.owner,
    status: filters.status,
    stage: filters.stage,
    sort: filters.sort,
    dir: filters.dir,
  });

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs">
      <div className="card-body p-3 sm:p-4 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: 'ทั้งหมด / All' },
              { key: 'overdue', label: 'Overdue > 14d' },
              { key: 'unassigned', label: 'ยังไม่มอบหมาย / Unassigned' },
              { key: 'complete', label: 'เสร็จสมบูรณ์ / Complete' },
            ].map((view) => (
              <button
                key={view.key}
                type="button"
                onClick={() => onSavedView(view.key as 'all' | 'overdue' | 'unassigned' | 'complete')}
                className={`btn btn-xs sm:btn-sm rounded-lg ${
                  savedView === view.key
                    ? 'btn-primary shadow-xs'
                    : 'btn-ghost bg-base-200/70 border border-base-300'
                }`}
              >
                {view.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={nextDensity}
              className="btn btn-xs sm:btn-sm btn-ghost border border-base-300 gap-1"
              title="ปรับความสูงแถว / Toggle table density"
            >
              <SlidersHorizontal size={14} />
              <span>ความหนาแน่น: {currentDensityLabel}</span>
            </button>

            <select
              aria-label="Rows per page"
              value={String(filters.pageSize)}
              onChange={(e) => {
                const v = e.target.value;
                onPatchFilters({ pageSize: v === 'all' ? 'all' : Number(v) }, true);
              }}
              className="select select-bordered select-xs sm:select-sm font-mono"
            >
              <option value="10">10 rows</option>
              <option value="50">50 rows</option>
              <option value="100">100 rows</option>
              <option value="500">500 rows</option>
              <option value="all">ALL</option>
            </select>

            <a
              href={exportHref}
              target="_self"
              className="btn btn-xs sm:btn-sm btn-outline gap-1"
            >
              <FileDown size={14} />
              <span>Export CSV</span>
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="input input-bordered input-sm flex items-center gap-2 w-full sm:w-56">
            <Search size={14} className="opacity-60 shrink-0" />
            <input
              type="text"
              value={draftSearch}
              onChange={(e) => setDraftSearch(e.target.value)}
              placeholder="ค้นหา Product Model / Owner..."
              className="grow text-xs"
            />
          </label>

          <select
            aria-label="Machine Filter"
            value={filters.machine}
            onChange={(e) => onPatchFilters({ machine: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Machine: All</option>
            {machines.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>

          <select
            aria-label="Technician Filter"
            value={filters.owner}
            onChange={(e) => onPatchFilters({ owner: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">ผู้ทำ: ทั้งหมด</option>
            <option value="unassigned">-- ยังไม่มอบหมาย --</option>
            {owners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </select>

          <select
            aria-label="Program Status Filter"
            value={filters.status}
            onChange={(e) => onPatchFilters({ status: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Status: All</option>
            <option value="complete">Complete</option>
            <option value="wait_master">Wait Master</option>
            <option value="queued">Queued / In Progress</option>
            <option value="overdue">Overdue (&gt; 14d)</option>
          </select>

          <select
            aria-label="Stage Pending Filter"
            value={filters.stage}
            onChange={(e) => onPatchFilters({ stage: e.target.value }, true)}
            className="select select-bordered select-sm text-xs"
          >
            <option value="ALL">Pending Stage: All</option>
            <option value="1">ค้าง Stage 1 (Capture)</option>
            <option value="2">ค้าง Stage 2 (Good)</option>
            <option value="3">ค้าง Stage 3 (Master G+D)</option>
            <option value="4">ค้าง Stage 4 (Test)</option>
          </select>

          {filters.q || chips.length > 0 ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="btn btn-ghost btn-sm text-xs text-error gap-1"
            >
              <RotateCcw size={13} /> Reset
            </button>
          ) : null}
        </div>

        {chips.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5">
            {chips.map((c) => (
              <span key={c.key} className="badge badge-primary badge-soft badge-sm gap-1.5">
                <span>{c.label}</span>
                <button
                  type="button"
                  onClick={() => onPatchFilters({ [c.key]: 'ALL' }, true)}
                  aria-label={`Remove ${c.label}`}
                  className="hover:text-error cursor-pointer"
                >
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default ProgramCommandBar;
