import type {
  ProgramBulkResponse,
  ProgramsListResponse,
  ProgramStageMutationResponse,
  ProgramUndoResponse,
} from '../../../types/program';
import { appUrl } from '../../appBase';
import { apiGet, apiPost } from './apiClient';

export interface ProgramsQueryParams {
  q?: string;
  machine?: string;
  owner?: string;
  status?: string;
  stage?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  page?: number;
  limit?: number | 'all';
}

export function fetchPrograms(params: ProgramsQueryParams): Promise<ProgramsListResponse> {
  return apiGet<ProgramsListResponse>('api/programs.php', { ...params });
}

export function programsExportUrl(params: ProgramsQueryParams): string {
  const qs = new URLSearchParams();
  qs.set('export', '1');
  if (params.q) qs.set('q', params.q);
  if (params.machine && params.machine !== 'ALL') qs.set('machine', params.machine);
  if (params.owner && params.owner !== 'ALL') qs.set('owner', params.owner);
  if (params.status && params.status !== 'ALL') qs.set('status', params.status);
  if (params.stage && params.stage !== 'ALL') qs.set('stage', params.stage);
  if (params.sort) qs.set('sort', params.sort);
  if (params.dir) qs.set('dir', params.dir);
  return appUrl(`api/programs.php?${qs.toString()}`);
}

export interface UpdateProgramStagePayload {
  action?: 'stage' | 'meta';
  id: number;
  stage?: number;
  status?: number;
  operator?: string;
  owner?: string;
  note?: string;
  version?: number;
}

export function updateProgramStage(
  payload: UpdateProgramStagePayload,
): Promise<ProgramStageMutationResponse> {
  return apiPost<ProgramStageMutationResponse>('api/program_stage.php', { ...payload });
}

export function updateStage(
  id: number,
  stage: number,
  status: number,
  expectedVersion: number,
  operator = '',
  note?: string,
): Promise<ProgramStageMutationResponse> {
  return updateProgramStage({
    action: 'stage',
    id,
    stage,
    status,
    version: expectedVersion,
    operator,
    ...(note !== undefined ? { note } : {}),
  });
}

export function updateProgramMeta(payload: {
  id: number;
  owner?: string;
  note?: string;
  operator?: string;
  version?: number;
}): Promise<ProgramStageMutationResponse> {
  return updateProgramStage({
    action: 'meta',
    ...payload,
  });
}

export const updateMeta = updateProgramMeta;

export function addProgramOperator(name: string): Promise<ProgramStageMutationResponse> {
  return apiPost<ProgramStageMutationResponse>('api/program_stage.php', {
    action: 'add_operator',
    name,
  });
}

export function deleteProgramOperator(name: string): Promise<ProgramStageMutationResponse> {
  return apiPost<ProgramStageMutationResponse>('api/program_stage.php', {
    action: 'delete_operator',
    name,
  });
}

export interface BulkProgramPayload {
  action: string;
  ids: number[];
  operator?: string;
  payload?: Record<string, unknown>;
}

export function bulkUpdatePrograms(body: BulkProgramPayload): Promise<ProgramBulkResponse> {
  return apiPost<ProgramBulkResponse>('api/program_bulk.php', { ...body });
}

export function undoProgramAudit(body: {
  program_id: number;
  audit_id?: number;
  operator?: string;
}): Promise<ProgramUndoResponse> {
  return apiPost<ProgramUndoResponse>('api/program_undo.php', body);
}

export function undo(
  programId: number,
  auditId?: number,
  operator = '',
): Promise<ProgramUndoResponse> {
  return undoProgramAudit({
    program_id: programId,
    audit_id: auditId,
    operator,
  });
}
