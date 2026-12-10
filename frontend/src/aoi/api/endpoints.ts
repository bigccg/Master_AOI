// One function per PHP endpoint the views call (AOI's api/*.php without the
// Excel import_* ones, plus this app's api/bootstrap.php and api/export.php).
// Request fields follow the AOI JS that calls each endpoint; responses are
// returned as the server sends them (see client.ts).
// Data line (aoi/dataLine.tsx): the board endpoints take the page's line as
// their last argument and send line=spi only on SPI (lineQuery), so the
// Master Board's requests are unchanged. The Zone & Shelf manager is line-aware
// too; export (Task 5) and backup (AOI data only) are not.
// Not wrapped: api/program_save.php — AOI only keeps it to refuse program
// creation (always 403 PROGRAM_CREATE_FORBIDDEN_ERROR); no AOI JS calls it.
import { apiGet, apiPost, apiUrl, setCsrfToken, type GetOptions, type Params } from './client';
import { lineQuery, type DataLine } from '../dataLine';
import type {
  AdminAuthResult,
  AdminAuthStatus,
  ApiEnvelope,
  BoardBootstrap,
  BoardsMatrixResponse,
  BoardsResponse,
  BootstrapPage,
  GetBoardResponse,
  PmBootstrap,
  PmCompleteResponse,
  PmDeleteResponse,
  PmExportResponse,
  PmHistoryResponse,
  PmListResponse,
  ProgramsBootstrap,
  ProgramsResponse,
  SheetDataResponse,
  WriteResult,
} from '../types';

type Body = Record<string, unknown> | FormData;

// ── bootstrap (window.* of AOI's index.php / programs.php) ─────────────
// "page" selects the view here; the browser's ?page= (table paging in AOI)
// is never forwarded — only these explicit values are sent.
export function getBootstrap(page: 'board', zone?: string, sheet?: string, line?: DataLine): Promise<ApiEnvelope<BoardBootstrap>>;
export function getBootstrap(page: 'programs'): Promise<ApiEnvelope<ProgramsBootstrap>>;
export function getBootstrap(page: 'pm'): Promise<ApiEnvelope<PmBootstrap>>;
export function getBootstrap(
  page: BootstrapPage,
  zone?: string,
  sheet?: string,
  line?: DataLine,
): Promise<ApiEnvelope<BoardBootstrap | ProgramsBootstrap | PmBootstrap>>;
export function getBootstrap(page: BootstrapPage, zone?: string, sheet?: string, line: DataLine = 'aoi') {
  const params: Params = { page };
  if (page === 'board') {
    if (zone) params.zone = zone;
    if (sheet) params.sheet = sheet;
    Object.assign(params, lineQuery(line));
  }
  return apiGet('api/bootstrap.php', params);
}

// ── Master Board ────────────────────────────────────────────────────────
// sheet-data.js / live-sync.js: ?zone=&sheet=[&period=]
export const getSheetData = (
  params: { zone: string; sheet: string; period?: string },
  opts?: GetOptions,
  line: DataLine = 'aoi',
) => apiGet<SheetDataResponse>('api/sheet_data.php', { ...params, ...lineQuery(line) }, opts);

// data-table/loader.js (core/utils.js buildApiUrl): zone, sheet, search, shelf,
// period, board_type, status, other, sort, dir, limit ('all' | n), offset
export const getBoards = (params: Params, opts?: GetOptions, line: DataLine = 'aoi') =>
  apiGet<BoardsResponse>('api/boards.php', { ...params, ...lineQuery(line) }, opts);

// defect-matrix.js: same filters plus matrix=1
export const getBoardsMatrix = (params: Params, opts?: GetOptions, line: DataLine = 'aoi') =>
  apiGet<BoardsMatrixResponse>('api/boards.php', { ...params, matrix: 1, ...lineQuery(line) }, opts);

// board-modal/modal.js: ?id=&zone=&sheet=
export const getBoard = (id: number | string, zone: string, sheet: string, line: DataLine = 'aoi') =>
  apiGet<GetBoardResponse>('api/get.php', { id, zone, sheet, ...lineQuery(line) });

// board-modal/form-submit.js (FormData of the board form)
export const saveBoard = (body: Body, line: DataLine = 'aoi') => apiPost<WriteResult>('api/save.php', body, lineQuery(line));

// popups/delete-confirm.js: { id, csrf }
export const deleteBoard = (id: number, line: DataLine = 'aoi') => apiPost<WriteResult>('api/delete.php', { id }, lineQuery(line));

// rack-map.js: { csrf, zone, sheet, magazines }
export const addMagazine = (body: Body, line: DataLine = 'aoi') =>
  apiPost<WriteResult>('api/magazine.php', body, lineQuery(line));

// export-station.js / index.php?export=1 -> api/export.php (a file download, so a URL)
export const exportUrl = (params: Params) => apiUrl('api/export.php', params);

// ── Programs ────────────────────────────────────────────────────────────
// programs/api.js buildProgApiUrl: q, machine, owner, status, stage, page, limit, sort, dir
export const getPrograms = (params: Params, opts?: GetOptions) => apiGet<ProgramsResponse>('api/programs.php', params, opts);

// app-header.php "ส่งออก / Export" on the Programs page, with the active
// filters as programs/state.js syncProgUrl() sets #prog-export-btn
export const programsExportUrl = (filters: Params = {}) => apiUrl('api/programs.php', { ...filters, export: 1 });

// programs/api.js: stage / operator / note updates (never creates rows)
export const postProgramStage = (body: Body) => apiPost<WriteResult>('api/program_stage.php', body);

export const postProgramBulk = (body: Body) => apiPost<WriteResult>('api/program_bulk.php', body);

export const postProgramUndo = (body: Body) => apiPost<WriteResult>('api/program_undo.php', body);

// ── Administrator session (admin-auth.js) ───────────────────────────────
// Each answer carries a fresh token: it becomes the page token (updatePageCsrfTokens).
const keepCsrf = <T extends { csrf?: string }>(res: T): T => {
  if (res && typeof res.csrf === 'string' && res.csrf) setCsrfToken(res.csrf);
  return res;
};

export const getAdminAuthStatus = () => apiGet<AdminAuthStatus>('api/admin_auth.php').then(keepCsrf);

export const adminLogin = (password: string) =>
  apiPost<AdminAuthResult>('api/admin_auth.php', { action: 'login', password }).then(keepCsrf);

export const adminLogout = () => apiPost<AdminAuthResult>('api/admin_auth.php', { action: 'logout' }).then(keepCsrf);

// Defect Matrix ticks (api/defects.php): { id, code, on } toggles one defect code,
// { id, other, other_text } sets or removes Other + its remark
export const postDefects = (body: Body, line: DataLine = 'aoi') => apiPost<WriteResult>('api/defects.php', body, lineQuery(line));

// ── Zone & Shelf manager (administrators; topology-manager.js, sheet-tabs.js) ─
// The page's data line goes in the query (line=spi on Master SPI): zones / shelves of that line.
export const getTopologyManager = (line: DataLine = 'aoi') => apiGet<WriteResult>('api/topology.php', lineQuery(line));

// action: zone_create | zone_update | zone_delete | sheet_create | sheet_update | sheet_delete | sheet_reorder
export const postTopology = (action: string, fields: Record<string, unknown> = {}, line: DataLine = 'aoi') =>
  apiPost<WriteResult>('api/topology.php', { ...fields, action }, lineQuery(line));

// ── Backup manager (administrators; backup-manager.js) ──────────────────
export const getBackupList = () => apiGet<WriteResult>('api/backup.php', { mode: 'list' });

export const getBackupDiff = (id: number | string) => apiGet<WriteResult>('api/backup.php', { mode: 'diff', id });

export const backupDownloadUrl = (id: number | string) => apiUrl('api/backup.php', { mode: 'download', id });

// action: create | update_settings | restore | delete (JSON)
export const postBackup = (action: string, fields: Record<string, unknown> = {}) =>
  apiPost<WriteResult>('api/backup.php', { ...fields, action });

// action=upload with the backup_file in a FormData
export const uploadBackup = (form: FormData) => apiPost<WriteResult>('api/backup.php', form);

// ── AOI Preventive Maintenance (PM) ─────────────────────────────────────
export const getPmList = (params: Params, opts?: GetOptions) => apiGet<PmListResponse>('api/pm.php', params, opts);

export const getPmHistory = (boardId: number, opts?: GetOptions) =>
  apiGet<PmHistoryResponse>('api/pm_history.php', { board_id: boardId }, opts);

export const postPmComplete = (body: { board_id: number; completed_by: string; note?: string; allow_early?: boolean }) =>
  apiPost<PmCompleteResponse>('api/pm_complete.php', body);

export const postPmDelete = (logId: number) => apiPost<PmDeleteResponse>('api/pm_delete.php', { log_id: logId });

export const getPmExport = (boardId: number) =>
  apiGet<PmExportResponse>('api/pm_export.php', { board_id: boardId, format: 'json' });

export const pmBoardExportUrl = (boardId: number): string =>
  apiUrl('api/pm_export.php', { board_id: boardId, format: 'xlsx' });

export const pmBulkExportUrl = (
  scope: 'all' | 'action_needed' | 'filtered',
  params: Params = {},
): string => apiUrl('api/pm_export.php', { mode: 'bulk', scope, ...params });
