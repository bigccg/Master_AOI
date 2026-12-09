// AOI Program Tracker (programs.html) — AOI programs.php: KPI cards, command
// bar (search, filters, saved views, chips, rows per page), stage
// guide, programs table (4-stage stepper, Master Samples, technician, remark),
// paging, undo toast. Data from the fixtures captured from the live AOI.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import bootPrograms from '@/test/fixtures/bootstrap-programs.json';
import programsFx from '@/test/fixtures/programs.json';
import { BootstrapGate, BootstrapProvider } from '@/aoi/BootstrapContext';
import { LIVE_SYNC_INTERVAL_MS } from '@/aoi/useLiveSync';
import ProgramsPage from '@/views/Programs/main/Page';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

type Fx = typeof programsFx;
let fetchMock: ReturnType<typeof vi.fn>;
let programs: Fx;
// per-test hook for one endpoint (undefined = default answer)
let override: (u: URL, init?: RequestInit) => Promise<Response> | undefined;

const calls = (endpoint: string) =>
  fetchMock.mock.calls.filter(([u]) => new URL(String(u), 'http://x').pathname.endsWith(`/api/${endpoint}`));
const getCalls = () => calls('programs.php').map(([u]) => Object.fromEntries(new URL(String(u), 'http://x').searchParams));
const lastGet = () => getCalls().at(-1)!;
const postBodies = (endpoint: string) => calls(endpoint).map(([, init]) => JSON.parse(String((init as RequestInit).body)));

const ROW0 = programsFx.data[0]; // id 526 SYAZ-367MS-0C,1C F-Side, all stages 0, version 1
const programAfter = (patch: Record<string, unknown>) => ({ ...ROW0, ...patch, version: ROW0.version + 1 });

beforeEach(() => {
  localStorage.clear();
  programs = structuredClone(programsFx);
  override = () => undefined;
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    const special = override(u, init);
    if (special) return special;
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(bootPrograms));
    if (u.pathname.endsWith('/api/programs.php')) return Promise.resolve(json(programs));
    if (u.pathname.endsWith('/api/program_stage.php')) {
      const b = JSON.parse(String(init?.body));
      if (b.action === 'stage') {
        return Promise.resolve(json({ success: true, audit_id: 77, program: programAfter({ [`stage_${b.stage}`]: b.status, [`stage_${b.stage}_by`]: b.operator }), kpi: { ...programs.kpi, complete: 1 }, owners: programs.owners, operators: programs.operators }));
      }
      if (b.action === 'meta') {
        return Promise.resolve(json({ success: true, audit_id: 78, program: programAfter(b), owners: programs.owners, operators: programs.operators }));
      }
      return Promise.resolve(json({ success: true, name: b.name, owners: programs.owners, operators: [...programs.operators, { name: b.name, count: 0 }] }));
    }
    if (u.pathname.endsWith('/api/program_undo.php')) {
      return Promise.resolve(json({ success: true, program: { ...ROW0, version: 3 }, kpi: programs.kpi }));
    }
    return Promise.reject(new Error(`unexpected ${u.pathname}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

let currentSearch = '';
const LocationProbe = () => {
  currentSearch = useLocation().search;
  return null;
};
const urlQuery = () => Object.fromEntries(new URLSearchParams(currentSearch).entries());
const URL_WAIT = { timeout: 5000 };
vi.setConfig({ testTimeout: 20_000 });

async function renderPrograms(url = '/programs.html') {
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[url]}>
        <BootstrapProvider page="programs">
          <BootstrapGate>
            <ProgramsPage />
          </BootstrapGate>
        </BootstrapProvider>
        <LocationProbe />
      </MemoryRouter>
    </StrictMode>,
  );
  // first render of the page (MUI, lazy modules) under a busy parallel suite can take over 1 s
  await waitFor(() => expect(view.container.querySelector('tr[data-id="526"]')).toBeInTheDocument(), { timeout: 10_000 });
  return view;
}

const row = (c: HTMLElement, id: number) => c.querySelector(`tr[data-id="${id}"]`) as HTMLElement;
const stageCell = (c: HTMLElement, id: number, n: number) =>
  row(c, id).querySelector(`[data-stage-num="${n}"]`) as HTMLElement;

describe('AOI Program Tracker', () => {
  it('KPI cards show the kpi of api/programs.php', async () => {
    programs.kpi = { ...programs.kpi, total: 474, complete: 12, pct_complete: 3, wait_master: 5, queued: 450, overdue: 7, omron: 400, yamaha: 70, tri: 4 };
    const { container } = await renderPrograms();
    const byId = (id: string) => container.querySelector(`#${id}`) as HTMLElement;
    expect(byId('kpi-num-total')).toHaveTextContent('474');
    expect(byId('kpi-breakdown-mach')).toHaveTextContent('OMRON 400 · YAMAHA 70 · TRI 4');
    expect(byId('kpi-num-complete')).toHaveTextContent('12');
    expect(byId('kpi-pct-complete')).toHaveTextContent('3%');
    expect(byId('kpi-num-wait-master')).toHaveTextContent('5');
    expect(byId('kpi-num-queued')).toHaveTextContent('450');
    expect(byId('kpi-num-overdue')).toHaveTextContent('7');
    expect(screen.getByText('Overdue (ค้าง > 14 วัน)')).toBeInTheDocument();
  });

  it('first load asks api/programs.php like buildProgApiUrl (newest update first) and reads filters from the URL', async () => {
    await renderPrograms('/programs.html?machine=YAMAHA%20(3D)&status=overdue&page=2&limit=10&sort=product&dir=asc');
    expect(lastGet()).toEqual({ machine: 'YAMAHA (3D)', status: 'overdue', sort: 'updated_at', dir: 'desc', limit: '10', offset: '10' });
    expect(screen.getByLabelText('กรองตามเครื่อง')).toHaveValue('YAMAHA (3D)');
    // old ?sort= / ?dir= links are dropped from the URL
    await waitFor(() => expect(urlQuery()).toEqual({ machine: 'YAMAHA (3D)', status: 'overdue', page: '2', limit: '10' }), URL_WAIT);
  });

  it('owners come from the bootstrap (page=programs) into the operator filter', async () => {
    await renderPrograms();
    expect(calls('bootstrap.php').map(([u]) => new URL(String(u), 'http://x').searchParams.get('page'))).toContain('programs');
    const sel = screen.getByLabelText('กรองตามผู้ทำ');
    const opts = within(sel).getAllByRole('option').map((o) => o.textContent);
    expect(opts.slice(0, 3)).toEqual(['ผู้ทำ: ทั้งหมด', '-- ยังไม่มอบหมาย --', 'ADISAK']);
  });

  it('a filter reloads from page 1, shows its chip, lights its saved view and updates the URL and the Export link', async () => {
    await renderPrograms('/programs.html?page=3');
    fireEvent.change(screen.getByLabelText('กรองตามสถานะ'), { target: { value: 'overdue' } });
    await waitFor(() => expect(lastGet()).toMatchObject({ status: 'overdue', offset: '0' }));
    expect(screen.getByText('สถานะ: ค้างนาน > 14 วัน')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ค้างนาน > 14 วัน' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() => expect(urlQuery()).toEqual({ status: 'overdue' }), URL_WAIT);
    const exp = screen.getByRole('link', { name: /ส่งออก \/ Export/ });
    const href = new URL(exp.getAttribute('href')!, 'http://x');
    expect(href.pathname).toMatch(/\/api\/programs\.php$/);
    expect(Object.fromEntries(href.searchParams)).toEqual({ status: 'overdue', export: '1' });

    // remove the chip -> back to all
    fireEvent.click(screen.getByRole('button', { name: 'ลบตัวกรอง สถานะ: ค้างนาน > 14 วัน' }));
    await waitFor(() => expect(lastGet().status).toBeUndefined());
    expect(screen.getByRole('button', { name: 'ทั้งหมด' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('saved view "ยังไม่มอบหมาย" filters owner=unassigned; clear filters resets everything', async () => {
    await renderPrograms();
    fireEvent.click(screen.getByRole('button', { name: 'ยังไม่มอบหมาย' }));
    await waitFor(() => expect(lastGet()).toMatchObject({ owner: 'unassigned' }));
    fireEvent.change(screen.getByLabelText('กรองตามขั้นที่ค้าง'), { target: { value: '2' } });
    await waitFor(() => expect(lastGet()).toMatchObject({ owner: 'unassigned', stage: '2' }));
    fireEvent.click(screen.getByRole('button', { name: 'ล้างตัวกรองทั้งหมด' }));
    await waitFor(() => expect(lastGet()).toEqual({ sort: 'updated_at', dir: 'desc', limit: '50', offset: '0' }));
  });

  it('search is debounced 200 ms and sent as q', async () => {
    await renderPrograms();
    const before = getCalls().length;
    fireEvent.change(screen.getByLabelText('ค้นหา Product, Shelf หรือผู้ทำ'), { target: { value: 'SYAZ' } });
    expect(getCalls().length).toBe(before);
    await waitFor(() => expect(lastGet()).toMatchObject({ q: 'SYAZ', offset: '0' }));
  });

  it('rows per page and paging change limit / offset', async () => {
    programs.total = 474;
    programs.pages = 10;
    await renderPrograms();
    expect(screen.getByText(/จาก 474 รายการ/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Go to page 2' }));
    await waitFor(() => expect(lastGet()).toMatchObject({ limit: '50', offset: '50' }));
    fireEvent.change(screen.getByLabelText('จำนวนแถวต่อหน้า'), { target: { value: 'ALL' } });
    await waitFor(() => expect(lastGet().limit).toBe('all'));
    expect(lastGet().offset).toBeUndefined();
  });

  it('the table shows the AOI cells: side, machine, Master Samples pill, shelf, technician, overdue badge', async () => {
    const { container } = await renderPrograms();
    const r = row(container, 526);
    expect(within(r).getByText('SYAZ-367MS-0C,1C')).toBeInTheDocument();
    expect(within(r).getByTitle('F-Side')).toHaveTextContent('F');
    expect(within(r).getByTitle('OMRON (2D)')).toHaveTextContent('2D');
    expect(within(r).getByText('Defect')).toHaveAttribute('title', 'Defect 1 แผ่น · CA100');
    expect(within(row(container, 525)).getByText('Good+Defect')).toBeInTheDocument();
    expect(within(r).getByText('CA100')).toBeInTheDocument();
    expect(within(r).getByRole('button', { name: /^ระบุผู้ทำ$/ })).toBeInTheDocument();
    expect(within(r).getByText(`ค้าง ${ROW0.overdue_days} วัน`)).toBeInTheDocument();
    expect(stageCell(container, 526, 1)).toHaveAttribute('aria-label', 'ขั้น 1 · Capture P/D · ยังไม่ได้ทำ · ยังไม่ระบุผู้ทำ · ยังไม่บันทึกเวลา');
  });

  it('clicking a stage asks first; confirm POSTs api/program_stage.php, then the undo toast POSTs api/program_undo.php', async () => {
    localStorage.setItem('aoi_prog_user', 'METEE');
    const { container } = await renderPrograms();
    fireEvent.click(stageCell(container, 526, 1));
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByText('ยืนยันว่าขั้นนี้เสร็จสมบูรณ์?')).toBeInTheDocument();
    expect(within(dlg).getByText('บันทึกในชื่อ METEE')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: /ยืนยัน เสร็จแล้ว/ }));

    await waitFor(() => expect(postBodies('program_stage.php')).toHaveLength(1));
    expect(postBodies('program_stage.php')[0]).toEqual({
      csrf: bootPrograms.data.csrfToken, action: 'stage', id: 526, stage: 1, status: 2, version: 1, operator: 'METEE', note: null,
    });
    expect(await screen.findByText('อัปเดตขั้น 1 (Capture P/D) สำเร็จ')).toBeInTheDocument();
    expect(screen.getByText('SYAZ-367MS-0C,1C · F-Side → เสร็จสมบูรณ์')).toBeInTheDocument();
    await waitFor(() => expect(stageCell(container, 526, 1)).toHaveAttribute('data-status-val', '2'));
    expect(container.querySelector('#kpi-num-complete')).toHaveTextContent('1');

    // the toast is aria-hidden while the confirm dialog's exit transition runs
    fireEvent.click(await screen.findByRole('button', { name: /เลิกทำ/ }, { timeout: 3000 }));
    await waitFor(() => expect(postBodies('program_undo.php')).toEqual([
      { csrf: bootPrograms.data.csrfToken, program_id: 526, audit_id: 77, operator: 'METEE' },
    ]));
    expect(await screen.findByText('เลิกทำสำเร็จ')).toBeInTheDocument();
    await waitFor(() => expect(stageCell(container, 526, 1)).toHaveAttribute('data-status-val', '0'));
  });

  it('Ctrl+Z runs the pending undo', async () => {
    const { container } = await renderPrograms();
    fireEvent.click(stageCell(container, 526, 2));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /ยืนยัน/ }));
    await screen.findByText('อัปเดตขั้น 2 (Make Good/Sheet) สำเร็จ');
    fireEvent.keyDown(document.body, { key: 'z', ctrlKey: true });
    await waitFor(() => expect(postBodies('program_undo.php')).toHaveLength(1));
  });

  it('skipping earlier stages warns in the confirm; cancel saves nothing', async () => {
    const { container } = await renderPrograms();
    fireEvent.click(stageCell(container, 526, 3));
    const dlg = await screen.findByRole('alertdialog');
    expect(within(dlg).getByText('ขั้น 1, 2 ยังไม่เสร็จ — ยืนยันว่าจะทำขั้น 3 ข้ามลำดับ?')).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole('button', { name: /ยกเลิก/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(calls('program_stage.php')).toHaveLength(0);
  });

  it('a version conflict (409) rolls back and offers "โหลดข้อมูลใหม่"', async () => {
    override = (u) =>
      u.pathname.endsWith('/api/program_stage.php')
        ? Promise.resolve(json({ success: false, conflict: true, status_code: 409, errors: ['x'] }, 409))
        : undefined;
    const { container } = await renderPrograms();
    fireEvent.click(stageCell(container, 526, 1));
    fireEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: /ยืนยัน/ }));
    expect(await screen.findByText('ข้อมูลถูกแก้ไขโดยผู้อื่น')).toBeInTheDocument();
    expect(stageCell(container, 526, 1)).toHaveAttribute('data-status-val', '0');
    const before = getCalls().length;
    fireEvent.click(await screen.findByRole('button', { name: 'โหลดข้อมูลใหม่' }, { timeout: 3000 }));
    await waitFor(() => expect(getCalls().length).toBe(before + 1));
  });

  it('technician: pick an operator -> meta POST with owner, remembered as the current user', async () => {
    const { container } = await renderPrograms();
    fireEvent.click(within(row(container, 526)).getByRole('button', { name: /^ระบุผู้ทำ$/ }));
    const pop = await screen.findByRole('dialog', { name: 'เลือกหรือเพิ่มผู้ทำ' });
    fireEvent.click(within(pop).getByRole('option', { name: /METEE/ }));
    await waitFor(() => expect(postBodies('program_stage.php')).toHaveLength(1));
    expect(postBodies('program_stage.php')[0]).toMatchObject({ action: 'meta', id: 526, owner: 'METEE', version: 1, operator: 'METEE' });
    expect(localStorage.getItem('aoi_prog_user')).toBe('METEE');
    expect(await screen.findByText('อัปเดตผู้ทำสำเร็จ')).toBeInTheDocument();
  });

  it('technician: typing a new name offers "เก็บไว้" (add_operator) without assigning', async () => {
    const { container } = await renderPrograms();
    fireEvent.click(within(row(container, 526)).getByRole('button', { name: /^ระบุผู้ทำ$/ }));
    const pop = await screen.findByRole('dialog', { name: 'เลือกหรือเพิ่มผู้ทำ' });
    fireEvent.change(within(pop).getByPlaceholderText('ค้นหา หรือพิมพ์ชื่อเพื่อเพิ่มใหม่…'), { target: { value: 'NEWBIE' } });
    fireEvent.click(within(pop).getByRole('button', { name: /เก็บไว้/ }));
    await waitFor(() => expect(postBodies('program_stage.php')[0]).toMatchObject({ action: 'add_operator', name: 'NEWBIE' }));
    expect(await screen.findByText('บันทึกตัวเลือกสำเร็จ')).toBeInTheDocument();
  });

  it('remark: edit in a dialog -> meta POST with note', async () => {
    const { container } = await renderPrograms();
    fireEvent.click(within(row(container, 526)).getByTitle('คลิกเพื่อแก้ไขหมายเหตุ'));
    const dlg = await screen.findByRole('dialog', { name: 'แก้ไขหมายเหตุสำหรับ SYAZ-367MS-0C,1C (F-Side):' });
    fireEvent.change(within(dlg).getByRole('textbox'), { target: { value: '  รอ jig  ' } });
    fireEvent.click(within(dlg).getByRole('button', { name: 'บันทึก' }));
    await waitFor(() => expect(postBodies('program_stage.php')[0]).toMatchObject({ action: 'meta', id: 526, note: 'รอ jig' }));
    expect(await screen.findByText('บันทึกหมายเหตุสำเร็จ')).toBeInTheDocument();
  });

  it('never creates programs: no api/program_save.php or api/program_bulk.php, no Quick Add', async () => {
    await renderPrograms();
    expect(screen.queryByText(/Quick Add/)).not.toBeInTheDocument();
    expect(calls('program_save.php')).toHaveLength(0);
    expect(calls('program_bulk.php')).toHaveLength(0);
  });

  it('empty and error states use the AOI texts', async () => {
    programs.data = [];
    programs.total = 0;
    const view = render(
      <MemoryRouter initialEntries={['/programs.html?machine=TRI%20INNOVATION']}>
        <BootstrapProvider page="programs"><BootstrapGate><ProgramsPage /></BootstrapGate></BootstrapProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('ยังไม่มีโปรแกรมที่ตรงกับตัวกรอง')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /เปิดหน้า Master Board/ })).toBeInTheDocument();
    expect(screen.getByText('ไม่พบรายการที่ตรงกับเงื่อนไข')).toBeInTheDocument();
    view.unmount();

    programs = structuredClone(programsFx);
    override = (u) => (u.pathname.endsWith('/api/programs.php') ? Promise.resolve(new Response('oops', { status: 500 })) : undefined);
    render(
      <MemoryRouter initialEntries={['/programs.html']}>
        <BootstrapProvider page="programs"><BootstrapGate><ProgramsPage /></BootstrapGate></BootstrapProvider>
      </MemoryRouter>,
    );
    expect(await screen.findByText('โหลดข้อมูลโปรแกรมไม่สำเร็จ')).toBeInTheDocument();
    override = () => undefined;
    fireEvent.click(screen.getByRole('button', { name: /โหลดข้อมูลใหม่/ }));
    expect(await screen.findByText('SYAZ-367MS-0C,1C')).toBeInTheDocument();
  });

  it('live sync (20 s) refetches the same query in place, without the loading skeleton', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { container } = await renderPrograms('/programs.html?owner=unassigned');
    const before = getCalls().length;
    programs.data = programs.data.map((r) => (r.id === 526 ? { ...r, stage_1: 2 } : r));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_SYNC_INTERVAL_MS + 10);
    });
    await waitFor(() => expect(getCalls().length).toBe(before + 1));
    expect(lastGet()).toMatchObject({ owner: 'unassigned' });
    await waitFor(() => expect(stageCell(container, 526, 1)).toHaveAttribute('data-status-val', '2'));
    expect(container.querySelector('[data-skeleton]')).toBeNull();
  });

  it('stage tooltip opens outside the table (portal), not as a CSS tooltip clipped under the sticky header', async () => {
    const { container } = await renderPrograms();
    const cell = stageCell(container, 526, 1);
    expect(cell).not.toHaveClass('tooltip');
    expect(cell).not.toHaveAttribute('data-tip');
    fireEvent.mouseOver(cell);
    const tip = await screen.findByRole('tooltip', {}, { timeout: 3000 });
    expect(tip).toHaveTextContent('ขั้น 1 · Capture P/D · ยังไม่ได้ทำ · ยังไม่ระบุผู้ทำ · ยังไม่บันทึกเวลา');
    expect(container.querySelector('#prog-table')!.contains(tip)).toBe(false);
  });

  it('table is easy to read: no faded (soft) badges, no tinted overdue rows, readable text', async () => {
    const { container } = await renderPrograms();
    const body = container.querySelector('#prog-table tbody') as HTMLElement;
    // soft badges = pale text on a pale fill; faded idle stage numbers / dates
    expect(body.querySelectorAll('.badge-soft')).toHaveLength(0);
    expect(body.querySelectorAll('[class*="text-base-content/50"], [class*="text-base-content/60"]')).toHaveLength(0);
    // every fixture row is overdue: it is marked on the Product cell, the row itself is not tinted pink
    const r = row(container, 526);
    expect(r).toHaveAttribute('data-overdue', 'true');
    expect(within(row(container, 525)).getByText('Good+Defect')).toHaveClass('badge-warning');
    expect(within(r).getByText('Defect')).toHaveClass('badge-error');
    expect(within(r).getByText('SYAZ-367MS-0C,1C')).toHaveClass('text-sm');
    expect(within(r).getByText(`ค้าง ${ROW0.overdue_days} วัน`)).toHaveClass('badge-error');
  });

  it('no row-height switch: rows are always "สบายตา" (comfortable), whatever is stored', async () => {
    localStorage.setItem('aoi_prog_density', 'compact');
    const { container } = await renderPrograms();
    expect(screen.queryByTitle('สลับความสูงแถว (กะทัดรัด / มาตรฐาน / สบายตา)')).not.toBeInTheDocument();
    expect(container.querySelector('#prog-density-label')).toBeNull();
    expect(row(container, 526)).toHaveAttribute('data-density', 'comfortable');
  });

  it('stage guide collapses and remembers it (aoiProgGuideCollapsed)', async () => {
    await renderPrograms();
    const btn = screen.getByRole('button', { name: /วิธีอ่านสถานะ 4 ขั้นตอน/ });
    expect(btn).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('ถ่ายภาพชิ้นงาน P/D')).toBeInTheDocument();
    fireEvent.click(btn);
    expect(btn).toHaveAttribute('aria-expanded', 'false');
    expect(localStorage.getItem('aoiProgGuideCollapsed')).toBe('1');
  });
});
