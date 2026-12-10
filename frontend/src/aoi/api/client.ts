// Requests to the PHP endpoints, after AOI assets/js/core/utils.js (getCsrf,
// buildApiUrl) and the way AOI's components call fetch():
//  - URLs: appUrl() (utility/appBase.ts), so a copy served from htdocs/xyz/
//    calls xyz/api/*.php; AOI used page-relative 'api/x.php' for the same effect.
//  - POST: CSRF token as AOI sends it — field "csrf" in the JSON body
//    (delete-confirm.js, topology-manager.js, programs/api.js, backup-manager.js)
//    or in the FormData (board-modal/form-submit.js, rack-map.js).
//  - Responses: the JSON body whatever the HTTP status — AOI's endpoints answer
//    errors as JSON ({ success: false, errors | error | message }) and the
//    caller shows that text as is. No JSON at all (network down, PHP fatal)
//    -> ApiError.
//  - Admin endpoints (api/topology.php, api/backup.php: requireAdminJson()):
//    401 (not signed in / session expired) or 403 (token refused) -> the
//    admin sign-in modal opens and the call rejects with AdminAuthError
//    carrying AOI's message; 503 (password not configured) -> AdminAuthError
//    only, since signing in cannot help.
import { appUrl } from '@/utility/appBase';
import { openAdminLogin } from '@/aoi/adminLoginStore';
import { MSG } from '@/aoi/messages';

export type Params = Record<string, string | number | undefined | null>;

// window.csrfToken in AOI: set from api/bootstrap.php (BootstrapContext) and
// from api/admin_auth.php responses (admin-auth.js updatePageCsrfTokens).
let csrfToken = '';
export const getCsrf = (): string => csrfToken;
export const setCsrfToken = (token: string): void => {
  csrfToken = token;
};

export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class AdminAuthError extends ApiError {
  constructor(status: number, message: string) {
    super(status, message);
    this.name = 'AdminAuthError';
  }
}

const ADMIN_ENDPOINTS = ['api/topology.php', 'api/backup.php', 'api/pm_delete.php'];
const ADMIN_AUTH_STATUSES = [401, 403, 503];

const endpointOf = (path: string): string => path.replace(/^\//, '').replace(/[?#].*$/, '');

// appUrl(path) plus query params (undefined / null skipped), appended to any query already in path.
export function apiUrl(path: string, params: Params = {}): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) qs.append(k, String(v));
  }
  const query = qs.toString();
  const url = appUrl(path);
  if (!query) return url;
  return `${url}${url.includes('?') ? '&' : '?'}${query}`;
}

const firstError = (body: unknown): string => {
  if (body && typeof body === 'object') {
    const b = body as { errors?: unknown; error?: unknown; message?: unknown };
    if (Array.isArray(b.errors) && b.errors.length) return String(b.errors[0]);
    if (typeof b.error === 'string' && b.error) return b.error;
    if (typeof b.message === 'string' && b.message) return b.message;
  }
  return '';
};

async function request<T>(path: string, url: string, init: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    throw new ApiError(0, MSG.networkError);
  }

  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new ApiError(res.status, res.ok ? MSG.error : `${MSG.error} (HTTP ${res.status})`);
  }

  if (ADMIN_ENDPOINTS.includes(endpointOf(path)) && ADMIN_AUTH_STATUSES.includes(res.status)) {
    if (res.status !== 503) void openAdminLogin();
    throw new AdminAuthError(res.status, firstError(body));
  }
  return body as T;
}

// opts.signal: lets the caller abort a superseded or timed-out load (the
// fetch then rejects, and the call rejects with ApiError status 0).
export type GetOptions = { signal?: AbortSignal };

export function apiGet<T>(path: string, params?: Params, opts: GetOptions = {}): Promise<T> {
  return request<T>(path, apiUrl(path, params), {
    headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    cache: 'no-store',
    ...(opts.signal ? { signal: opts.signal } : {}),
  });
}

// params: query string of the URL (e.g. line=spi), never in the body
export function apiPost<T>(path: string, body: Record<string, unknown> | FormData, params?: Params): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  };
  let payload: BodyInit;
  if (body instanceof FormData) {
    if (!body.has('csrf')) body.append('csrf', getCsrf());
    payload = body;
  } else {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify({ csrf: getCsrf(), ...body });
  }
  return request<T>(path, apiUrl(path, params), { method: 'POST', headers, body: payload });
}
