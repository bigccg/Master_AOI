import type { ExportPreviewResponse } from '../../../types/board';
import { appUrl } from '../../appBase';
import { apiGet } from './apiClient';

export interface ExportFilterParams {
  zone?: string;
  zones?: string;
  sheet?: string;
  sheets?: string;
  sizes?: string;
  q?: string;
  board_type?: string;
  status?: string;
  other?: string;
  shelf?: string;
  period?: string;
  years?: string;
  months?: string;
  format?: 'xlsx' | 'csv';
  include_tables?: 'both' | 'boards' | 'matrix';
  sort?: string;
  dir?: 'asc' | 'desc';
}

export function fetchExportPreview(params: ExportFilterParams): Promise<ExportPreviewResponse> {
  return apiGet<ExportPreviewResponse>('api/export.php', {
    ...params,
    export_preview: 1,
  });
}

export function buildExportDownloadUrl(params: ExportFilterParams): string {
  const qs = new URLSearchParams();
  qs.set('export', '1');
  qs.set('format', params.format || 'xlsx');
  if (params.include_tables) qs.set('include_tables', params.include_tables);
  if (params.zones) qs.set('zones', params.zones);
  else if (params.zone) qs.set('zone', params.zone);
  if (params.sheets) qs.set('sheets', params.sheets);
  else if (params.sheet) qs.set('sheet', params.sheet);
  if (params.sizes) qs.set('sizes', params.sizes);
  if (params.q) qs.set('q', params.q);
  if (params.board_type && params.board_type !== 'ALL') qs.set('board_type', params.board_type);
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.other && params.other !== 'ALL') qs.set('other', params.other);
  if (params.shelf && params.shelf !== 'ALL') qs.set('shelf', params.shelf);
  if (params.years) qs.set('years', params.years);
  if (params.months) qs.set('months', params.months);
  if (!params.years && !params.months && params.period && params.period !== 'ALL') {
    qs.set('period', params.period);
  }
  if (params.sort) qs.set('sort', params.sort);
  if (params.dir) qs.set('dir', params.dir);
  return appUrl(`api/export.php?${qs.toString()}`);
}
