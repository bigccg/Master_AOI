export type SnapshotType = 'monthly_auto' | 'manual' | 'pre_restore' | string;

export interface BackupSnapshotMeta {
  id: number;
  snapshot_uid: string;
  snapshot_type: SnapshotType;
  type_label?: string;
  period_ym: string;
  title: string;
  board_count: number;
  program_count: number;
  zone_count: number;
  sheet_count: number;
  last_number_code: string;
  checksum: string;
  created_by: string;
  created_at: string;
  created_rel?: string;
}

export interface BackupSettings {
  id: number;
  retention_months: number;
  auto_monthly_enabled: boolean | number;
  last_auto_check_ym: string;
  updated_at: string;
}

export interface BackupSummary {
  board_count: number;
  program_count: number;
  zone_count: number;
  sheet_count: number;
  last_number_code: string;
  [key: string]: unknown;
}

export interface BackupListData {
  snapshots: BackupSnapshotMeta[];
  counts: {
    total: number;
    monthly_auto: number;
    manual: number;
    pre_restore: number;
  };
  current: BackupSummary;
  settings: BackupSettings;
}

export interface BackupDiffBoardItem {
  code: string;
  zone: string;
  sheet: string;
  shelf: string;
  product: string;
  board_type?: string;
  status?: string;
  side?: string;
  changes?: Record<string, { snapshot: string; current: string }>;
}

export interface BackupDiffData {
  snapshot: BackupSnapshotMeta;
  current: BackupSummary;
  is_identical: boolean;
  boards_diff: {
    added_since_snapshot_count: number;
    deleted_since_snapshot_count: number;
    modified_since_snapshot_count: number;
    added_since_snapshot: BackupDiffBoardItem[];
    deleted_since_snapshot: BackupDiffBoardItem[];
    modified_since_snapshot: BackupDiffBoardItem[];
  };
  magazines_diff: Array<{ sheet: string; snapshot: number; current: number }>;
  programs_diff: {
    added_since_snapshot_count: number;
    deleted_since_snapshot_count: number;
    modified_since_snapshot_count: number;
  };
  topology_diff_count: number;
}
