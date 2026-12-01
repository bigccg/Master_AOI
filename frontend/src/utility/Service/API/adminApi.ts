import type { AdminAuthMeta } from '../../../types/bootstrap';
import { apiGet, apiPost } from './apiClient';

export interface AdminAuthResponse {
  success: boolean;
  is_admin: boolean;
  configured?: boolean;
  admin_auth?: AdminAuthMeta;
  csrf: string;
  message?: string;
  error?: string;
  locked?: number;
  auth?: string;
}

export function fetchAdminStatus(): Promise<AdminAuthResponse> {
  return apiGet<AdminAuthResponse>('api/admin_auth.php');
}

export function loginAdmin(password: string): Promise<AdminAuthResponse> {
  return apiPost<AdminAuthResponse>('api/admin_auth.php', {
    action: 'login',
    password,
  });
}

export function loginAdminByIp(): Promise<AdminAuthResponse> {
  return apiPost<AdminAuthResponse>('api/admin_auth.php', {
    action: 'ip_login',
  });
}

export function logoutAdmin(): Promise<AdminAuthResponse> {
  return apiPost<AdminAuthResponse>('api/admin_auth.php', {
    action: 'logout',
  });
}
