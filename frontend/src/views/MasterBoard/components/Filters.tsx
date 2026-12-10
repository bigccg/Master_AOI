// Filter bar: AOI components/filters.php + assets/js/components/filters.js
// (dropdowns, rows per page, clear / refresh; the 300 ms search debounce is in
// useBoardState) + search-fx.js (clear button, Esc, "/" or Ctrl/⌘+K to focus,
// result count). MUI TextFields (native selects: keyboard + mobile pickers) in
// a daisyUI card.
import { useEffect, useRef } from 'react';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { FilterX, RotateCw, Search, X } from 'lucide-react';
import AppSelect, { type SelectOption } from '@/components/AppSelect';
import { DatePickerM, isIsoMonth, toIsoMonth } from '@/components/date-picker-v2';
import type { PeriodOption } from '@/aoi/types';
import type { FilterKey, Filters as FilterValues, PageSize } from '../hooks/useBoardState';
import { BOARD_TYPES, OTHER_OPTIONS, PAGE_SIZES } from '../constants';

type Props = {
  filters: FilterValues;
  searchInput: string;
  onSearchInput: (v: string) => void;
  // table total for the count chip (null while loading / no search)
  searchCount: number | null;
  magOptions: { value: string; label: string }[];
  periodOptions: PeriodOption[];
  pageSize: PageSize;
  onFilter: (key: FilterKey, value: string) => void;
  onPageSize: (size: PageSize) => void;
  onRefresh: () => void;
  onClear: () => void;
};

export default function Filters(p: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasValue = p.searchInput !== '';

  // "/" (not while typing) or Ctrl/⌘+K focuses the search box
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

  const clearSearch = () => {
    if (p.searchInput === '') return;
    p.onSearchInput('');
    inputRef.current?.focus();
  };

  const sizeValue = p.pageSize === 'all' ? 'all' : String(p.pageSize);
  const sizes: string[] =
    PAGE_SIZES.includes(sizeValue as (typeof PAGE_SIZES)[number]) || sizeValue === 'all'
      ? [...PAGE_SIZES]
      : [...PAGE_SIZES, sizeValue].sort((a, b) => Number(a) - Number(b));

  const filterSelect = (key: FilterKey, label: string, id: string, options: SelectOption[]) => (
    <AppSelect
      id={id}
      name={key}
      ariaLabel={label}
      value={p.filters[key]}
      active={p.filters[key] !== 'ALL'}
      onChange={(v) => p.onFilter(key, v)}
      className="min-w-[155px] flex-1 basis-[155px]"
      options={options}
    />
  );

  const showCount = hasValue && p.searchCount !== null;
  const now = new Date();
  const periodMonth =
    p.filters.period === 'THIS'
      ? toIsoMonth(now.getFullYear(), now.getMonth())
      : isIsoMonth(p.filters.period)
        ? p.filters.period
        : '';

  return (
    <section id="filters" className="card card-border relative z-20 border-base-300 bg-base-100 shadow-sm">
      <form
        id="filter-form"
        onSubmit={(e) => e.preventDefault()}
        className="flex flex-col gap-2 p-3 xl:flex-row xl:items-center"
      >
        <div className="flex flex-1 flex-wrap items-center gap-2">
          <TextField
            inputRef={inputRef}
            size="small"
            name="q"
            id="barcode-search-input"
            value={p.searchInput}
            onChange={(e) => p.onSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Escape') return;
              if (p.searchInput) {
                e.preventDefault();
                clearSearch();
              } else (e.target as HTMLElement).blur();
            }}
            placeholder="ค้นหา Product Model…"
            sx={{ flex: '2 1 260px', minWidth: 220 }}
            slotProps={{
              htmlInput: {
                'aria-label': 'ค้นหา Product Model',
                autoComplete: 'off',
                spellCheck: false,
                enterKeyHint: 'search',
              },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} aria-hidden="true" className="text-base-content/50" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end" sx={{ gap: 0.5 }}>
                    <span aria-live="polite" className="contents">
                      {showCount ? (
                        <Chip
                          size="small"
                          color={p.searchCount === 0 ? 'error' : 'success'}
                          variant="outlined"
                          label={
                            <>
                              <b>{(p.searchCount ?? 0).toLocaleString()}</b> พบ
                            </>
                          }
                          sx={{ height: 22, fontWeight: 500 }}
                        />
                      ) : null}
                    </span>
                    {hasValue ? (
                      <IconButton
                        size="small"
                        aria-label="ล้างคำค้นหา"
                        title="ล้างคำค้นหา (Esc) / Clear search (Esc)"
                        onClick={clearSearch}
                      >
                        <X size={15} aria-hidden="true" />
                      </IconButton>
                    ) : (
                      <kbd className="kbd kbd-sm" aria-hidden="true" title="กด / เพื่อค้นหา">
                        /
                      </kbd>
                    )}
                  </InputAdornment>
                ),
              },
            }}
          />
          {filterSelect('shelf', 'กรองตามชั้นวาง / Filter by Shelf', 'filter-shelf', [
            { value: 'ALL', label: 'ทุกชั้นวาง' },
            ...p.magOptions.map((o) => ({ value: o.value, label: o.label })),
          ])}
          <div id="filter-period" className="min-w-[190px] flex-1 basis-[190px]" title="กรองตามช่วงเวลา / Filter by Period">
            <DatePickerM
              value={periodMonth}
              onChange={(v) => p.onFilter('period', v || 'ALL')}
              placeholder="ทุกช่วงเวลา / เลือกเดือน"
              ariaLabel="กรองตามช่วงเวลา / Filter by Period"
              portal
              className={`dpv2-filter-field${periodMonth ? ' is-active' : ''}`}
            />
          </div>
          {filterSelect('board_type', 'กรองตามประเภทบอร์ด / Filter by Board Type', 'filter-board-type', [
            { value: 'ALL', label: 'ทุกประเภทบอร์ด' },
            ...BOARD_TYPES.map((bt) => ({ value: bt, label: bt })),
          ])}
          {filterSelect('status', 'กรองตามสถานะบอร์ด / Filter by Board Status', 'filter-status', [
            { value: 'ALL', label: 'ทุกสถานะ' },
            { value: 'G', label: 'Master GOOD (G)' },
            { value: 'D', label: 'Master Defect (D)' },
            { value: 'GD', label: 'GOOD + DEFECT (G+D)' },
          ])}
          {filterSelect('other', 'ตัวกรองอื่นๆ / Filter by Other', 'filter-other', [
            { value: 'ALL', label: 'Other: ทั้งหมด' },
            ...OTHER_OPTIONS.map((o) => ({ value: o, label: o })),
          ])}
        </div>

        <div className="flex items-center justify-end gap-1.5">
          <AppSelect
            id="page-size-select"
            ariaLabel="Rows per page"
            title="Rows per page"
            value={sizeValue}
            mono
            onChange={(v) => p.onPageSize(v === 'all' ? 'all' : parseInt(v, 10) || 10)}
            className="w-[125px]"
            options={[
              ...sizes.map((s) => ({ value: s, label: `${s} / page` })),
              { value: 'all', label: 'ALL' },
            ]}
          />
          <IconButton
            id="refresh-table-btn"
            title="รีเฟรชข้อมูลตาราง / Refresh Table"
            aria-label="รีเฟรชข้อมูลตาราง / Refresh Table"
            onClick={p.onRefresh}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}
          >
            <RotateCw size={16} aria-hidden="true" />
          </IconButton>
          <IconButton
            id="clear-filters-btn"
            color="error"
            title="ล้างตัวกรองทั้งหมด / Clear Filters"
            aria-label="ล้างตัวกรองทั้งหมด / Clear Filters"
            onClick={p.onClear}
            sx={{ border: 1, borderColor: 'divider', borderRadius: 1 }}
          >
            <FilterX size={16} aria-hidden="true" />
          </IconButton>
        </div>
      </form>
    </section>
  );
}
