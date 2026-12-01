import type { SheetMeta, ZoneMeta } from './topology';

/**
 * 10-element tuple returned per row by GET /api/boards.php:
 * [code, shelf, product, side, board_type, status, pcs_status, mag_slot_text, id, zone]
 */
export type BoardTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
];

export interface BoardRecord {
  id: number;
  zone: string;
  sheet: string;
  code: string;
  shelf: string;
  shelf_no: number;
  product: string;
  side: string;
  board_type: string;
  status: string;
  pcs_status: string;
  defects: string;
  created_at: string;
}

export interface PeriodOption {
  value: string;
  label: string;
  count: number;
}

export interface BoardsListResponse {
  zone: string;
  sheet: string;
  has_sheets: boolean;
  data: BoardTuple[];
  total: number;
  truncated: boolean;
  page: number;
  pages: number;
  period_options: PeriodOption[];
}

export interface MatrixRow {
  id: number;
  zone: string;
  sheet: string;
  code: string;
  shelf: string;
  shelf_no: number;
  product: string;
  status: string;
  defects: number[];
  other: boolean;
  other_text: string;
}

export interface MatrixGroup {
  zone: string;
  label: string;
  total: number;
  data: MatrixRow[];
}

export interface MatrixResponse {
  success: boolean;
  zone: string;
  sheet: string;
  has_sheets: boolean;
  groups: MatrixGroup[];
  data: MatrixRow[];
  total: number;
  defect_labels: Record<string, string>;
  period_options: PeriodOption[];
}

export interface ZoneSheetTab {
  key: string;
  label: string;
  dot: string;
  count: number;
}

export interface SheetKpi {
  total: number;
  g: number;
  d: number;
  gd: number;
  pct_g: number;
  capacity: number;
  used: number;
  util: number;
  max_shelf: number;
  shelf_range: string;
}

export interface RackSlotData {
  id: number;
  shelf: string;
  code: string;
  product: string;
  status: string;
  pcs_status: string;
}

export interface RackShelfSlot {
  no: number;
  shelf: string;
  occupied: boolean;
  status: string | null;
  data: RackSlotData | null;
}

export interface RackMagazine {
  mag: number;
  title: string;
  from: number;
  to: number;
  used: number;
  full: boolean;
  shelves: RackShelfSlot[];
}

export interface FreeShelfItem {
  no: number;
  shelf: string;
}

export interface SheetDataPayload {
  zone: string;
  zone_label: string;
  all_zones: boolean;
  has_sheets: boolean;
  zone_sheets: ZoneSheetTab[];
  sheet: string;
  shelf_prefix: string;
  kpi: SheetKpi;
  tab_counts: Record<string, number>;
  zone_counts: Record<string, number>;
  rack: {
    mag_count: number;
    is_max: boolean;
    capacity: number;
    used_shelves: number;
    magazines: RackMagazine[];
    next_range: [number, number];
    can_add_mag: boolean;
    add_mag_note: string;
  };
  free_shelves: number[];
  free_by_mag: Record<string, FreeShelfItem[]>;
  next_code: string;
  mag_options: Array<{ value: string; label: string }>;
  defect_labels: Record<string, string>;
}

export interface SheetDataResponse {
  success: boolean;
  data: SheetDataPayload;
}

export interface BoardSaveResponse {
  success: boolean;
  message?: string;
  id?: number;
  code?: string;
  shelf?: string;
  sheet?: string;
  zone?: string;
  errors?: string[];
}

export interface ExportPreviewResponse {
  success: boolean;
  total_boards: number;
  matrix_rows: number;
  cnt_g: number;
  cnt_d: number;
  cnt_gd: number;
  cnt_bare: number;
  cnt_bad_mark: number;
  years: Record<string, number>;
  months: Record<string, number>;
  zone_counts: Record<string, number>;
  sheet_counts: Record<string, number>;
  zones_meta: Record<string, ZoneMeta>;
  sheets_meta: Record<string, SheetMeta>;
  summary_text: string;
}
