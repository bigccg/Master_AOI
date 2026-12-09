// Query state of the Programs page, after AOI assets/js/components/programs/
// state.js (initProgState, syncProgUrl), api.js (buildProgApiUrl) and
// command-bar.js (saved views, active filter chips). Pure functions only.
import type { Params } from '@/aoi/api/client';

export type ProgFilterKey = 'machine' | 'owner' | 'status' | 'stage';
export type PageSize = number | 'all';
export type ProgQuery = {
  search: string;
  machine: string;
  owner: string;
  status: string;
  stage: string;
  page: number; // 1-based
  pageSize: PageSize;
};

export const DEFAULT_PAGE_SIZE = 50;
export const PAGE_SIZE_OPTIONS: { value: string; label: string }[] = [
  { value: '10', label: '10 แถว' },
  { value: '50', label: '50 แถว' },
  { value: '100', label: '100 แถว' },
  { value: '500', label: '500 แถว' },
  { value: 'ALL', label: 'ทั้งหมด' },
];

export const STATUS_OPTIONS: { value: string; label: string; chip: string }[] = [
  { value: 'complete', label: 'เสร็จสมบูรณ์ / Complete', chip: 'เสร็จสมบูรณ์' },
  { value: 'wait_master', label: 'รอ Master / Wait Master', chip: 'รอ Master' },
  { value: 'queued', label: 'รอทำโปรแกรม / Queued', chip: 'รอทำโปรแกรม' },
  { value: 'overdue', label: 'ค้างนาน > 14 วัน / Overdue', chip: 'ค้างนาน > 14 วัน' },
];

export const STAGE_OPTIONS: { value: string; label: string }[] = [
  { value: '1', label: 'ค้างขั้น 1: Capture P/D' },
  { value: '2', label: 'ค้างขั้น 2: Make Good/Sheet' },
  { value: '3', label: 'ค้างขั้น 3: Master G+D' },
  { value: '4', label: 'ค้างขั้น 4: Run Test' },
];

export const EMPTY_FILTERS = { search: '', machine: 'ALL', owner: 'ALL', status: 'ALL', stage: 'ALL' } as const;

// initProgState(): ?q (or legacy ?search), filters, ?page, ?limit; ?sort / ?dir are ignored
// (column sorting was removed: always newest update first).
export function queryFromSearch(search: string): ProgQuery {
  const p = new URLSearchParams(search);
  const rawLimit = p.get('limit') || String(DEFAULT_PAGE_SIZE);
  const page = parseInt(p.get('page') || '1', 10);
  return {
    search: p.get('q') || p.get('search') || '',
    machine: p.get('machine') || 'ALL',
    owner: p.get('owner') || 'ALL',
    status: p.get('status') || 'ALL',
    stage: p.get('stage') || 'ALL',
    page: Number.isFinite(page) ? Math.max(1, page) : 1,
    pageSize: rawLimit.toLowerCase() === 'all' ? 'all' : parseInt(rawLimit, 10) || DEFAULT_PAGE_SIZE,
  };
}

// The filters as query params (export link, API): only those not ALL / empty.
export function filterParams(q: ProgQuery): Params {
  const out: Params = {};
  if (q.search) out.q = q.search;
  if (q.machine !== 'ALL') out.machine = q.machine;
  if (q.owner !== 'ALL') out.owner = q.owner;
  if (q.status !== 'ALL') out.status = q.status;
  if (q.stage !== 'ALL') out.stage = q.stage;
  return out;
}

// buildProgApiUrl(): filters, sort=updated_at, dir=desc, limit ('all' | n), offset (not with all)
export function apiParams(q: ProgQuery): Params {
  const isAll = q.pageSize === 'all';
  return {
    ...filterParams(q),
    sort: 'updated_at',
    dir: 'desc',
    limit: isAll ? 'all' : String(q.pageSize),
    ...(isAll ? {} : { offset: String((q.page - 1) * (q.pageSize as number)) }),
  };
}

// syncProgUrl(): the browser URL with this state; other params are kept,
// legacy select / search / sort / dir are dropped.
export function searchWithQuery(current: string, q: ProgQuery): string {
  const p = new URLSearchParams(current);
  for (const k of ['select', 'search', 'sort', 'dir', 'q', 'machine', 'owner', 'status', 'stage', 'page', 'limit']) p.delete(k);
  for (const [k, v] of Object.entries(filterParams(q))) p.set(k, String(v));
  if (q.page > 1) p.set('page', String(q.page));
  if (q.pageSize !== DEFAULT_PAGE_SIZE) p.set('limit', String(q.pageSize));
  const s = p.toString();
  return s ? `?${s}` : '';
}

export const hasFilter = (q: ProgQuery): boolean =>
  q.search !== '' || q.machine !== 'ALL' || q.owner !== 'ALL' || q.status !== 'ALL' || q.stage !== 'ALL';

// ── saved views (command-bar.js applySavedView / syncSavedViewsPillState) ─
export type SavedView = 'all' | 'overdue' | 'unassigned' | 'complete';
export const SAVED_VIEWS: { key: SavedView; label: string }[] = [
  { key: 'all', label: 'ทั้งหมด' },
  { key: 'overdue', label: 'ค้างนาน > 14 วัน' },
  { key: 'unassigned', label: 'ยังไม่มอบหมาย' },
  { key: 'complete', label: 'เสร็จสมบูรณ์' },
];

export function activeSavedView(q: ProgQuery): SavedView | '' {
  if (q.machine !== 'ALL' || q.stage !== 'ALL') return '';
  if (q.status === 'ALL' && q.owner === 'ALL') return 'all';
  if (q.status === 'overdue' && q.owner === 'ALL') return 'overdue';
  if (q.owner === 'unassigned' && q.status === 'ALL') return 'unassigned';
  if (q.status === 'complete' && q.owner === 'ALL') return 'complete';
  return '';
}

export function applySavedView(q: ProgQuery, view: SavedView): ProgQuery {
  const next = { ...q, page: 1 };
  if (view === 'all') return { ...next, status: 'ALL', owner: 'ALL', machine: 'ALL', stage: 'ALL' };
  if (view === 'overdue') return { ...next, status: 'overdue', owner: 'ALL' };
  if (view === 'unassigned') return { ...next, owner: 'unassigned', status: 'ALL' };
  return { ...next, status: 'complete', owner: 'ALL' };
}

// ── active filter chips (renderProgActiveChips) ─────────────────────────
export function activeChips(q: ProgQuery): { key: ProgFilterKey; label: string }[] {
  const chips: { key: ProgFilterKey; label: string }[] = [];
  if (q.machine !== 'ALL') chips.push({ key: 'machine', label: `เครื่อง: ${q.machine}` });
  if (q.owner !== 'ALL') chips.push({ key: 'owner', label: `ผู้ทำ: ${q.owner === 'unassigned' ? 'ยังไม่มอบหมาย' : q.owner}` });
  if (q.status !== 'ALL') {
    const s = STATUS_OPTIONS.find((o) => o.value === q.status);
    chips.push({ key: 'status', label: `สถานะ: ${s ? s.chip : q.status}` });
  }
  if (q.stage !== 'ALL') chips.push({ key: 'stage', label: `ค้างขั้น ${q.stage}` });
  return chips;
}
