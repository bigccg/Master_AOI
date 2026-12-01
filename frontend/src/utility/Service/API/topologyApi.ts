import type { TopologyApiResponse } from '../../../types/topology';
import { apiGet, apiPost } from './apiClient';

export function fetchTopologyManager(): Promise<TopologyApiResponse> {
  return apiGet<TopologyApiResponse>('api/topology.php');
}

export function applyTopologyAction(
  action:
    | 'zone_create'
    | 'zone_update'
    | 'zone_delete'
    | 'sheet_create'
    | 'sheet_update'
    | 'sheet_delete'
    | 'sheet_reorder',
  fields: Record<string, unknown>,
): Promise<TopologyApiResponse> {
  return apiPost<TopologyApiResponse>('api/topology.php', {
    action,
    ...fields,
  });
}

export function reorderSheets(
  zoneKey: string,
  order: string[],
): Promise<TopologyApiResponse> {
  return applyTopologyAction('sheet_reorder', {
    zone_key: zoneKey,
    order,
  });
}
