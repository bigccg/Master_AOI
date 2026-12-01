import axios, { type AxiosRequestConfig } from 'axios';
import { appUrl } from '../../appBase';

export class ApiError extends Error {
  status: number;
  errors: string[];
  fieldErrors?: Record<string, string>;
  csrf?: string;
  auth?: string;
  locked?: number;

  constructor(opts: {
    status: number;
    errors: string[];
    fieldErrors?: Record<string, string>;
    csrf?: string;
    auth?: string;
    locked?: number;
  }) {
    super(opts.errors[0] || 'เกิดข้อผิดพลาดในการเชื่อมต่อ / Request failed');
    this.name = 'ApiError';
    this.status = opts.status;
    this.errors = opts.errors;
    this.fieldErrors = opts.fieldErrors;
    this.csrf = opts.csrf;
    this.auth = opts.auth;
    this.locked = opts.locked;
  }
}

let csrfGetter: () => string = () => '';
let csrfSetter: (token: string) => void = () => {};
let sessionSyncHandler: ((status: number) => void) | null = null;

/** Connects active CSRF state (e.g. BootstrapContext) to outgoing POSTs and token rotations. */
export function registerCsrfBridge(
  getCsrf: () => string,
  setCsrf: (token: string) => void,
): void {
  csrfGetter = getCsrf;
  csrfSetter = setCsrf;
}

/** Registers a callback invoked on HTTP 401/403 so BootstrapContext can resync admin/CSRF state. */
export function registerSessionSyncBridge(
  handler: ((status: number) => void) | null,
): void {
  sessionSyncHandler = handler;
}

export const apiClient = axios.create({
  withCredentials: true,
  headers: {
    'X-Requested-With': 'XMLHttpRequest',
  },
});

function maybeRotateCsrf(payload: unknown, onCsrfRotate?: (token: string) => void): string | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const raw = (payload as Record<string, unknown>).csrf;
  if (typeof raw === 'string' && raw.length > 0) {
    onCsrfRotate?.(raw);
    return raw;
  }
  return undefined;
}

function extractErrors(data: Record<string, unknown>, fallback: string): string[] {
  if (Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map((e) => String(e));
  }
  if (typeof data.error === 'string' && data.error.trim() !== '') {
    return [data.error];
  }
  if (typeof data.message === 'string' && data.message.trim() !== '') {
    return [data.message];
  }
  return [fallback];
}

function extractFieldErrors(data: Record<string, unknown>): Record<string, string> | undefined {
  const raw = data.field_errors;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      out[k] = String(v);
    }
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

/**
 * Normalizes Axios HTTP failures or structured JSON error payloads into an `ApiError`
 * and rotates CSRF tokens if present on the server response.
 */
export function normalizeApiError(
  err: unknown,
  onCsrfRotate: (token: string) => void = csrfSetter,
): ApiError {
  if (err instanceof ApiError) {
    if (err.csrf) onCsrfRotate(err.csrf);
    return err;
  }

  const maybeAxios = err as {
    response?: { status?: number; data?: unknown };
    message?: string;
  };

  if (maybeAxios?.response) {
    const status = maybeAxios.response.status ?? 500;
    const rawData = maybeAxios.response.data;
    const data =
      rawData && typeof rawData === 'object' ? (rawData as Record<string, unknown>) : {};
    const rotatedCsrf = maybeRotateCsrf(data, onCsrfRotate);
    const errors = extractErrors(
      data,
      status === 0
        ? 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ / Network connection failed'
        : `HTTP ${status}: ${maybeAxios.message || 'Request failed'}`,
    );
    const fieldErrors = extractFieldErrors(data);
    const auth = typeof data.auth === 'string' ? data.auth : undefined;
    const locked = typeof data.locked === 'number' ? data.locked : undefined;

    if ((status === 401 || status === 403) && sessionSyncHandler) {
      sessionSyncHandler(status);
    }

    return new ApiError({
      status,
      errors,
      fieldErrors,
      csrf: rotatedCsrf,
      auth,
      locked,
    });
  }

  const msg =
    err instanceof Error && err.message
      ? err.message
      : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ กรุณาลองใหม่อีกครั้ง / Unable to reach server.';
  return new ApiError({ status: 0, errors: [msg] });
}

function ensureSuccessPayload<T>(status: number, data: T): T {
  maybeRotateCsrf(data, csrfSetter);
  if (data && typeof data === 'object') {
    const rec = data as Record<string, unknown>;
    if (rec.success === false) {
      if ((status === 401 || status === 403 || rec.auth === 'expired') && sessionSyncHandler) {
        sessionSyncHandler(status);
      }
      throw new ApiError({
        status,
        errors: extractErrors(rec, 'ดำเนินการไม่สำเร็จ / Action failed'),
        fieldErrors: extractFieldErrors(rec),
        csrf: typeof rec.csrf === 'string' ? rec.csrf : undefined,
        auth: typeof rec.auth === 'string' ? rec.auth : undefined,
        locked: typeof rec.locked === 'number' ? rec.locked : undefined,
      });
    }
  }
  return data;
}

export async function apiGet<T>(
  path: string,
  params?: Record<string, unknown>,
  config?: AxiosRequestConfig,
): Promise<T> {
  try {
    const res = await apiClient.get<T>(appUrl(path), {
      ...config,
      params,
    });
    return ensureSuccessPayload(res.status, res.data);
  } catch (err) {
    throw normalizeApiError(err, csrfSetter);
  }
}

export async function apiPost<T>(
  path: string,
  body: Record<string, unknown> = {},
  config?: AxiosRequestConfig,
): Promise<T> {
  const csrf = typeof body.csrf === 'string' && body.csrf !== '' ? body.csrf : csrfGetter();
  const payload = csrf ? { csrf, ...body } : body;
  try {
    const res = await apiClient.post<T>(appUrl(path), payload, config);
    return ensureSuccessPayload(res.status, res.data);
  } catch (err) {
    throw normalizeApiError(err, csrfSetter);
  }
}

export async function apiPostForm<T>(
  path: string,
  formData: FormData,
  config?: AxiosRequestConfig,
): Promise<T> {
  if (!formData.has('csrf')) {
    const token = csrfGetter();
    if (token) formData.set('csrf', token);
  }
  try {
    const res = await apiClient.post<T>(appUrl(path), formData, config);
    return ensureSuccessPayload(res.status, res.data);
  } catch (err) {
    throw normalizeApiError(err, csrfSetter);
  }
}
