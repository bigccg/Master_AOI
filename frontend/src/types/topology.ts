export interface ZoneMeta {
  label: string;
  short: string;
  active: boolean;
  sheets: string[];
}

export interface SheetMeta {
  label: string;
  dot: string;
  prefix: string;
  zone: string;
  active: boolean;
}

export interface TopologyData {
  defaultZone: string;
  zoneOrder: string[];
  zones: Record<string, ZoneMeta>;
  sheets: Record<string, SheetMeta>;
}

export interface GuardState {
  can_disable?: boolean;
  can_delete?: boolean;
  disable_reason?: string;
  delete_reason?: string;
  [key: string]: unknown;
}

export interface TopologyManagerSheet {
  key: string;
  label: string;
  prefix: string;
  dot: string;
  sort_order: number;
  is_active: boolean;
  records: number;
  magazines: number;
  guards: GuardState;
}

export interface TopologyManagerZone {
  key: string;
  label: string;
  short_label: string;
  sort_order: number;
  is_active: boolean;
  is_default: boolean;
  records: number;
  active_sheets: number;
  sheets: TopologyManagerSheet[];
  guards: GuardState;
}

export interface TopologyManagerData {
  zones: TopologyManagerZone[];
  totals: {
    zones: number;
    sheets: number;
    records: number;
  };
  default_zone: string;
  palette: Array<{ value: string; label: string }>;
  rules: {
    key_pattern: string;
    prefix_pattern: string;
    label_max: number;
    short_max: number;
    order_max: number;
    reserved_sheet_keys: string[];
    magazine_size: number;
  };
  copy: Record<string, string>;
}

export interface TopologyApiResponse {
  success: boolean;
  message?: string;
  data: TopologyManagerData;
  topology: TopologyData;
  errors?: string[];
  field_errors?: Record<string, string>;
}
