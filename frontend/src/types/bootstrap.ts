import type { TopologyData } from './topology';
import type { ProgramOperatorOption } from './program';

export interface AdminAuthMeta {
  mode: 'ip_only' | 'ip_or_password' | 'password_only' | string;
  ip_allowed: boolean;
  ip_signed_out: boolean;
}

export interface ProgramStageMeta {
  key: string;
  short: string;
  label: string;
  th: string;
}

export interface ProgramStageStatusMeta {
  code: string;
  label: string;
  icon: string;
  color: string;
}

export interface BootstrapConstants {
  board_types: string[];
  board_sides: string[];
  other_options: string[];
  other_no_class: string[];
  defect_labels: Record<string, string>;
  sheet_dot_palette: Record<string, string>;
  program_stages: Record<string, ProgramStageMeta>;
  program_stage_status: Record<string, ProgramStageStatusMeta>;
  program_machines: string[];
  program_sides: string[];
}

export interface BootstrapResponse {
  success: boolean;
  csrf: string;
  is_admin: boolean;
  admin_configured: boolean;
  admin_auth: AdminAuthMeta;
  line_name: string;
  shift_label: string;
  magazine_size: number;
  magazine_limit: number;
  rack_per_page: number;
  per_page: number;
  next_code: string;
  topology: TopologyData;
  constants: BootstrapConstants;
  programs: {
    owners: string[];
    operators: ProgramOperatorOption[];
  };
}
