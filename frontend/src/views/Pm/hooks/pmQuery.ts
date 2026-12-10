import type { Params } from '@/aoi/api/client';
import type { PmStatus } from '@/aoi/types';

export type PmStatusFilter = 'ALL' | 'ACTION_NEEDED' | PmStatus;
export type PmSortKey = 'urgency' | 'next_due' | 'code' | 'product' | 'shelf' | 'last_pm';
export type PmSortDir = 'asc' | 'desc';
export type PmPageSize = 25 | 50 | 100 | 'all';

export type PmQuery = {
  search: string;
  zone: string;
  status: PmStatusFilter;
  dueMonth: string;
  sort: PmSortKey;
  dir: PmSortDir;
  page: number;
  pageSize: PmPageSize;
};

export const DEFAULT_PM_QUERY: PmQuery = {
  search: '',
  zone: 'ALL',
  status: 'ALL',
  dueMonth: 'ALL',
  sort: 'urgency',
  dir: 'asc',
  page: 1,
  pageSize: 50,
};

export const PM_STATUS_OPTIONS: Array<{ value: PmStatusFilter; label: string }> = [
  { value: 'ALL', label: 'ทุกสถานะ PM / All Status' },
  { value: 'ACTION_NEEDED', label: 'ต้องทำ / ใกล้ถึงรอบ (≤ 7 วัน)' },
  { value: 'overdue', label: 'เลยกำหนด / Overdue' },
  { value: 'due_this_month', label: 'ถึงรอบเดือนนี้ / Due This Month' },
  { value: 'due_soon', label: 'ใกล้ถึงรอบ ≤ 7 วัน / Due Soon' },
  { value: 'normal', label: 'ปกติ / Normal' },
];

export const PM_SORT_OPTIONS: Array<{ value: PmSortKey; label: string }> = [
  { value: 'urgency', label: 'เรียงตามความเร่งด่วน' },
  { value: 'next_due', label: 'เรียงตาม Next Due' },
  { value: 'product', label: 'เรียงตามชื่อ Product' },
  { value: 'code', label: 'เรียงตาม Number Code' },
  { value: 'shelf', label: 'เรียงตาม Shelf' },
  { value: 'last_pm', label: 'เรียงตาม PM ล่าสุด' },
];

export const PM_PAGE_SIZE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: '25', label: '25 แถว' },
  { value: '50', label: '50 แถว' },
  { value: '100', label: '100 แถว' },
  { value: 'ALL', label: 'ทั้งหมด / All' },
];

const VALID_STATUS = new Set<string>(['ALL', 'ACTION_NEEDED', 'overdue', 'due_this_month', 'due_soon', 'normal']);
const VALID_SORT = new Set<string>(['urgency', 'next_due', 'code', 'product', 'shelf', 'last_pm']);

export function queryFromSearch(searchStr: string): PmQuery {
  const sp = new URLSearchParams(searchStr);
  const statusRaw = sp.get('status') ?? 'ALL';
  const sortRaw = sp.get('sort') ?? 'urgency';
  const dirRaw = (sp.get('dir') ?? 'asc').toLowerCase();
  const limitRaw = (sp.get('limit') ?? '50').toLowerCase();
  const pageRaw = Number.parseInt(sp.get('page') ?? '1', 10);
  const dueRaw = sp.get('due_month') ?? 'ALL';

  let pageSize: PmPageSize = 50;
  if (limitRaw === 'all') pageSize = 'all';
  else if (limitRaw === '25') pageSize = 25;
  else if (limitRaw === '100') pageSize = 100;

  return {
    search: (sp.get('q') ?? '').trim(),
    zone: (sp.get('zone') ?? 'ALL').trim() || 'ALL',
    status: (VALID_STATUS.has(statusRaw) ? statusRaw : 'ALL') as PmStatusFilter,
    dueMonth: /^\d{4}-(0[1-9]|1[0-2])$/.test(dueRaw) ? dueRaw : 'ALL',
    sort: (VALID_SORT.has(sortRaw) ? sortRaw : 'urgency') as PmSortKey,
    dir: dirRaw === 'desc' ? 'desc' : 'asc',
    page: Number.isFinite(pageRaw) && pageRaw >= 1 ? pageRaw : 1,
    pageSize,
  };
}

export function searchWithQuery(q: PmQuery): string {
  const sp = new URLSearchParams();
  if (q.search) sp.set('q', q.search);
  if (q.zone !== 'ALL') sp.set('zone', q.zone);
  if (q.status !== 'ALL') sp.set('status', q.status);
  if (q.dueMonth !== 'ALL') sp.set('due_month', q.dueMonth);
  if (q.sort !== 'urgency') sp.set('sort', q.sort);
  if (q.dir !== 'asc') sp.set('dir', q.dir);
  if (q.page > 1) sp.set('page', String(q.page));
  if (q.pageSize !== 50) sp.set('limit', String(q.pageSize));
  const out = sp.toString();
  return out ? `?${out}` : '';
}

export function apiParams(q: PmQuery): Params {
  return {
    q: q.search || undefined,
    zone: q.zone,
    status: q.status,
    due_month: q.dueMonth,
    sort: q.sort,
    dir: q.dir,
    page: q.pageSize === 'all' ? 1 : q.page,
    limit: q.pageSize,
  };
}

export function hasActiveFilter(q: PmQuery): boolean {
  return Boolean(q.search || q.zone !== 'ALL' || q.status !== 'ALL' || q.dueMonth !== 'ALL');
}

export function addMonthsYm(ym: string, delta: number): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym);
  if (!m) return ym;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const idx = year * 12 + (month - 1) + delta;
  const newY = Math.floor(idx / 12);
  const newM = (idx % 12) + 1;
  return `${String(newY).padStart(4, '0')}-${String(newM).padStart(2, '0')}`;
}

export function formatDisplayYm(ym: string): string {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(ym);
  if (!m) return ym;
  return `${m[2]}/${m[1].slice(2)}`;
}

/** Mirrors backend pmComputeNextDueAfterComplete() for accurate modal preview. */
export function computePreviewNextDue(currentDueYm: string, todayYmd: string): string {
  const todayYm = todayYmd.slice(0, 7);
  let next = addMonthsYm(currentDueYm, 3);
  let guard = 0;
  while (todayYm && next <= todayYm && guard < 120) {
    next = addMonthsYm(next, 3);
    guard += 1;
  }
  return next;
}

export function formatThaiDate(ymd: string | null | undefined): string {
  if (!ymd) return '-';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd);
  if (!m) return ymd;
  return `${m[3]}/${m[2]}/${m[1]}`;
}
