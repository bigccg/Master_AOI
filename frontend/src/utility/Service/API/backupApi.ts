import type { BackupDiffData, BackupListData } from '../../../types/backup';
import { appUrl } from '../../appBase';
import { apiGet, apiPost, apiPostForm } from './apiClient';

export async function fetchBackupList(): Promise<BackupListData> {
  const res = await apiGet<{ success: boolean; data: BackupListData }>('api/backup.php', {
    mode: 'list',
  });
  return res.data;
}

export async function fetchBackupDiff(id: number): Promise<BackupDiffData> {
  const res = await apiGet<{ success: boolean; data: BackupDiffData }>('api/backup.php', {
    mode: 'diff',
    id,
  });
  return res.data;
}

export function backupDownloadUrl(id: number): string {
  return appUrl(`api/backup.php?mode=download&id=${encodeURIComponent(String(id))}`);
}

export function createBackupSnapshot(
  title: string,
): Promise<{ success: boolean; message?: string; data?: BackupListData }> {
  return apiPost('api/backup.php', { action: 'create', title });
}

export function updateBackupSettings(payload: {
  retention_months: number;
  auto_monthly_enabled: boolean | number;
}): Promise<{ success: boolean; message?: string; data?: BackupListData }> {
  return apiPost('api/backup.php', {
    action: 'update_settings',
    retention_months: payload.retention_months,
    auto_monthly_enabled: payload.auto_monthly_enabled ? 1 : 0,
  });
}

export function restoreBackupSnapshot(
  id: number,
): Promise<{ success: boolean; message?: string; data?: BackupListData }> {
  return apiPost('api/backup.php', { action: 'restore', id });
}

export function deleteBackupSnapshot(
  id: number,
): Promise<{ success: boolean; message?: string; data?: BackupListData }> {
  return apiPost('api/backup.php', { action: 'delete', id });
}

export function uploadBackupFile(
  file: File,
): Promise<{ success: boolean; message?: string; data?: BackupListData }> {
  const form = new FormData();
  form.append('action', 'upload');
  form.append('backup_file', file);
  return apiPostForm('api/backup.php', form);
}
