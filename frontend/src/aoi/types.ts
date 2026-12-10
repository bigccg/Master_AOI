// Response shapes of the PHP endpoints, as captured in src/test/fixtures/*.json
// (AOI api/*.php GET responses + this app's api/bootstrap.php). Field names
// are the server's (snake_case from AOI, camelCase from bootstrap = AOI's window.* names).

// ── topology (window.TOPOLOGY, topologyForJs()) ────────────────────────
export type TopologyZone = {
  label: string;
  short: string;
  active: boolean;
  sheets: string[];
};
export type TopologySheet = {
  label: string;
  zone: string;
  prefix: string;
  dot: string;
  active: boolean;
};
export type Topology = {
  defaultZone: string;
  zoneOrder: string[];
  zones: Record<string, TopologyZone>;
  sheets: Record<string, TopologySheet>;
};

// ── api/bootstrap.php ───────────────────────────────────────────────────
export type BootstrapPage = 'board' | 'programs' | 'pm';

type BootstrapCommon = {
  csrfToken: string;
  isAdmin: boolean;
  defectLabels: Record<string, string>;
  otherNoClass: string[];
  perPage: number;
  pmSummary?: PmKpi;
};
export type BoardBootstrap = BootstrapCommon & {
  zone: string;
  sheet: string;
  nextCode: string;
  topology: Topology;
};
export type ProgramStage = { key: string; short: string; label: string; th: string };
export type ProgramStageStatus = { code: string; label: string; icon: string; color: string };
export type OperatorOption = { name: string; count: number };
export type ProgramsBootstrap = BootstrapCommon & {
  programStages: Record<string, ProgramStage>;
  programMachines: string[];
  programStageStatus: Record<string, ProgramStageStatus>;
  programSides: string[];
  programOwners: string[];
  programOperators: OperatorOption[];
};
export type PmBootstrap = BootstrapCommon & {
  topology: Topology;
  pmOperators: OperatorOption[];
};
export type Bootstrap = BoardBootstrap | ProgramsBootstrap | PmBootstrap;

export type ApiEnvelope<T> = { success: true; data: T };

// ── api/sheet_data.php ──────────────────────────────────────────────────
export type ZoneSheetTab = { key: string; label: string; dot: string; count: number };
export type SheetKpi = {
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
};
export type RackShelfRecord = {
  id: number;
  shelf: string;
  code: string;
  product: string;
  status: string;
  pcs_status: string;
};
export type RackShelf = {
  no: number;
  shelf: string;
  occupied: boolean;
  status: string | null;
  data: RackShelfRecord | null;
};
export type RackMagazine = {
  mag: number;
  title: string;
  from: number;
  to: number;
  used: number;
  full: boolean;
  shelves: RackShelf[];
};
export type Rack = {
  mag_count: number;
  is_max: boolean;
  capacity: number;
  used_shelves: number;
  magazines: RackMagazine[];
  next_range: [number, number];
  can_add_mag: boolean;
  add_mag_note: string;
};
export type FreeShelf = { no: number; shelf: string };
export type SheetData = {
  zone: string;
  zone_label: string;
  all_zones: boolean;
  has_sheets: boolean;
  zone_sheets: ZoneSheetTab[];
  sheet: string;
  shelf_prefix: string;
  kpi: SheetKpi;
  zone_counts: Record<string, number> | [];
  tab_counts: Record<string, number>;
  rack: Rack;
  free_shelves: number[];
  // PHP sends [] when empty (json_encode of an empty array)
  free_by_mag: Record<string, FreeShelf[]> | [];
  next_code: string;
  mag_options: { value: string; label: string }[];
  defect_labels: Record<string, string>;
};
export type SheetDataResponse = { success: boolean; data: SheetData; message?: string };

// ── api/boards.php ──────────────────────────────────────────────────────
// One table row, positional (api/boards.php "Transform to table row format"):
// [code, shelf, product, side, board_type, status, pcs_status, mag_slot_text, id, zone]
export type BoardRow = [string, string, string, string, string, string, string, string, string, string];
export type PeriodOption = { value: string; label: string; count: number };
export type BoardsResponse = {
  zone: string;
  sheet: string;
  has_sheets: boolean;
  data: BoardRow[];
  total: number;
  truncated: boolean;
  page: number;
  pages: number;
  period_options: PeriodOption[];
};
// ?matrix=1
export type MatrixRow = {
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
};
export type MatrixGroup = { zone: string; label: string; total: number; data: MatrixRow[] };
export type BoardsMatrixResponse = {
  success: boolean;
  zone: string;
  sheet: string;
  has_sheets: boolean;
  groups: MatrixGroup[];
  data: MatrixRow[];
  total: number;
  defect_labels: Record<string, string>;
  period_options: PeriodOption[];
};

// ── api/get.php ─────────────────────────────────────────────────────────
export type BoardRecord = {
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
};
export type GetBoardResponse = { success: boolean; data?: BoardRecord; message?: string };

// ── api/programs.php ────────────────────────────────────────────────────
export type ProgramRow = {
  id: number;
  product_model: string;
  side: string;
  family_key: string;
  machine_type: string;
  stage_1: number;
  stage_1_by: string;
  stage_1_at: string;
  stage_2: number;
  stage_2_by: string;
  stage_2_at: string;
  stage_3: number;
  stage_3_by: string;
  stage_3_at: string;
  stage_4: number;
  stage_4_by: string;
  stage_4_at: string;
  master_d: number;
  master_gd: number;
  master_d_shelves: string;
  master_gd_shelves: string;
  has_master_defect: boolean;
  owner: string;
  shelf: string;
  program_ok: string;
  wait_reason: string;
  note: string;
  version: number;
  created_at: string;
  updated_at: string;
  updated_rel: string;
  is_complete: boolean;
  overdue_days: number;
};
export type ProgramsKpi = {
  total: number;
  complete: number;
  pct_complete: number;
  wait_master: number;
  queued: number;
  overdue: number;
  omron: number;
  yamaha: number;
  tri: number;
  unlinked: number;
};
export type ProgramsResponse = {
  success: boolean;
  kpi: ProgramsKpi;
  machines: string[];
  owners: string[];
  operators: OperatorOption[];
  data: ProgramRow[];
  total: number;
  page: number;
  pages: number;
  limit: number;
};

// ── api/admin_auth.php ──────────────────────────────────────────────────
export type AdminAuthStatus = { success: boolean; is_admin: boolean; configured: boolean; csrf: string };
export type AdminAuthResult = {
  success: boolean;
  is_admin: boolean;
  message?: string;
  error?: string;
  locked?: number;
  csrf?: string;
};

// ── write endpoints (save / delete / magazine / program_* / topology / backup) ─
// AOI answers errors as JSON with one of these fields; callers show them verbatim.
export type WriteResult = {
  success: boolean;
  message?: string;
  error?: string;
  errors?: string[];
  field_errors?: Record<string, string>;
  [key: string]: unknown;
};

// ── AOI Preventive Maintenance (api/pm*.php) ────────────────────────────
export type PmStatus = 'overdue' | 'due_this_month' | 'due_soon' | 'normal';

export type PmKpi = {
  total: number;
  overdue: number;
  due_this_month: number;
  due_soon: number;
  normal: number;
  action_needed: number;
};

export type PmDueMonthOption = {
  value: string; // YYYY-MM
  label: string; // MM/YY
  count: number;
};

export type PmRow = {
  board_id: number;
  code: string;
  product: string;
  zone: string;
  zone_label: string;
  sheet: string;
  shelf: string;
  shelf_no: number;
  side: string;
  board_type: string;
  status: string;
  pcs_status: string;
  created_at: string;
  base_ym: string;
  base_display: string;
  last_pm_at: string | null;
  last_pm_by: string | null;
  last_pm_note: string | null;
  pm_count: number;
  next_due_ym: string;
  next_due_display: string;
  pm_status: PmStatus;
  urgency_rank: number;
  days_until_due: number;
  days_overdue: number;
  warn_start_date: string;
  due_start_date: string;
  export_enabled: boolean;
};

export type PmListResponse = {
  success: boolean;
  today: string;
  zone: string;
  kpi: PmKpi;
  due_months: PmDueMonthOption[];
  data: PmRow[];
  total: number;
  page: number;
  pages: number;
};

export type PmLog = {
  id: number;
  board_id: number;
  board_code: string;
  product: string;
  due_ym: string;
  due_display: string;
  next_due_ym: string;
  next_due_display: string;
  completed_by: string;
  note: string | null;
  completed_at: string;
  is_latest: boolean;
};

export type PmHistoryResponse = {
  success: boolean;
  board: PmRow;
  logs: PmLog[];
  errors?: string[];
};

export type PmCompleteResponse = WriteResult & {
  log?: PmLog;
  row?: PmRow;
  pm_summary?: PmKpi;
};

export type PmDeleteResponse = WriteResult & {
  board_id?: number;
  row?: PmRow;
  pm_summary?: PmKpi;
};

export type PmExportDocument = {
  generated_at: string;
  board: {
    board_id: number;
    code: string;
    product: string;
    zone: string;
    zone_label: string;
    sheet: string;
    shelf: string;
    side: string;
    board_type: string;
    status: string;
    pcs_status: string;
    created_at: string;
  };
  pm: {
    cycle_ym: string;
    cycle_display: string;
    pm_status: PmStatus;
    days_until_due: number;
    days_overdue: number;
    last_pm_at: string | null;
    last_pm_by: string | null;
    pm_count: number;
  };
  signoff_fields: string[];
};

export type PmExportResponse = WriteResult & {
  template_pending?: boolean;
  document?: PmExportDocument;
};
