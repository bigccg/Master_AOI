export interface ProgramOperatorOption {
  name: string;
  count: number;
}

export interface ProgramRow {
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
}

export interface ProgramKpi {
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
}

export interface ProgramsListResponse {
  success: boolean;
  data: ProgramRow[];
  kpi: ProgramKpi;
  owners: string[];
  operators: ProgramOperatorOption[];
  machines: string[];
  total: number;
  page: number;
  pages: number;
  limit: number;
}

export interface ProgramStageMutationResponse {
  success: boolean;
  message?: string;
  program?: ProgramRow;
  kpi?: ProgramKpi;
  audit_id?: number;
  name?: string;
  owners?: string[];
  operators?: ProgramOperatorOption[];
  version?: number;
  conflict?: boolean;
  current?: ProgramRow;
  errors?: string[];
  error?: string;
  status_code?: number;
}

export interface ProgramBulkResponse {
  success: boolean;
  message?: string;
  updated?: number;
  audit_ids?: number[];
  kpi?: ProgramKpi;
  errors?: string[];
  error?: string;
  status_code?: number;
}

export interface ProgramUndoResponse {
  success: boolean;
  message?: string;
  program?: ProgramRow;
  kpi?: ProgramKpi;
  errors?: string[];
  error?: string;
  status_code?: number;
}
