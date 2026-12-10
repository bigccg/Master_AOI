// Master Board, read side — AOI index.php sections: KPI cards, zone / shelf
// selectors, filters, data table + pagination, Defect Matrix, rack map.
// Data from the fixtures captured from the live AOI (src/test/fixtures/*.json).
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import sheetAll from '@/test/fixtures/sheet_data-all.json';
import sheetOne from '@/test/fixtures/sheet_data-sheet.json';
import boardsAll from '@/test/fixtures/boards-all.json';
import boardsSheet from '@/test/fixtures/boards-sheet.json';
import boardsMatrix from '@/test/fixtures/boards-matrix.json';
import { BootstrapGate, BootstrapProvider } from '@/aoi/BootstrapContext';
import { ALL_SIZE_INSERT_MSG, ALL_ZONES_INSERT_MSG } from '@/aoi/messages';
import { LIVE_SYNC_INTERVAL_MS } from '@/aoi/useLiveSync';
import { MSG } from '@/aoi/messages';
import { LOAD_TIMEOUT_MS } from '@/views/MasterBoard/hooks/latestRequest';
import MasterBoardPage from '@/views/MasterBoard/main/Page';

const flash = vi.hoisted(() => vi.fn());
vi.mock('@/aoi/flash', () => ({ showFlash: flash }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let boot: typeof bootBoard;
let boardsFor: (q: URLSearchParams) => unknown;
// per-test hook: answer a request differently (hold it, fail it); undefined = default fixtures
let override: (u: URL, init?: RequestInit) => Promise<Response> | undefined;

const calls = (endpoint: string) =>
  fetchMock.mock.calls
    .map(([u]) => new URL(String(u), 'http://x'))
    .filter((u) => u.pathname.endsWith(`/api/${endpoint}`));
const params = (u: URL) => Object.fromEntries(u.searchParams.entries());
const tableCalls = () => calls('boards.php').filter((u) => !u.searchParams.has('matrix'));
const lastTableCall = () => params(tableCalls().at(-1)!);

beforeEach(() => {
  flash.mockReset();
  boot = structuredClone(bootBoard);
  boardsFor = (q) => (q.get('zone') === 'ALL' ? boardsAll : boardsSheet);
  override = () => undefined;
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    const q = u.searchParams;
    const special = override(u, init);
    if (special) return special;
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(boot));
    if (u.pathname.endsWith('/api/sheet_data.php')) {
      if (q.get('zone') === 'ALL') return Promise.resolve(json(sheetAll));
      const data = { ...sheetOne.data, zone: q.get('zone'), sheet: q.get('sheet') };
      return Promise.resolve(json({ ...sheetOne, data }));
    }
    if (u.pathname.endsWith('/api/boards.php')) {
      if (q.get('matrix') === '1') return Promise.resolve(json(boardsMatrix));
      return Promise.resolve(json(boardsFor(q)));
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
// React Router applies location changes in a startTransition, which a busy
// test run (the whole suite in parallel) can hold back past waitFor's 1 s default.
const URL_WAIT = { timeout: 5000 };
// The whole page (MUI DataGrid, Tabs, Recharts rack / matrix charts) renders in
// jsdom under StrictMode; a test that waits for two URL updates needs more than
// vitest's 5 s default even when nothing is stuck.
vi.setConfig({ testTimeout: 20_000 });

async function renderBoard(url: string) {
  const view = render(
    <StrictMode><MemoryRouter initialEntries={[url]}>
      <BootstrapProvider page="board">
        <BootstrapGate>
          <MasterBoardPage />
        </BootstrapGate>
      </BootstrapProvider>
      <LocationProbe />
    </MemoryRouter></StrictMode>,
  );
  await waitFor(() => expect(view.container.querySelector('#kpi-total')).toBeInTheDocument());
  return view;
}

const byId = (c: HTMLElement, id: string) => c.querySelector(`#${id}`) as HTMLElement;

describe('Master Board (read)', () => {
  it('KPI cards show the sheet data of the selected zone / shelf', async () => {
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const k = sheetOne.data.kpi;
    await waitFor(() => expect(byId(container, 'kpi-total')).toHaveTextContent(String(k.total)));
    expect(byId(container, 'kpi-shelf-range')).toHaveTextContent(k.shelf_range);
    expect(byId(container, 'kpi-good')).toHaveTextContent(String(k.g));
    expect(byId(container, 'kpi-pct-good')).toHaveTextContent(`${k.pct_g}% of section`);
    expect(byId(container, 'kpi-defect')).toHaveTextContent(String(k.d));
    expect(byId(container, 'kpi-mixed')).toHaveTextContent(String(k.gd));
    expect(byId(container, 'kpi-util-title')).toHaveTextContent(`Rack A Utilization (${k.used}/${k.capacity})`);
    expect(byId(container, 'kpi-util-text')).toHaveTextContent(`${k.util}%`);
    expect(byId(container, 'kpi-util-bar')).toHaveAttribute('value', String(k.util));
    expect(screen.getByText('Total Boards (ทั้งหมด)')).toBeInTheDocument();
  });

  it('picking a shelf loads api/sheet_data.php?zone=&sheet= and keeps zone / sheet out of the URL', async () => {
    await renderBoard('/index.html');
    // bootstrap's zone / sheet, then syncBrowserUrl()
    await waitFor(() => expect(urlQuery()).toEqual({}), URL_WAIT);
    const shelfTabs = screen.getByRole('tablist', { name: 'เลือก Shelf / Select Shelf' });
    expect(within(shelfTabs).getByRole('tab', { name: 'B200 (27)' })).toBeInTheDocument();
    expect(within(shelfTabs).getByRole('tab', { name: /^ทุกขนาด \(All Size Magazine\)/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(within(shelfTabs).getByRole('tab', { name: /^A150 / }));
    await waitFor(() =>
      expect(calls('sheet_data.php').map(params)).toContainEqual({ zone: 'General', sheet: 'A150_Gen' }),
    );
    await waitFor(() => expect(urlQuery()).toEqual({}), URL_WAIT);
    await waitFor(() => expect(lastTableCall()).toMatchObject({ zone: 'General', sheet: 'A150_Gen', offset: '0' }));

    // zone switch: the shelf falls back to All Size Magazine of the new zone
    fireEvent.change(screen.getByRole('combobox', { name: 'โซน / Zone:' }), { target: { value: 'AIXZ' } });
    await waitFor(() => expect(urlQuery()).toEqual({}), URL_WAIT);
    await waitFor(() => expect(calls('sheet_data.php').map(params)).toContainEqual({ zone: 'AIXZ', sheet: 'ALL' }));
  });

  it('search and filters send the same api/boards.php query as AOI table loader (buildApiUrl)', async () => {
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    await waitFor(() =>
      expect(lastTableCall()).toEqual({ zone: 'General', sheet: 'A150_Gen', limit: '10', offset: '0' }),
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'ค้นหา Product Model' }), { target: { value: ' CACZ ' } });
    await waitFor(() =>
      expect(lastTableCall()).toEqual({ zone: 'General', sheet: 'A150_Gen', search: 'CACZ', limit: '10', offset: '0' }),
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'กรองตามสถานะบอร์ด / Filter by Board Status' }), {
      target: { value: 'D' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'กรองตามชั้นวาง / Filter by Shelf' }), {
      target: { value: 'M2' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'กรองตามประเภทบอร์ด / Filter by Board Type' }), {
      target: { value: 'Aluminum' },
    });
    const now = new Date();
    const expectedMonth = `${now.getFullYear()}-10`;
    fireEvent.click(screen.getByRole('button', { name: 'กรองตามช่วงเวลา / Filter by Period' }));
    fireEvent.click(screen.getByRole('button', { name: /ตุลาคม/ }));
    fireEvent.change(screen.getByRole('combobox', { name: 'ตัวกรองอื่นๆ / Filter by Other' }), {
      target: { value: 'Bare' },
    });
    await waitFor(() =>
      expect(lastTableCall()).toEqual({
        zone: 'General',
        sheet: 'A150_Gen',
        search: 'CACZ',
        shelf: 'M2',
        period: expectedMonth,
        board_type: 'Aluminum',
        status: 'D',
        other: 'Bare',
        limit: '10',
        offset: '0',
      }),
    );
    await waitFor(() => expect(urlQuery()).toEqual({}), URL_WAIT);

    // Clear filters: back to the bare query
    fireEvent.click(screen.getByTitle('ล้างตัวกรองทั้งหมด / Clear Filters'));
    await waitFor(() =>
      expect(lastTableCall()).toEqual({ zone: 'General', sheet: 'A150_Gen', limit: '10', offset: '0' }),
    );
    await waitFor(() => expect(urlQuery()).toEqual({}), URL_WAIT);
    expect(screen.getByRole('textbox', { name: 'ค้นหา Product Model' })).toHaveValue('');
  });

  it('table rows and pagination use perPage from the bootstrap', async () => {
    boot.data.perPage = 50;
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: '50', offset: '0' }));
    expect(screen.getByRole('combobox', { name: 'Rows per page' })).toHaveValue('50');
    const first = boardsSheet.data[0];
    expect(await screen.findByText(first[2])).toBeInTheDocument();
    const footer = document.getElementById('pagination-footer')!;
    expect(footer).toHaveTextContent(`Showing 1 to 50 of ${boardsSheet.total} results`);
    fireEvent.click(within(footer).getByRole('button', { name: 'Page 2' }));
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: '50', offset: '50' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: 'all' } });
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: 'all' }));
    expect(lastTableCall()).not.toHaveProperty('offset');
  });

  it('DataGrid paging: next / previous page map 0-based grid pages to AOI offset / limit', async () => {
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const footer = () => document.getElementById('pagination-footer')!;
    await waitFor(() => expect(footer()).toHaveTextContent(`Showing 1 to 10 of ${boardsSheet.total} results`));
    expect(document.querySelector('#table-wrapper .MuiDataGrid-root')).toBeInTheDocument();
    fireEvent.click(within(footer()).getByRole('button', { name: 'Next page' }));
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: '10', offset: '10' }));
    await waitFor(() => expect(footer()).toHaveTextContent('Showing 11 to 20'));
    fireEvent.click(within(footer()).getByRole('button', { name: 'Previous page' }));
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: '10', offset: '0' }));
    // 500 rows per page goes past the MIT DataGrid's own 100-row cap: still sent as AOI asks
    fireEvent.change(screen.getByRole('combobox', { name: 'Rows per page' }), { target: { value: '500' } });
    await waitFor(() => expect(lastTableCall()).toMatchObject({ limit: '500', offset: '0' }));
  });

  it('rack map (Recharts): one chart per Magazine, every shelf a cell coloured by status', async () => {
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const rack = await waitFor(() => {
      const el = byId(container, 'rack-map');
      expect(el).toBeInTheDocument();
      expect(el.querySelectorAll('[data-mag]').length).toBe(sheetOne.data.rack.magazines.length);
      return el;
    });
    // each Magazine is a Recharts chart
    expect(rack.querySelectorAll('[data-mag] svg.recharts-surface').length).toBe(sheetOne.data.rack.magazines.length);
    const shelves = sheetOne.data.rack.magazines.flatMap((m) => m.shelves);
    const occupied = shelves.filter((s) => s.occupied);
    expect(rack.querySelectorAll('[data-slot][data-occupied="true"]').length).toBe(occupied.length);
    expect(rack.querySelectorAll('[data-slot][data-occupied="false"]').length).toBe(shelves.length - occupied.length);
    const s1 = occupied[0];
    const cell = rack.querySelector(`[data-slot="${s1.shelf}"]`)!;
    expect(cell).toHaveAttribute('role', 'button');
    expect(cell).toHaveAttribute('aria-label', `${s1.shelf} · ${s1.data!.code} · ${s1.data!.product} · ${s1.status}`);
    expect(cell).toHaveAttribute('data-status', s1.status);
    const free = shelves.find((s) => !s.occupied)!;
    expect(rack.querySelector(`[data-slot="${free.shelf}"]`)).toHaveAttribute('aria-label', `${free.shelf} · Empty`);
    expect(rack.querySelector(`[data-slot="${free.shelf}"]`)).toHaveAttribute('data-status', 'empty');
    expect(byId(container, 'rack-header-counter')).toHaveTextContent(
      `${sheetOne.data.rack.used_shelves}/${sheetOne.data.rack.capacity}`,
    );
    expect(within(rack).getByText(sheetOne.data.rack.magazines[0].title)).toBeInTheDocument();
    // a shelf view has no Defect Matrix
    expect(byId(container, 'defect-matrix')).toBeNull();
  });

  it('All Size Magazine of a zone: link to the Defect Matrix page (no matrix load), no rack; Add Board blocked with ALL_SIZE_INSERT_MSG', async () => {
    const { container } = await renderBoard('/index.html?zone=General&sheet=ALL');
    const link = byId(container, 'defect-matrix-link');
    expect(link).toHaveTextContent('โซน General');
    expect(within(link).getByRole('link', { name: /เปิด Defect Matrix/ })).toHaveAttribute('href', '/defect_matrix.html?zone=General');
    expect(byId(container, 'defect-matrix')).toBeNull();
    expect(calls('boards.php').some((u) => u.searchParams.has('matrix'))).toBe(false);
    expect(byId(container, 'rack-map')).toBeNull();
    const add = screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' });
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('title', ALL_SIZE_INSERT_MSG);
  });

  it('All Zones: no rack map, Zone column, Add Board blocked with ALL_ZONES_INSERT_MSG (Review Focus 5)', async () => {
    const { container } = await renderBoard('/index.html?zone=ALL');
    await waitFor(() => expect(byId(container, 'kpi-total')).toHaveTextContent(String(sheetAll.data.kpi.total)));
    expect(byId(container, 'kpi-util-title')).toHaveTextContent('All Sheets Utilization');
    expect(byId(container, 'rack-map')).toBeNull();
    const add = screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' });
    expect(add).toBeDisabled();
    expect(add).toHaveAttribute('title', ALL_ZONES_INSERT_MSG);
    const shelfTabs = screen.getByRole('tablist', { name: 'เลือก Shelf / Select Shelf' });
    const allTab = await within(shelfTabs).findByRole('tab', {
      name: `ทุกขนาด (All Size Magazine) (${sheetAll.data.tab_counts.ALL})`,
    });
    expect(allTab).toBeDisabled();
    expect(allTab).toHaveAttribute('aria-selected', 'true');
    expect(within(shelfTabs).getAllByRole('tab')).toHaveLength(1);
    expect(await within(byId(container, 'table-wrapper')).findByRole('columnheader', { name: 'Zone' })).toBeInTheDocument();
    expect(byId(container, 'defect-matrix-link')).toHaveTextContent('รวมทุกโซน');
    expect(lastTableCall()).toEqual({ zone: 'ALL', sheet: 'ALL', limit: '10', offset: '0' });
  });

  it('a shelf of an enabled zone: Add Board enabled with the AOI title', async () => {
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const add = screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' });
    expect(add).toBeEnabled();
    expect(add).toHaveAttribute('title', 'เพิ่มข้อมูลบอร์ดลงใน Shelf A150_Gen / Add board record to A150_Gen');
  });

  it('live sync tick refetches in place: rows stay mounted, no loader, changed rows flash', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const first = boardsSheet.data[0];
    const firstRow = await waitFor(() => {
      const tr = container.querySelector(`#table-wrapper [role="row"][data-id="${first[8]}"]`);
      expect(tr).toBeInTheDocument();
      return tr!;
    });
    const second = boardsSheet.data[1];
    const changed = [...second];
    changed[2] = 'CHANGED-ON-OTHER-PC';
    boardsFor = () => ({ ...boardsSheet, data: [boardsSheet.data[0], changed, ...boardsSheet.data.slice(2)] });
    const before = tableCalls().length;
    (document.activeElement as HTMLElement | null)?.blur();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_SYNC_INTERVAL_MS);
    });
    await waitFor(() => expect(screen.getByText('CHANGED-ON-OTHER-PC')).toBeInTheDocument());
    expect(tableCalls().length).toBeGreaterThan(before);
    expect(calls('sheet_data.php').at(-1)!.searchParams.get('period')).toBe('ALL');
    // same DOM node: the table was not re-rendered from scratch
    expect(container.querySelector(`#table-wrapper [role="row"][data-id="${first[8]}"]`)).toBe(firstRow);
    expect(container.querySelector(`#table-wrapper [role="row"][data-id="${second[8]}"]`)).toHaveClass('is-live-flash');
    expect(screen.queryByText('กำลังโหลดข้อมูล... / Loading data...')).not.toBeInTheDocument();
  });

  it('empty shelf in a blocked view shows the AOI reason (rack-map.js)', async () => {
    // a disabled sheet opened by link: the rack still shows, adding is refused
    boot.data.topology.sheets.A150_Gen.active = false;
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const rack = await waitFor(() => {
      const el = byId(container, 'rack-map');
      expect(el.querySelector('[data-slot][data-occupied="false"]')).toBeInTheDocument();
      return el;
    });
    fireEvent.click(rack.querySelector('[data-slot][data-occupied="false"]')!);
    expect(flash).toHaveBeenCalledWith('err', expect.stringContaining('Shelf ถูกปิดใช้งาน'));
  });
});

// A request that only ends when the test says so, or when its AbortSignal fires (like fetch).
type Held = { url: URL; init?: RequestInit; resolve: (r: Response) => void; promise: Promise<Response> };
function hold(url: URL, init?: RequestInit): Held {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((res, rej) => {
    resolve = res;
    init?.signal?.addEventListener('abort', () => rej(new DOMException('Aborted', 'AbortError')));
  });
  return { url, init, resolve, promise };
}
const isTable = (u: URL) => u.pathname.endsWith('/api/boards.php') && !u.searchParams.has('matrix');
const tick = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(LIVE_SYNC_INTERVAL_MS);
  });
const productCells = (c: HTMLElement) =>
  [...c.querySelectorAll('#table-wrapper [role="gridcell"][data-field="product"]')].map((td) => td.textContent);

describe('Master Board (read): live sync vs user loads, timeouts', () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    // page 2 rows are told apart by their product
    boardsFor = (q) =>
      q.get('offset') === '10'
        ? { ...boardsSheet, data: boardsSheet.data.map((r) => [r[0], r[1], `P2-${r[2]}`, ...r.slice(3)]) }
        : boardsSheet;
  });

  it('a tick whose sheet_data is slow does not bring back the old page after the user paged on', async () => {
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    await waitFor(() => expect(productCells(container)[0]).toBe(boardsSheet.data[0][2]));
    let tickSheet: Held | undefined;
    override = (u, init) => {
      if (!u.pathname.endsWith('/api/sheet_data.php') || !u.searchParams.has('period') || tickSheet) return undefined;
      tickSheet = hold(u, init);
      return tickSheet.promise;
    };
    await tick();
    expect(tickSheet).toBeDefined();
    // meanwhile the user goes to page 2, and that load finishes first
    fireEvent.click(within(document.getElementById('pagination-footer')!).getByRole('button', { name: 'Page 2' }));
    await waitFor(() => expect(productCells(container)[0]).toBe(`P2-${boardsSheet.data[0][2]}`));
    // now the tick goes on
    await act(async () => tickSheet!.resolve(json({ ...sheetOne, data: { ...sheetOne.data } })));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(50);
    });
    expect(productCells(container)[0]).toBe(`P2-${boardsSheet.data[0][2]}`);
    expect(document.getElementById('pagination-footer')).toHaveTextContent('Showing 11 to 20');
    // any table request the tick made was for page 2
    expect(lastTableCall()).toMatchObject({ offset: '10' });
  });

  it('a newer user load aborts the one it supersedes', async () => {
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Page 2' })).toBeInTheDocument());
    const held: Held[] = [];
    override = (u, init) => {
      if (!isTable(u)) return undefined;
      const h = hold(u, init);
      held.push(h);
      return h.promise;
    };
    fireEvent.click(screen.getByRole('button', { name: 'Page 2' }));
    await waitFor(() => expect(held).toHaveLength(1));
    fireEvent.change(screen.getByRole('combobox', { name: 'กรองตามสถานะบอร์ด / Filter by Board Status' }), {
      target: { value: 'G' },
    });
    await waitFor(() => expect(held).toHaveLength(2));
    expect(held[0].init?.signal?.aborted).toBe(true);
    expect(held[1].init?.signal?.aborted).toBe(false);
  });

  it('a board load that never answers ends in AOI error view with Retry after the timeout', async () => {
    let stall = true;
    override = (u, init) => (isTable(u) && stall ? hold(u, init).promise : undefined);
    const { container } = await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    expect(await screen.findByText(MSG.loading)).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS + 10);
    });
    const wrapper = container.querySelector('#table-wrapper') as HTMLElement;
    expect(await within(wrapper).findByText(MSG.error)).toBeInTheDocument();
    stall = false;
    fireEvent.click(within(wrapper).getByRole('button', { name: MSG.retry }));
    await waitFor(() => expect(productCells(container)[0]).toBe(boardsSheet.data[0][2]));
  });

  it('a live tick clamps the page when another PC deleted boards (total shrank)', async () => {
    await renderBoard('/index.html?zone=General&sheet=A150_Gen');
    const footer = () => document.getElementById('pagination-footer')!;
    await waitFor(() => expect(within(footer()).getByRole('button', { name: 'Page 12' })).toBeInTheDocument());
    fireEvent.click(within(footer()).getByRole('button', { name: 'Page 12' }));
    await waitFor(() => expect(lastTableCall()).toMatchObject({ offset: '110' }));
    await waitFor(() => expect(footer()).toHaveTextContent('Showing 111 to 118 of 118 results'));
    boardsFor = () => ({ ...boardsSheet, total: 50 });
    await tick();
    await waitFor(() => expect(lastTableCall()).toMatchObject({ offset: '40' }));
    await waitFor(() => expect(footer()).toHaveTextContent('Showing 41 to 50 of 50 results'));
  });
});
