// api/client.ts — AOI's core/utils.js request rules on the template:
// every URL goes through appUrl() (Review Focus 3), every POST carries the
// CSRF token the way AOI's components send it (JSON body / FormData field
// "csrf"), and an expired administrator session on an admin endpoint ends
// in the admin sign-in modal instead of a silent failure (Review Focus 2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import topology401 from '@/test/fixtures/topology-401.json';
import backup401 from '@/test/fixtures/backup-401.json';
import sheetDataAll from '@/test/fixtures/sheet_data-all.json';

vi.mock('@/aoi/adminLoginStore', () => ({ openAdminLogin: vi.fn(() => Promise.resolve(false)) }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;

// client.ts reads APP_BASE (appBase.ts) when it is first imported, so load a
// fresh copy after putting the page in the folder under test.
const loadClient = async (pathname: string) => {
  window.history.replaceState(null, '', pathname);
  vi.resetModules();
  return import('@/aoi/api/client');
};

beforeEach(() => {
  vi.clearAllMocks();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const calledUrl = (i = 0) => String(fetchMock.mock.calls[i][0]);
const calledInit = (i = 0) => fetchMock.mock.calls[i][1] as RequestInit;

describe('URLs follow the folder the app is served from (htdocs/xyz/)', () => {
  it('POST api/save.php from /xyz/index.html goes to /xyz/api/save.php', async () => {
    const { apiPost } = await loadClient('/xyz/index.html');
    fetchMock.mockResolvedValue(json({ success: true }));
    await apiPost('api/save.php', { id: 1 });
    expect(calledUrl()).toBe('/xyz/api/save.php');
  });

  it('GET with params from /xyz/programs.html', async () => {
    const { apiGet } = await loadClient('/xyz/programs.html');
    fetchMock.mockResolvedValue(json(sheetDataAll));
    const res = await apiGet('api/sheet_data.php', { zone: 'ALL', sheet: 'ALL' });
    expect(calledUrl()).toBe('/xyz/api/sheet_data.php?zone=ALL&sheet=ALL');
    expect(res).toEqual(sheetDataAll);
  });

  it('a leading slash does not escape the folder', async () => {
    const { apiGet } = await loadClient('/xyz/index.html');
    fetchMock.mockResolvedValue(json({ success: true }));
    await apiGet('/api/get.php', { id: 5 });
    expect(calledUrl()).toBe('/xyz/api/get.php?id=5');
  });
});

describe('CSRF on every POST (AOI core/utils.js getCsrf)', () => {
  it('JSON body gets csrf', async () => {
    const { apiPost, setCsrfToken } = await loadClient('/index.html');
    setCsrfToken('tok-1');
    fetchMock.mockResolvedValue(json({ success: true }));
    await apiPost('api/delete.php', { id: 7 });
    const init = calledInit();
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ csrf: 'tok-1', id: 7 });
    expect(new Headers(init.headers).get('Content-Type')).toBe('application/json');
  });

  it('FormData gets a csrf field', async () => {
    const { apiPost, setCsrfToken } = await loadClient('/index.html');
    setCsrfToken('tok-2');
    fetchMock.mockResolvedValue(json({ success: true }));
    const fd = new FormData();
    fd.append('code', 'AOI-1');
    await apiPost('api/save.php', fd);
    const body = calledInit().body as FormData;
    expect(body.get('csrf')).toBe('tok-2');
    expect(body.get('code')).toBe('AOI-1');
  });

  it('error bodies are returned as AOI sends them (callers show errors[] verbatim)', async () => {
    const { apiPost } = await loadClient('/index.html');
    const body = { success: false, errors: ['CODE_LOCK_BUSY'] };
    fetchMock.mockResolvedValue(json(body, 409));
    await expect(apiPost('api/save.php', {})).resolves.toEqual(body);
  });

  it('network failure -> ApiError with status 0', async () => {
    const { apiGet, ApiError } = await loadClient('/index.html');
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const err = await apiGet('api/boards.php').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as InstanceType<typeof ApiError>).status).toBe(0);
  });

  it('GET passes an AbortSignal to fetch; an aborted request rejects with ApiError', async () => {
    const { apiGet, ApiError } = await loadClient('/index.html');
    fetchMock.mockImplementation(
      (_u: string, init: RequestInit) =>
        new Promise((_, reject) =>
          init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError'))),
        ),
    );
    const ctrl = new AbortController();
    const p = apiGet('api/boards.php', { zone: 'General' }, { signal: ctrl.signal }).catch((e: unknown) => e);
    expect(calledInit().signal).toBe(ctrl.signal);
    ctrl.abort();
    expect(await p).toBeInstanceOf(ApiError);
  });
});

describe('administrator session expired on an admin endpoint', () => {
  it.each([
    ['api/topology.php', 401, topology401],
    ['api/backup.php', 401, backup401],
    ['api/backup.php', 403, { success: false, errors: ['csrf expired'] }],
  ])('%s %i -> AdminAuthError with the AOI message, sign-in modal opens', async (path, status, body) => {
    const { apiGet, AdminAuthError } = await loadClient('/index.html');
    const { openAdminLogin } = await import('@/aoi/adminLoginStore');
    fetchMock.mockResolvedValue(json(body, status));
    const err = await apiGet(path).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AdminAuthError);
    expect((err as Error).message).toBe(body.errors[0]);
    expect((err as InstanceType<typeof AdminAuthError>).status).toBe(status);
    expect(openAdminLogin).toHaveBeenCalledTimes(1);
  });

  it('POST to an admin endpoint too', async () => {
    const { apiPost, AdminAuthError } = await loadClient('/index.html');
    const { openAdminLogin } = await import('@/aoi/adminLoginStore');
    fetchMock.mockResolvedValue(json(topology401, 401));
    await expect(apiPost('api/topology.php', { action: 'zone_create' })).rejects.toBeInstanceOf(AdminAuthError);
    expect(openAdminLogin).toHaveBeenCalledTimes(1);
  });

  it('503 (password not configured): AdminAuthError, no sign-in modal (signing in cannot help)', async () => {
    const { apiGet, AdminAuthError } = await loadClient('/index.html');
    const { openAdminLogin } = await import('@/aoi/adminLoginStore');
    fetchMock.mockResolvedValue(json({ success: false, errors: ['not configured'], auth: 'unconfigured' }, 503));
    await expect(apiGet('api/topology.php')).rejects.toBeInstanceOf(AdminAuthError);
    expect(openAdminLogin).not.toHaveBeenCalled();
  });

  it('403 from a non-admin endpoint is a normal error body (no modal)', async () => {
    const { apiPost } = await loadClient('/index.html');
    const { openAdminLogin } = await import('@/aoi/adminLoginStore');
    fetchMock.mockResolvedValue(json({ success: false, message: 'Invalid CSRF token' }, 403));
    await expect(apiPost('api/delete.php', { id: 1 })).resolves.toEqual({ success: false, message: 'Invalid CSRF token' });
    expect(openAdminLogin).not.toHaveBeenCalled();
  });
});
