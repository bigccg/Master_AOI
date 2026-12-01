import Swal, { type SweetAlertIcon } from 'sweetalert2';
import { ApiError } from '../Service/API/apiClient';
import './Swal_custom.css';

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export async function confirmAction(options: {
  title: string;
  text?: string;
  html?: string;
  icon?: SweetAlertIcon;
  confirmButtonText?: string;
  cancelButtonText?: string;
}): Promise<boolean> {
  const result = await Swal.fire({
    title: options.title,
    text: options.html ? undefined : options.text,
    html: options.html,
    icon: options.icon ?? 'warning',
    showCancelButton: true,
    reverseButtons: true,
    focusCancel: true,
    confirmButtonText: options.confirmButtonText ?? 'ยืนยัน / Confirm',
    cancelButtonText: options.cancelButtonText ?? 'ยกเลิก / Cancel',
    buttonsStyling: false,
    customClass: {
      popup: 'swal2-popup',
      confirmButton: 'btn btn-primary btn-sm mx-1',
      cancelButton: 'btn btn-ghost btn-sm mx-1',
    },
  });
  return result.isConfirmed;
}

export function showLoading(options?: {
  title?: string;
  message?: string;
}): void {
  const title = escapeHtml(options?.title ?? 'กำลังดำเนินการ / Processing');
  const message = escapeHtml(
    options?.message ?? 'กรุณารอสักครู่ ระบบกำลังประมวลผลข้อมูล...',
  );

  void Swal.fire({
    html: `
      <div class="text-center space-y-4 py-4">
        <div class="flex justify-center">
          <span class="loading loading-spinner loading-lg text-primary"></span>
        </div>
        <div class="space-y-1">
          <h3 class="text-lg font-bold text-base-content">${title}</h3>
          <p class="text-sm text-base-content/70 leading-relaxed">${message}</p>
        </div>
      </div>
    `,
    allowOutsideClick: false,
    allowEscapeKey: false,
    showConfirmButton: false,
    showCloseButton: false,
  });
}

export function closeSwal(): void {
  Swal.close();
}

export function showApiError(
  error: unknown,
  fallbackTitle = 'เกิดข้อผิดพลาด / Error',
): Promise<unknown> {
  const messages =
    error instanceof ApiError
      ? error.errors
      : error instanceof Error
        ? [error.message]
        : ['ไม่สามารถดำเนินการได้ กรุณาลองใหม่อีกครั้ง / Action failed'];

  const fieldEntries =
    error instanceof ApiError && error.fieldErrors
      ? Object.entries(error.fieldErrors)
      : [];

  const listHtml = [
    ...messages.map((m) => `<li>${escapeHtml(m)}</li>`),
    ...fieldEntries.map(
      ([field, msg]) => `<li><strong>${escapeHtml(field)}:</strong> ${escapeHtml(msg)}</li>`,
    ),
  ].join('');

  try {
    return Swal.fire({
      icon: 'error',
      title: fallbackTitle,
      html: `<ul class="text-left text-sm space-y-1 list-disc pl-5">${listHtml}</ul>`,
      confirmButtonText: 'รับทราบ / OK',
      buttonsStyling: false,
      customClass: {
        confirmButton: 'btn btn-error btn-sm',
      },
    }).catch(() => undefined);
  } catch {
    return Promise.resolve(undefined);
  }
}

export function showSuccessToast(title: string, text?: string): Promise<unknown> {
  try {
    return Swal.fire({
      toast: true,
      position: 'top-end',
      icon: 'success',
      title,
      text,
      showConfirmButton: false,
      timer: 2600,
      timerProgressBar: true,
    }).catch(() => undefined);
  } catch {
    return Promise.resolve(undefined);
  }
}
