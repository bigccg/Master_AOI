import type { BootstrapResponse } from '../../../types/bootstrap';
import { apiGet } from './apiClient';

export function fetchBootstrap(): Promise<BootstrapResponse> {
  return apiGet<BootstrapResponse>('api/bootstrap.php');
}
