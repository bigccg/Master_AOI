// Master Board state shape and the pure helpers around it, after AOI:
//  - core/state.js   zone, sheet, filters, paging
//  - main.js / core/events.js  state read from the URL
//  - core/utils.js   buildApiUrl() (api/boards.php query) and syncBrowserUrl()
//                    (zone, sheet, q, shelf, period, board_type, status, other
//                    written to the URL; other params kept)
import type { Params } from '@/aoi/api/client';
import type { BoardBootstrap, BoardRow, BoardsResponse, MatrixRow } from '@/aoi/types';
import { normalizeZone, resolveSheetInZone } from './topology';

export type PageSize = number | 'all';

export type Filters = {
  search: string;
  shelf: string;
  period: string;
  board_type: string;
  status: string;
  other: string;
};
export type FilterKey = Exclude<keyof Filters, 'search'>;

export type BoardState = Filters & { zone: string; sheet: string; page: number; pageSize: PageSize };

export type LoadStatus = 'loading' | 'error' | 'ready';
export type TableView = { status: LoadStatus; rows: BoardRow[]; total: number };
export type MatrixView = { status: LoadStatus; rows: MatrixRow[]; total: number };

export const NO_FILTERS: Filters = {
  search: '',
  shelf: 'ALL',
  period: 'ALL',
  board_type: 'ALL',
  status: 'ALL',
  other: 'ALL',
};

// main.js: state from the URL, validated against the topology; then the bootstrap's zone / sheet.
export function readUrlState(search: string, boot: Pick<BoardBootstrap, 'zone' | 'sheet' | 'topology'>) {
  const q = new URLSearchParams(search);
  const t = boot.topology;
  const zone = normalizeZone(t, q.get('zone') || boot.zone || t.defaultZone);
  return {
    zone,
    sheet: resolveSheetInZone(t, zone, q.get('sheet') || boot.sheet || 'ALL'),
    search: q.get('q') || '',
    shelf: q.get('shelf') || 'ALL',
    period: q.get('period') || 'ALL',
    board_type: q.get('board_type') || 'ALL',
    status: q.get('status') || 'ALL',
    other: q.get('other') || 'ALL',
  };
}

// core/utils.js syncBrowserUrl(), but the address bar shows the page only: zone, sheet and every filter stay
// in the page state, never in the URL. A link that arrives with them is read once (readUrlState), then they are
// removed; other params are kept. (state is unused on purpose: the URL no longer depends on it.)
const STATE_KEYS = ['zone', 'sheet', 'q', 'shelf', 'period', 'board_type', 'status', 'other'];
export function browserSearch(current: string, _s?: BoardState): string {
  const q = new URLSearchParams(current);
  STATE_KEYS.forEach((k) => q.delete(k));
  const str = q.toString();
  return str ? `?${str}` : '';
}

// The filter part of buildApiUrl() / buildMatrixApiUrl(), in AOI's order.
function filterParams(s: BoardState): Params {
  const p: Params = { zone: s.zone, sheet: s.sheet };
  if (s.search) p.search = s.search;
  if (s.shelf && s.shelf !== 'ALL') p.shelf = s.shelf;
  if (s.period && s.period !== 'ALL') p.period = s.period;
  if (s.board_type && s.board_type !== 'ALL') p.board_type = s.board_type;
  if (s.status && s.status !== 'ALL') p.status = s.status;
  if (s.other && s.other !== 'ALL') p.other = s.other;
  return p;
}

// core/utils.js buildApiUrl(): api/boards.php query of the data table
export function boardsParams(s: BoardState): Params {
  const p = filterParams(s);
  const all = s.pageSize === 'all';
  p.limit = all ? 'all' : String(s.pageSize);
  if (!all) p.offset = String((s.page - 1) * (s.pageSize as number));
  return p;
}

// defect-matrix.js buildMatrixApiUrl() without matrix=1 (getBoardsMatrix adds it)
export const matrixParams = (s: BoardState): Params => filterParams(s);

// Identity of a request: an answer is only applied while the state still asks for it.
export const boardsKey = (s: BoardState): string => JSON.stringify(boardsParams(s));
export const matrixKey = (s: BoardState): string => JSON.stringify(matrixParams(s));
export const sheetKey = (s: BoardState): string => `${s.zone}\n${s.sheet}`;

// data-table/table.js hasActiveFilters()
export const hasActiveFilters = (s: Filters): boolean =>
  Boolean(
    s.search ||
      (s.shelf && s.shelf !== 'ALL') ||
      (s.board_type && s.board_type !== 'ALL') ||
      (s.status && s.status !== 'ALL') ||
      (s.other && s.other !== 'ALL'),
  );

// loader.js: "Adjust page if current page exceeded" -> the page to go to, or null
export function clampedPage(s: BoardState, total: number): number | null {
  if (s.pageSize === 'all' || total <= 0) return null;
  const last = Math.ceil(total / s.pageSize);
  return s.page > last ? last : null;
}

export const validBoards = (json: BoardsResponse | null | undefined): json is BoardsResponse =>
  !!json && Array.isArray(json.data) && Number.isFinite(Number(json.total));

export const rowKey = (r: BoardRow): string => String(r[8]);

// ── MUI DataGrid (server-side paging) ↔ AOI paging ──
// The grid counts pages from 0, AOI from 1. The MIT DataGrid refuses a
// pageSize above 100 (AOI offers 500), so 500 and ALL are handed to it as -1
// ("every row it was given"): the rows are one server page either way, and
// the query sent to api/boards.php (limit / offset, boardsParams) is unchanged.
export const GRID_MAX_PAGE_SIZE = 100;
export type GridPaging = { page: number; pageSize: number };

export function toGridPaging(page: number, pageSize: PageSize): GridPaging {
  const size = pageSize === 'all' || pageSize > GRID_MAX_PAGE_SIZE ? -1 : pageSize;
  return { page: Math.max(0, page - 1), pageSize: size };
}

// the AOI page (1-based) a grid page index stands for
export const fromGridPage = (gridPage: number): number => gridPage + 1;

// "Showing <from> to <to> of <total> results" (pagination.js), or null when no footer is shown
export function pageRange(page: number, pageSize: PageSize, total: number): { from: number; to: number; pages: number } | null {
  if (pageSize === 'all' || total <= 0) return null;
  return {
    from: (page - 1) * pageSize + 1,
    to: Math.min(page * pageSize, total),
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
