// Command bar of the Programs page: AOI components/programs/command-bar.php +
// assets/js/components/programs/command-bar.js — search (200 ms debounce in
// useProgramsState; "/" or Ctrl/⌘+K focuses it, Esc clears, as search-fx.js),
// machine / technician / status / stage filters, rows per page,
// clear filters; saved views ("มุมมองด่วน") and the active filter chips.
// MUI TextFields (native selects) and Chips in a daisyUI card.
import { useEffect, useRef, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { Bookmark, Check, FilterX, History, Search, UserPlus, X } from 'lucide-react';
import {
  activeChips,
  activeSavedView,
  PAGE_SIZE_OPTIONS,
  SAVED_VIEWS,
  STAGE_OPTIONS,
  STATUS_OPTIONS,
  type PageSize,
  type ProgFilterKey,
  type ProgQuery,
  type SavedView,
} from '../hooks/programsQuery';

type Props = {
  query: ProgQuery;
  searchInput: string;
  onSearchInput: (v: string) => void;
  searchCount: number | null; // total while a search is active and loaded
  machines: string[];
  owners: string[];
  onFilter: (key: ProgFilterKey, value: string) => void;
  onPageSize: (size: PageSize) => void;
  onSavedView: (view: SavedView) => void;
  onClear: () => void;
};

const SELECT_SLOTS = { select: { native: true } } as const;
const VIEW_ICON: Partial<Record<SavedView, ReactNode>> = {
  overdue: <History size={12} className="text-error" aria-hidden="true" />,
  unassigned: <UserPlus size={12} aria-hidden="true" />,
  complete: <Check size={12} className="text-success" aria-hidden="true" />,
};

export default function CommandBar(p: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasValue = p.searchInput !== '';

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

  const select = (key: ProgFilterKey, label: string, id: string, children: ReactNode) => (
    <TextField
      select
      size="small"
      id={id}
      value={p.query[key]}
      onChange={(e) => p.onFilter(key, e.target.value)}
      sx={{ minWidth: 150, flex: '1 1 150px' }}
      slotProps={{ ...SELECT_SLOTS, htmlInput: { 'aria-label': label } }}
    >
      {children}
    </TextField>
  );

  // the owner filter keeps a value the list no longer has (populateProgOwners falls back to ALL)
  const ownerValues = ['ALL', 'unassigned', ...p.owners];
  const ownerValue = ownerValues.includes(p.query.owner) ? p.query.owner : 'ALL';
  const sizeValue = p.query.pageSize === 'all' ? 'ALL' : String(p.query.pageSize);
  const sizes = PAGE_SIZE_OPTIONS.some((o) => o.value === sizeValue)
    ? PAGE_SIZE_OPTIONS
    : [...PAGE_SIZE_OPTIONS, { value: sizeValue, label: `${sizeValue} แถว` }];
  const active = activeSavedView(p.query);
  const chips = activeChips(p.query);

  return (
    <section id="filters" className="card card-border border-base-300 bg-base-100 shadow-sm" aria-label="แถบควบคุมและตัวกรอง">
      <div className="flex flex-col gap-2 p-3 xl:flex-row xl:items-center">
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
            placeholder="ค้นหา Product / Shelf / ผู้ทำ…"
            sx={{ flex: '2 1 260px', minWidth: 220 }}
            slotProps={{
              htmlInput: { 'aria-label': 'ค้นหา Product, Shelf หรือผู้ทำ', autoComplete: 'off', spellCheck: false, enterKeyHint: 'search' },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <Search size={16} aria-hidden="true" className="text-base-content/50" />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end" sx={{ gap: 0.5 }}>
                    <span aria-live="polite" className="contents">
                      {hasValue && p.searchCount !== null ? (
                        <Chip
                          size="small"
                          color={p.searchCount === 0 ? 'error' : 'success'}
                          variant="outlined"
                          label={
                            <>
                              <b>{p.searchCount.toLocaleString()}</b> พบ
                            </>
                          }
                          sx={{ height: 22, fontWeight: 500 }}
                        />
                      ) : null}
                    </span>
                    {hasValue ? (
                      <IconButton size="small" aria-label="ล้างคำค้นหา" title="ล้างคำค้นหา (Esc)" onClick={clearSearch}>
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
          {select(
            'machine',
            'กรองตามเครื่อง',
            'prog-filter-machine',
            <>
              <option value="ALL">เครื่อง: ทั้งหมด</option>
              {p.machines.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </>,
          )}
          <TextField
            select
            size="small"
            id="prog-filter-owner"
            value={ownerValue}
            onChange={(e) => p.onFilter('owner', e.target.value)}
            sx={{ minWidth: 150, flex: '1 1 150px' }}
            slotProps={{ ...SELECT_SLOTS, htmlInput: { 'aria-label': 'กรองตามผู้ทำ' } }}
          >
            <option value="ALL">ผู้ทำ: ทั้งหมด</option>
            <option value="unassigned">-- ยังไม่มอบหมาย --</option>
            {p.owners.map((o) => (
              <option key={o} value={o}>
                {o}
              </option>
            ))}
          </TextField>
          {select(
            'status',
            'กรองตามสถานะ',
            'prog-filter-status',
            <>
              <option value="ALL">สถานะ: ทั้งหมด</option>
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </>,
          )}
          {select(
            'stage',
            'กรองตามขั้นที่ค้าง',
            'prog-filter-stage',
            <>
              <option value="ALL">ขั้นที่ค้าง: ทั้งหมด</option>
              {STAGE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </>,
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 xl:flex-nowrap">
          <TextField
            select
            size="small"
            id="prog-page-size"
            value={sizeValue}
            onChange={(e) => p.onPageSize(e.target.value === 'ALL' ? 'all' : parseInt(e.target.value, 10))}
            sx={{ minWidth: 110 }}
            slotProps={{ ...SELECT_SLOTS, htmlInput: { 'aria-label': 'จำนวนแถวต่อหน้า', className: 'font-mono' } }}
          >
            {sizes.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </TextField>
          <Button
            variant="outlined"
            color="error"
            size="small"
            onClick={p.onClear}
            title="ล้างตัวกรองทั้งหมด"
            startIcon={<FilterX size={15} aria-hidden="true" />}
            sx={{ height: 40, whiteSpace: 'nowrap' }}
          >
            ล้างตัวกรอง
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 border-t border-base-300 px-3 py-2">
        <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-base-content/60">
          <Bookmark size={12} aria-hidden="true" />
          มุมมองด่วน:
        </span>
        {SAVED_VIEWS.map((v) => {
          const on = active === v.key;
          return (
            <button
              key={v.key}
              type="button"
              aria-pressed={on}
              onClick={() => p.onSavedView(v.key)}
              className={`btn btn-xs rounded-full ${on ? 'btn-primary' : 'btn-ghost border-base-300'}`}
            >
              {VIEW_ICON[v.key]}
              <span>{v.label}</span>
            </button>
          );
        })}
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-base-300 px-3 py-2">
          <span className="mr-1 text-xs font-medium text-base-content/60">ตัวกรองที่เลือก:</span>
          {chips.map((c) => (
            <Chip
              key={c.key}
              size="small"
              color={c.key === 'status' ? 'warning' : c.key === 'machine' ? 'info' : 'default'}
              variant="outlined"
              label={c.label}
              onDelete={() => p.onFilter(c.key, 'ALL')}
              deleteIcon={
                <span role="button" aria-label={`ลบตัวกรอง ${c.label}`} className="inline-flex">
                  <X size={13} aria-hidden="true" />
                </span>
              }
            />
          ))}
          <button type="button" onClick={p.onClear} className="btn btn-link btn-xs text-error">
            ล้างตัวกรองทั้งหมด
          </button>
        </div>
      ) : null}
    </section>
  );
}
