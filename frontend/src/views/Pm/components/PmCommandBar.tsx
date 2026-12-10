import { useEffect, useRef } from 'react';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { ArrowDownWideNarrow, ArrowUpNarrowWide, BellRing, FilterX, Search, X } from 'lucide-react';
import AppSelect, { type SelectOption } from '@/components/AppSelect';
import type { PmDueMonthOption, Topology } from '@/aoi/types';
import {
  hasActiveFilter,
  PM_PAGE_SIZE_OPTIONS,
  PM_SORT_OPTIONS,
  PM_STATUS_OPTIONS,
  type PmPageSize,
  type PmQuery,
  type PmSortKey,
  type PmStatusFilter,
} from '../hooks/pmQuery';

type Props = {
  query: PmQuery;
  searchInput: string;
  onSearchInput: (v: string) => void;
  topology: Topology;
  dueMonths: PmDueMonthOption[];
  actionNeededCount: number;
  onZone: (zone: string) => void;
  onStatus: (status: PmStatusFilter) => void;
  onDueMonth: (ym: string) => void;
  onSort: (sort: PmSortKey) => void;
  onToggleDir: () => void;
  onPageSize: (size: PmPageSize) => void;
  onClear: () => void;
};

export default function PmCommandBar(p: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing;
      const kbar = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
      if (!slash && !kbar) return;
      e.preventDefault();
      inputRef.current?.focus();
      inputRef.current?.select();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const zoneOptions: SelectOption[] = [
    { value: 'ALL', label: 'ทุกโซน / All Zones' },
    ...p.topology.zoneOrder
      .filter((k) => {
        const z = p.topology.zones[k];
        return z && (z.active || k === p.query.zone);
      })
      .map((k) => ({
        value: k,
        label: p.topology.zones[k]?.label ?? k,
      })),
  ];

  const monthOptions: SelectOption[] = [
    { value: 'ALL', label: 'ทุกเดือน Next Due' },
    ...p.dueMonths.map((m) => ({
      value: m.value,
      label: `${m.label} (${m.count})`,
    })),
  ];

  const sizeValue = p.query.pageSize === 'all' ? 'ALL' : String(p.query.pageSize);
  const filtered = hasActiveFilter(p.query);

  return (
    <section className="card card-border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body gap-3 p-4">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="min-w-[220px] flex-[1.5]">
            <TextField
              inputRef={inputRef}
              size="small"
              fullWidth
              value={p.searchInput}
              onChange={(e) => p.onSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && p.searchInput) {
                  e.preventDefault();
                  p.onSearchInput('');
                }
              }}
              placeholder="ค้นหา Product, Number Code, Shelf... (/)"
              aria-label="ค้นหารายการ PM"
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search size={16} className="text-base-content/50" />
                    </InputAdornment>
                  ),
                  endAdornment: p.searchInput ? (
                    <InputAdornment position="end">
                      <IconButton size="small" aria-label="ล้างคำค้นหา" onClick={() => p.onSearchInput('')}>
                        <X size={14} />
                      </IconButton>
                    </InputAdornment>
                  ) : null,
                },
              }}
            />
          </div>

          <AppSelect
            id="pm-filter-zone"
            ariaLabel="กรองตามโซน"
            value={p.query.zone}
            active={p.query.zone !== 'ALL'}
            onChange={p.onZone}
            className="min-w-[165px] flex-1 basis-[165px]"
            options={zoneOptions}
          />

          <AppSelect
            id="pm-filter-status"
            ariaLabel="กรองตามสถานะ PM"
            value={p.query.status}
            active={p.query.status !== 'ALL'}
            onChange={(v) => p.onStatus(v as PmStatusFilter)}
            className="min-w-[185px] flex-1 basis-[185px]"
            options={PM_STATUS_OPTIONS}
          />

          <AppSelect
            id="pm-filter-month"
            ariaLabel="กรองตามเดือน Next Due"
            value={monthOptions.some((o) => o.value === p.query.dueMonth) ? p.query.dueMonth : 'ALL'}
            active={p.query.dueMonth !== 'ALL'}
            onChange={p.onDueMonth}
            className="min-w-[160px] flex-1 basis-[160px]"
            options={monthOptions}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-base-200 pt-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => p.onStatus(p.query.status === 'ACTION_NEEDED' ? 'ALL' : 'ACTION_NEEDED')}
              className={`btn btn-xs gap-1.5 ${
                p.query.status === 'ACTION_NEEDED' ? 'btn-warning' : 'btn-outline border-base-300'
              }`}
            >
              <BellRing size={13} />
              <span>เฉพาะตัวที่ต้องทำ / ล่วงหน้า 7 วัน</span>
              <span className="badge badge-xs font-mono font-bold">{p.actionNeededCount}</span>
            </button>

            {filtered ? (
              <Button
                size="small"
                variant="outlined"
                color="inherit"
                startIcon={<FilterX size={14} />}
                onClick={p.onClear}
              >
                ล้างตัวกรอง
              </Button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <AppSelect
              id="pm-sort-key"
              ariaLabel="เรียงลำดับ"
              value={p.query.sort}
              active={p.query.sort !== 'urgency'}
              onChange={(v) => p.onSort(v as PmSortKey)}
              className="min-w-[165px]"
              options={PM_SORT_OPTIONS}
            />

            <button
              type="button"
              onClick={p.onToggleDir}
              title={p.query.dir === 'asc' ? 'เรียงจากน้อยไปมาก (คลิกเพื่อสลับ)' : 'เรียงจากมากไปน้อย (คลิกเพื่อสลับ)'}
              className="btn btn-sm btn-ghost border border-base-300 px-2.5"
              aria-label="สลับทิศทางการเรียง"
            >
              {p.query.dir === 'asc' ? <ArrowUpNarrowWide size={16} /> : <ArrowDownWideNarrow size={16} />}
            </button>

            <AppSelect
              id="pm-page-size"
              ariaLabel="จำนวนแถวต่อหน้า"
              value={sizeValue}
              active={p.query.pageSize !== 50}
              onChange={(v) => {
                if (v === 'ALL') p.onPageSize('all');
                else if (v === '25') p.onPageSize(25);
                else if (v === '100') p.onPageSize(100);
                else p.onPageSize(50);
              }}
              className="w-[125px]"
              options={PM_PAGE_SIZE_OPTIONS}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
