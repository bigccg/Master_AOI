// Task 6 — administrator windows, after AOI components/topology-manager.php +
// assets/js/components/topology-manager.js (+ popups/topology-confirm.*) and
// components/backup-manager.php + assets/js/components/backup-manager.js;
// header buttons after components/layout/app-header.php (#header-admin-controls).
// Rendered in the real shell (LayoutDrawer + AoiShell slots); the page is a probe
// that lists the bootstrap's shelves, so a save that refreshes the bootstrap shows.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Route, Routes, useLocation } from 'react-router-dom';
import LayoutDrawer from '@/Layout/LayoutDrawer/Layout.Drawer';
import AdminPage from '@/views/Admin/main/Page';
import { aoiProviders, AoiAppBarActions, AoiOverlay, AoiPageGate } from '@/aoi/AoiShell';
import { useBoardBootstrap } from '@/aoi/BootstrapContext';
import { onDataChanged } from '@/aoi/dataEvents';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import bootPrograms from '@/test/fixtures/bootstrap-programs.json';
import adminStatus from '@/test/fixtures/admin_auth-status.json';
import topoFx from '@/test/fixtures/topology-manager.json';
import backupListFx from '@/test/fixtures/backup-list.json';
import backupDiffFx from '@/test/fixtures/backup-diff.json';

const flash = vi.hoisted(() => vi.fn());
vi.mock('@/aoi/flash', () => ({ showFlash: flash }));

if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

vi.setConfig({ testTimeout: 20_000 });
const WAIT = { timeout: 5000 };

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Boot = typeof bootBoard;
let boot: Boot;
let topo: typeof topoFx;
let fetchMock: ReturnType<typeof vi.fn>;
// per-test answer for a request; undefined = default
let override: (u: URL, body: Record<string, unknown> | null) => Promise<Response> | undefined;

const asAdmin = (b: Boot): Boot => ({ ...b, data: { ...b.data, isAdmin: true } });

const reqs = (endpoint: string, method?: 'GET' | 'POST') =>
  fetchMock.mock.calls
    .filter(([, init]) => !method || ((init as RequestInit | undefined)?.method ?? 'GET') === method)
    .map(([u, init]) => ({ url: new URL(String(u), 'http://x'), init: init as RequestInit | undefined }))
    .filter((r) => r.url.pathname.endsWith(`/api/${endpoint}`));
const bodyOf = (init?: RequestInit) => JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
const posts = (endpoint: string) => reqs(endpoint, 'POST').map((r) => ({ url: r.url, body: bodyOf(r.init) }));

beforeEach(() => {
  flash.mockReset();
  boot = asAdmin(structuredClone(bootBoard));
  topo = structuredClone(topoFx);
  override = () => undefined;
  window.history.replaceState(null, '', '/index.html');
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    const body = init?.method === 'POST' && typeof init.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : null;
    const special = override(u, body);
    if (special) return special;
    if (u.pathname.endsWith('/api/admin_auth.php')) return Promise.resolve(json(adminStatus));
    if (u.pathname.endsWith('/api/bootstrap.php')) {
      return Promise.resolve(json(u.searchParams.get('page') === 'programs' ? { ...bootPrograms, data: { ...bootPrograms.data, isAdmin: true } } : boot));
    }
    if (u.pathname.endsWith('/api/topology.php') && !body) return Promise.resolve(json(topo));
    if (u.pathname.endsWith('/api/backup.php') && !body) {
      if (u.searchParams.get('mode') === 'list') return Promise.resolve(json(backupListFx));
      if (u.searchParams.get('mode') === 'diff') return Promise.resolve(json(backupDiffFx));
    }
    return Promise.reject(new Error(`unexpected ${init?.method ?? 'GET'} ${u.pathname}${u.search}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

let currentSearch = '';
function BoardProbe() {
  const { data } = useBoardBootstrap();
  currentSearch = useLocation().search;
  const sheets = data.topology.zones.General?.sheets ?? [];
  return <p data-testid="probe">{sheets.join(',')}</p>;
}

const renderShell = (url = '/admin.html') =>
  act(async () => {
    window.history.replaceState(null, '', url);
    render(
      <LayoutDrawer basename="/" providers={aoiProviders} appBarActions={<AoiAppBarActions />} overlay={<AoiOverlay />}>
        <AoiPageGate>
          <Routes>
            <Route path="/index.html" element={<BoardProbe />} />
            <Route path="/admin.html" element={<><AdminPage /><BoardProbe /></>} />
            <Route path="/spi.html" element={<BoardProbe />} />
            <Route path="/programs.html" element={<h1>programs page</h1>} />
          </Routes>
        </AoiPageGate>
      </LayoutDrawer>,
    );
  });

const BM_BTN = /สำรอง\/ย้อนข้อมูล/;

// The Administrator console: tree + rack map + edit form on one screen (views/Admin/components/Console.tsx)
async function openTopology() {
  await screen.findByText(/2 โซน · 3 Shelf · 12 รายการ/, undefined, WAIT);
  return screen.getByRole('main', undefined) ?? document.body;
}
const tree = (key: string) => document.querySelector<HTMLElement>(`[data-tree="${key}"]`)!;
const SAVE = /บันทึก \/ Save/;

// ── Administrator page ───────────────────────────────────────────────────

test('non-admin: the Administrator page offers sign-in, no manager and no backup button', async () => {
  boot = structuredClone(bootBoard);
  await renderShell();
  await screen.findByRole('button', { name: 'เข้าสู่ระบบ' }, WAIT);
  expect(screen.queryByLabelText(/Rack Map/)).toBeNull();
  expect(screen.queryByRole('button', { name: BM_BTN })).toBeNull();
});

test('admin: the app bar has no administrator buttons; the page has the manager and backup', async () => {
  await renderShell();
  await openTopology();
  expect(screen.getByRole('button', { name: BM_BTN })).toBeInTheDocument();
  const bar = screen.getByTestId('app-bar');
  expect(within(bar).queryByRole('button', { name: /ผู้ดูแล|ออก|จัดการโซน|สำรอง/ })).toBeNull();
  expect(within(bar).queryByRole('link', { name: /จัดการโซน|สำรอง/ })).toBeNull();
});

// ── Administrator console: tree, rack map, form ──────────────────────────

test('open: GET api/topology.php, zones and shelves in the tree, the rack map of the first zone', async () => {
  await renderShell();
  await openTopology();
  expect(reqs('topology.php', 'GET')).toHaveLength(1);
  expect(reqs('topology.php', 'GET')[0].url.searchParams.has('line')).toBe(false);
  expect(tree('zone:General')).toHaveTextContent('ทั่วไป / General');
  expect(tree('sheet:CD300')).toHaveTextContent('12');
  const rack = screen.getByLabelText('Rack Map General');
  expect(within(rack).getByRole('button', { name: 'เลือก Shelf CD300' })).toHaveTextContent('CD1…CD50');
  // 12 records = 12 filled cells of the first Magazine
  expect(rack.querySelectorAll('[data-rack-sheet="CD300"] [data-cell][data-on="1"]')).toHaveLength(12);
});

test('a button that cannot act says why (aria-disabled + the server reason), no request', async () => {
  await renderShell();
  await openTopology();
  fireEvent.click(tree('sheet:CD300'));
  const danger = await screen.findByRole('region', { name: /Danger zone/ }, WAIT);
  const del = within(danger).getByRole('button', { name: /ลบถาวร/ });
  expect(del).toHaveAttribute('aria-disabled', 'true');
  expect(danger).toHaveTextContent(topo.data.zones[0].sheets[0].guards.delete!);
  fireEvent.click(del);
  expect(posts('topology.php')).toHaveLength(0);
  expect(screen.queryByRole('alertdialog')).toBeNull();
});

test('editing a shelf redraws the rack as you type and lists what saving changes', async () => {
  await renderShell();
  await openTopology();
  fireEvent.click(tree('sheet:CD300'));
  fireEvent.change(await screen.findByLabelText(/ชื่อย่อใน Rack map/, undefined, WAIT), { target: { value: 'cx' } });
  const card = document.querySelector('[data-rack-sheet="CD300"]')!;
  expect(within(card as HTMLElement).getByRole('button', { name: 'เลือก Shelf CD300' })).toHaveTextContent('CX1…CX50');
  const impact = screen.getByRole('region', { name: /Impact/ });
  expect(impact).toHaveTextContent('ชื่อย่อ: CD → CX');
  expect(impact).toHaveTextContent('รหัสชั้นวางของ 12 รายการจะเปลี่ยนตาม');
  expect(posts('topology.php')).toHaveLength(0);
});

// ── add a shelf ──────────────────────────────────────────────────────────

test('add a shelf: key and prefix follow the name, POST sheet_create, bootstrap refreshed, rack shows it', async () => {
  const seen = vi.fn();
  const off = onDataChanged(seen);
  override = (u, body) => {
    if (!u.pathname.endsWith('/api/topology.php') || !body) return undefined;
    const sheets = [...topo.data.zones[0].sheets, { ...topo.data.zones[0].sheets[1], key: 'D400_Gen', label: 'D400_Gen', prefix: 'D', records: 0 }];
    topo = { ...topo, data: { ...topo.data, zones: [{ ...topo.data.zones[0], sheets }, topo.data.zones[1]], totals: { ...topo.data.totals, sheets: 4 } } } as typeof topo;
    boot = { ...boot, data: { ...boot.data, topology: { ...boot.data.topology, zones: { ...boot.data.topology.zones, General: { ...boot.data.topology.zones.General, sheets: [...boot.data.topology.zones.General.sheets, 'D400_Gen'] } } } } };
    return Promise.resolve(json({ success: true, message: 'เพิ่ม Shelf D400_Gen แล้ว', data: topo.data, topology: topo.topology }));
  };
  await renderShell();
  await openTopology();
  const bootCalls = reqs('bootstrap.php').length;

  fireEvent.click(tree('newsheet:General'));
  expect(await screen.findByRole('heading', { name: 'เพิ่ม Shelf ใหม่ / Add shelf' }, WAIT)).toBeInTheDocument();
  expect(document.getElementById('ghost-sheet')).not.toBeNull(); // dashed ghost on the rack
  fireEvent.change(screen.getByLabelText(/ชื่อ Shelf ที่แสดง/), { target: { value: 'D400_Gen' } });
  expect(screen.getByLabelText(/ชื่อย่อใน Rack map/)).toHaveValue('D');
  expect(screen.getByText('D50')).toBeInTheDocument(); // shelf preview D1 … D50
  expect(document.getElementById('ghost-sheet')).toHaveTextContent('D1…D50');
  fireEvent.click(screen.getByRole('button', { name: SAVE }));

  await waitFor(() => expect(posts('topology.php')).toHaveLength(1), WAIT);
  const { url, body } = posts('topology.php')[0];
  expect(url.searchParams.has('line')).toBe(false);
  expect(body).toMatchObject({ action: 'sheet_create', zone_key: 'General', label: 'D400_Gen', sheet_key: 'D400_Gen', shelf_prefix: 'D', dot_color: 'bg-emerald-500' });
  expect(typeof body.csrf).toBe('string');

  await waitFor(() => expect(document.querySelector('[data-rack-sheet="D400_Gen"]')).not.toBeNull(), WAIT);
  expect(flash).toHaveBeenCalledWith('ok', 'เพิ่ม Shelf D400_Gen แล้ว');
  await waitFor(() => expect(reqs('bootstrap.php').length).toBe(bootCalls + 1), WAIT);
  await waitFor(() => expect(screen.getByTestId('probe').textContent).toContain('D400_Gen'), WAIT);
  expect(seen).toHaveBeenCalled();
  off();
});

test('form checks before sending: empty name -> AOI message, no POST; server field errors land next to their field', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/topology.php') && body
      ? Promise.resolve(json({ success: false, errors: ['รหัสซ้ำ'], field_errors: { shelf_prefix: 'รหัสซ้ำ' } }, 422))
      : undefined;
  await renderShell();
  await openTopology();
  fireEvent.click(tree('newsheet:General'));
  await screen.findByRole('heading', { name: 'เพิ่ม Shelf ใหม่ / Add shelf' }, WAIT);
  fireEvent.click(screen.getByRole('button', { name: SAVE }));
  const labelInput = screen.getByLabelText(/ชื่อ Shelf ที่แสดง/);
  expect(labelInput).toHaveAttribute('aria-invalid', 'true');
  expect(screen.getByText(topo.data.copy.label_required.split('{max}').join('60'))).toBeInTheDocument();
  expect(posts('topology.php')).toHaveLength(0);

  fireEvent.change(labelInput, { target: { value: 'E500' } });
  fireEvent.click(screen.getByRole('button', { name: SAVE }));
  await waitFor(() => expect(screen.getByLabelText(/ชื่อย่อใน Rack map/)).toHaveAttribute('aria-invalid', 'true'), WAIT);
  expect(screen.getByText('รหัสซ้ำ')).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'เพิ่ม Shelf ใหม่ / Add shelf' })).toBeInTheDocument(); // stays on the form
});

// ── disable / delete ─────────────────────────────────────────────────────

test('disable a shelf asks first (topology confirm); cancel sends nothing, confirm sends sheet_update is_active 0', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/topology.php') && body ? Promise.resolve(json({ success: true, message: 'ปิดแล้ว', data: topo.data, topology: topo.topology })) : undefined;
  await renderShell();
  await openTopology();
  fireEvent.click(tree('sheet:CD300'));
  const disable = async () => fireEvent.click(within(await screen.findByRole('region', { name: /Danger zone/ }, WAIT)).getByRole('button', { name: /ปิดใช้งาน \/ Disable/ }));
  await disable();
  let ask = await screen.findByRole('alertdialog', { name: 'ปิดใช้งาน Shelf / Disable Shelf' }, WAIT);
  expect(ask).toHaveTextContent('ข้อมูลเดิม 12 รายการยังอยู่ครบ');
  fireEvent.click(within(ask).getByRole('button', { name: 'ยกเลิก / Cancel' }));
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), WAIT);
  expect(posts('topology.php')).toHaveLength(0);

  await disable();
  ask = await screen.findByRole('alertdialog', { name: 'ปิดใช้งาน Shelf / Disable Shelf' }, WAIT);
  fireEvent.click(within(ask).getByRole('button', { name: /ปิดใช้งาน \/ Disable/ }));
  await waitFor(() => expect(posts('topology.php')).toHaveLength(1), WAIT);
  expect(posts('topology.php')[0].body).toMatchObject({ action: 'sheet_update', sheet_key: 'CD300', is_active: 0 });
});

// ── Ctrl+K palette ───────────────────────────────────────────────────────

test('Ctrl+K: type "ปิด CD300" + Enter runs the same confirm; a forbidden command stays greyed with its reason', async () => {
  await renderShell();
  await openTopology();
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const box = await screen.findByRole('combobox', { name: 'ค้นหาคำสั่ง' }, WAIT);

  fireEvent.change(box, { target: { value: 'ลบ CD300' } });
  const del = screen.getByRole('option', { name: /ลบ Shelf CD300/ });
  expect(del).toHaveAttribute('aria-disabled', 'true');
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(screen.queryByRole('alertdialog')).toBeNull(); // refused: the rule says why, nothing runs

  fireEvent.change(box, { target: { value: 'ปิด CD300' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  await screen.findByRole('alertdialog', { name: 'ปิดใช้งาน Shelf / Disable Shelf' }, WAIT);
  expect(posts('topology.php')).toHaveLength(0);
});

test('Ctrl+K: "ไป CD300" selects the shelf and opens its form', async () => {
  await renderShell();
  await openTopology();
  fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
  const box = await screen.findByRole('combobox', { name: 'ค้นหาคำสั่ง' }, WAIT);
  fireEvent.change(box, { target: { value: 'ไป CD300' } });
  fireEvent.keyDown(box, { key: 'Enter' });
  expect(await screen.findByRole('heading', { name: /แก้ไข Shelf CD300/ }, WAIT)).toBeInTheDocument();
});

// ── session expired ──────────────────────────────────────────────────────

test('session expired on open (401): AOI auth message on the page + the admin sign-in modal', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/topology.php') && !body
      ? Promise.resolve(json({ success: false, errors: ['เซสชันผู้ดูแลหมดอายุ'], auth: 'expired' }, 401))
      : undefined;
  await renderShell();
  await screen.findByText('ต้องเข้าสู่ระบบผู้ดูแลก่อน / Administrator sign-in needed', undefined, WAIT);
  expect(screen.getByText('เซสชันผู้ดูแลหมดอายุ')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /เข้าสู่ระบบอีกครั้ง \/ Sign in again/ })).toBeInTheDocument();
  await screen.findByRole('dialog', { name: /เข้าสู่ระบบผู้ดูแล/ }, WAIT);
});

test('session expired on save (403): the page shows AOI auth message, sign-in modal opens', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/topology.php') && body
      ? Promise.resolve(json({ success: false, errors: ['โทเค็นหมดอายุ'] }, 403))
      : undefined;
  await renderShell();
  await openTopology();
  fireEvent.click(tree('newsheet:General'));
  fireEvent.change(await screen.findByLabelText(/ชื่อ Shelf ที่แสดง/, undefined, WAIT), { target: { value: 'F600' } });
  fireEvent.click(screen.getByRole('button', { name: SAVE }));
  await screen.findByText('ต้องเข้าสู่ระบบผู้ดูแลก่อน / Administrator sign-in needed', undefined, WAIT);
  expect(screen.getByText('โทเค็นหมดอายุ')).toBeInTheDocument();
  await screen.findByRole('dialog', { name: /เข้าสู่ระบบผู้ดูแล/ }, WAIT);
});

// ── Master SPI ───────────────────────────────────────────────────────────

test('SPI tab: the console reads and writes the SPI line; no backup button (backups are AOI data)', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/topology.php') && body ? Promise.resolve(json({ success: true, message: 'ok', data: topo.data, topology: topo.topology })) : undefined;
  await renderShell();
  await openTopology();
  fireEvent.click(screen.getByRole('tab', { name: 'SPI' }));
  await waitFor(() => expect(reqs('topology.php', 'GET').at(-1)!.url.searchParams.get('line')).toBe('spi'), WAIT);
  await openTopology();
  expect(screen.queryByRole('button', { name: BM_BTN })).toBeNull();
  fireEvent.click(tree('zone:OldZone'));
  const danger = await screen.findByRole('region', { name: /Danger zone/ }, WAIT);
  fireEvent.click(within(danger).getByRole('button', { name: /เปิดใช้งาน \/ Enable/ }));
  await waitFor(() => expect(posts('topology.php')).toHaveLength(1), WAIT);
  expect(posts('topology.php')[0].url.searchParams.get('line')).toBe('spi');
  expect(posts('topology.php')[0].body).toMatchObject({ action: 'zone_update', zone_key: 'OldZone', is_active: 1 });
});

// ── Backup manager ───────────────────────────────────────────────────────

async function openBackup() {
  fireEvent.click(await screen.findByRole('button', { name: BM_BTN }, WAIT));
  const dlg = await screen.findByRole('dialog', { name: /สำรองและย้อนคืนข้อมูลรายเดือน \/ Data Backup & Time-Machine/ }, WAIT);
  await within(dlg).findByText('ก่อนปรับปรุงข้อมูล', undefined, WAIT);
  return dlg;
}

test('backup: GET mode=list; live data, retention, timeline with filters and download links', async () => {
  await renderShell();
  const dlg = await openBackup();
  expect(reqs('backup.php', 'GET')[0].url.searchParams.get('mode')).toBe('list');
  expect(within(dlg).getByText('ข้อมูลในระบบปัจจุบัน (Live Database)')).toBeInTheDocument();
  expect(within(dlg).getByText('AOI-P1-26-12-125')).toBeInTheDocument();
  expect(within(dlg).getByText(/แสดง/).textContent).toMatch(/แสดง 3 จาก 3 จุดสำรอง/);
  fireEvent.click(within(dlg).getByRole('tab', { name: /Auto รายเดือน/ }));
  expect(within(dlg).queryByText('ก่อนปรับปรุงข้อมูล')).toBeNull();
  expect(within(dlg).getByText('Auto Backup ธันวาคม 2569')).toBeInTheDocument();
  fireEvent.click(within(dlg).getByRole('tab', { name: /ทั้งหมด/ }));
  const dl = within(dlg).getAllByRole('link', { name: /ดาวน์โหลดไฟล์สำรองข้อมูล/ })[0];
  expect(dl.getAttribute('href')).toMatch(/api\/backup\.php\?mode=download&id=3$/);
});

test('backup: commit, settings, delete (inline confirm) POST the AOI actions', async () => {
  override = (u, body) =>
    u.pathname.endsWith('/api/backup.php') && body ? Promise.resolve(json({ ...backupListFx, message: `ok ${String(body.action)}` })) : undefined;
  await renderShell();
  const dlg = await openBackup();
  fireEvent.change(within(dlg).getByRole('textbox', { name: 'ชื่อจุดสำรอง (Commit Message)' }), { target: { value: 'ก่อนลบล็อต' } });
  fireEvent.click(within(dlg).getByRole('button', { name: /สร้างจุดสำรองตอนนี้ \(Commit\)/ }));
  await waitFor(() => expect(posts('backup.php')).toHaveLength(1), WAIT);
  expect(posts('backup.php')[0].body).toMatchObject({ action: 'create', title: 'ก่อนลบล็อต' });

  fireEvent.click(within(dlg).getByRole('button', { name: '24 เดือน' }));
  await waitFor(() => expect(posts('backup.php')).toHaveLength(2), WAIT);
  expect(posts('backup.php')[1].body).toMatchObject({ action: 'update_settings', retention_months: 24, auto_monthly_enabled: true });

  fireEvent.click(within(dlg).getAllByRole('button', { name: 'ลบจุดสำรองนี้' })[0]);
  const confirm = within(dlg).getByRole('group', { name: 'ยืนยันการลบจุดสำรอง' });
  fireEvent.click(within(confirm).getByRole('button', { name: 'ลบจริง' }));
  await waitFor(() => expect(posts('backup.php')).toHaveLength(3), WAIT);
  expect(posts('backup.php')[2].body).toMatchObject({ action: 'delete', id: 3 });
});

test('backup: diff (GET mode=diff&id=) then restore -> POST restore, window closes, page data reloads', async () => {
  const seen = vi.fn();
  const off = onDataChanged(seen);
  override = (u, body) =>
    u.pathname.endsWith('/api/backup.php') && body?.action === 'restore'
      ? Promise.resolve(json({ ...backupListFx, message: 'ย้อนข้อมูลสำเร็จ' }))
      : undefined;
  await renderShell();
  const dlg = await openBackup();
  const bootCalls = reqs('bootstrap.php').length;
  fireEvent.click(within(dlg).getAllByRole('button', { name: /เปรียบเทียบ \/ กู้คืน/ })[0]);
  await within(dlg).findByText('+1 บอร์ด', undefined, WAIT);
  const diffReq = reqs('backup.php', 'GET').at(-1)!.url;
  expect(diffReq.searchParams.get('mode')).toBe('diff');
  expect(diffReq.searchParams.get('id')).toBe('3');
  expect(within(dlg).getByText('status: "D" → "G"')).toBeInTheDocument();
  fireEvent.click(within(dlg).getByRole('button', { name: /ยืนยันย้อนข้อมูลกลับไปยังจุดนี้ \/ Restore Data Now/ }));
  await waitFor(() => expect(posts('backup.php')[0]?.body).toMatchObject({ action: 'restore', id: 3 }), WAIT);
  await waitFor(() => expect(screen.queryByRole('dialog', { name: /Data Backup & Time-Machine/ })).toBeNull(), WAIT);
  expect(flash).toHaveBeenCalledWith('ok', 'ย้อนข้อมูลสำเร็จ');
  await waitFor(() => expect(reqs('bootstrap.php').length).toBe(bootCalls + 1), WAIT);
  expect(seen).toHaveBeenCalled();
  off();
});
