// Master SPI (spi.html): the Master Board page on the SPI data set. Every
// request of the page carries line=spi (bootstrap, sheet data, table,
// live-sync refetch); the Master Board sends no line at all, so its
// queries stay exactly as before. The UI is the Master Board's, unchanged.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import sheetAll from '@/test/fixtures/sheet_data-all.json';
import sheetOne from '@/test/fixtures/sheet_data-sheet.json';
import boardsAll from '@/test/fixtures/boards-all.json';
import boardsSheet from '@/test/fixtures/boards-sheet.json';
import boardsMatrix from '@/test/fixtures/boards-matrix.json';
import { aoiProviders, AoiPageGate } from '@/aoi/AoiShell';
import { addMagazine, deleteBoard, getBoard, saveBoard } from '@/aoi/api/endpoints';
import { LIVE_SYNC_INTERVAL_MS } from '@/aoi/useLiveSync';
import { allRoutes, findRouteDocumentTitle, findRouteTitle } from '@/routes/config';
import MasterBoardPage from '@/views/MasterBoard/main/Page';
import MasterSpiPage from '@/views/MasterSpi/main/Page';

vi.mock('@/aoi/flash', () => ({ showFlash: vi.fn() }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;

const urls = () => fetchMock.mock.calls.map(([u]) => new URL(String(u), 'http://x'));
const apiCalls = () => urls().filter((u) => u.pathname.includes('/api/'));
const callsTo = (endpoint: string) => apiCalls().filter((u) => u.pathname.endsWith(`/api/${endpoint}`));

beforeEach(() => {
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const u = new URL(String(input), 'http://x');
    const q = u.searchParams;
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(bootBoard));
    if (u.pathname.endsWith('/api/sheet_data.php')) {
      if (q.get('zone') === 'ALL') return Promise.resolve(json(sheetAll));
      return Promise.resolve(json({ ...sheetOne, data: { ...sheetOne.data, zone: q.get('zone'), sheet: q.get('sheet') } }));
    }
    if (u.pathname.endsWith('/api/boards.php')) {
      if (q.get('matrix') === '1') return Promise.resolve(json(boardsMatrix));
      return Promise.resolve(json(q.get('zone') === 'ALL' ? boardsAll : boardsSheet));
    }
    if (u.pathname.endsWith('/api/save.php') || u.pathname.endsWith('/api/delete.php') || u.pathname.endsWith('/api/magazine.php')) {
      return Promise.resolve(json({ success: true }));
    }
    if (u.pathname.endsWith('/api/get.php')) return Promise.resolve(json({ success: true, data: {} }));
    return Promise.reject(new Error(`unexpected ${u.pathname}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

vi.setConfig({ testTimeout: 20_000 });

// As SmfApp mounts a page: the AOI providers (bootstrap) around the shell, the gate around the routed page.
const Shell = () =>
  aoiProviders(
    <AoiPageGate>
      <Routes>
        <Route
          path="/index.html"
          element={
            <>
              <Link to="/spi.html?zone=General&sheet=ALL">to SPI</Link>
              <MasterBoardPage />
            </>
          }
        />
        <Route path="/spi.html" element={<MasterSpiPage />} />
      </Routes>
    </AoiPageGate>,
  );

async function renderAt(url: string) {
  const view = render(
    <MemoryRouter initialEntries={[url]}>
      <Shell />
    </MemoryRouter>,
  );
  await waitFor(() => expect(view.container.querySelector('#kpi-total')).toBeInTheDocument());
  await waitFor(() => expect(callsTo('boards.php').length).toBeGreaterThan(0));
  return view;
}

describe('Master SPI (spi.html)', () => {
  it('every request of the page carries line=spi', async () => {
    await renderAt('/spi.html?zone=General&sheet=ALL');
    for (const endpoint of ['bootstrap.php', 'sheet_data.php', 'boards.php']) {
      expect(callsTo(endpoint).length, endpoint).toBeGreaterThan(0);
    }
    expect(apiCalls().filter((u) => u.searchParams.get('line') !== 'spi').map(String)).toEqual([]);
  });

  it('SPI boards carry no defects: All Size Magazine has no Defect Matrix card (the Master Board has one)', async () => {
    const spi = await renderAt('/spi.html?zone=General&sheet=ALL');
    expect(spi.container.querySelector('#defect-matrix-link')).toBeNull();
    spi.unmount();
    const aoi = await renderAt('/index.html?zone=General&sheet=ALL');
    await waitFor(() => expect(aoi.container.querySelector('#defect-matrix-link')).toBeInTheDocument());
  });

  it('the Master Board sends no line parameter', async () => {
    await renderAt('/index.html?zone=General&sheet=ALL');
    expect(apiCalls().length).toBeGreaterThan(0);
    expect(apiCalls().filter((u) => u.searchParams.has('line')).map(String)).toEqual([]);
  });

  it('a live-sync tick on SPI refetches with line=spi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    await renderAt('/spi.html?zone=General&sheet=ALL');
    const before = apiCalls().length;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(LIVE_SYNC_INTERVAL_MS);
    });
    await waitFor(() => expect(apiCalls().length).toBeGreaterThan(before));
    const tick = apiCalls().slice(before);
    expect(tick.some((u) => u.pathname.endsWith('/api/sheet_data.php'))).toBe(true);
    expect(tick.filter((u) => u.searchParams.get('line') !== 'spi').map(String)).toEqual([]);
  });

  it('Board -> SPI in the same shell: the bootstrap loads again with line=spi', async () => {
    await renderAt('/index.html?zone=General&sheet=ALL');
    expect(callsTo('bootstrap.php').every((u) => !u.searchParams.has('line'))).toBe(true);
    fireEvent.click(screen.getByText('to SPI'));
    await waitFor(() => expect(callsTo('bootstrap.php').at(-1)!.searchParams.get('line')).toBe('spi'));
    await waitFor(() => expect(document.querySelector('#kpi-total')).toBeInTheDocument());
    await waitFor(() => expect(callsTo('sheet_data.php').at(-1)!.searchParams.get('line')).toBe('spi'));
  });

  it('same UI as the Master Board: header buttons are all there on SPI', async () => {
    const spi = await renderAt('/spi.html?zone=General&sheet=ALL');
    expect(spi.container.querySelector('#export-btn')).toBeInTheDocument();
    expect(spi.container.querySelector('#new-entry-btn')).toBeInTheDocument();
  });

  it('title and menu: "Master SPI" opens the SPI group, after the AOI pages', () => {
    expect(findRouteTitle('/spi.html')).toBe('Master SPI');
    expect(findRouteDocumentTitle('/spi.html')).toBe(
      'SPI Inspection & Shelf Management System | ระบบบันทึกและจัดการสต็อกบอร์ด SPI',
    );
    const labels = allRoutes.map((r) => r.label);
    expect(labels.indexOf('Master SPI')).toBe(labels.indexOf('AOI Programs') + 1);
    expect(allRoutes.find((r) => r.label === 'Master SPI')!.path).toBe('/spi.html');
  });
});

describe('write endpoints (Task 4) take the line', () => {
  it('line=spi goes in the query string; the default (aoi) adds nothing', async () => {
    await saveBoard(new FormData(), 'spi');
    await deleteBoard(5, 'spi');
    await addMagazine({ sheet: 'X', magazines: 1 }, 'spi');
    await getBoard(5, 'General', 'ALL', 'spi');
    expect(apiCalls().map((u) => u.searchParams.get('line'))).toEqual(['spi', 'spi', 'spi', 'spi']);
    fetchMock.mockClear();
    await saveBoard(new FormData());
    await deleteBoard(5);
    await addMagazine({ sheet: 'X', magazines: 1 });
    await getBoard(5, 'General', 'ALL');
    expect(apiCalls().filter((u) => u.searchParams.has('line')).map(String)).toEqual([]);
  });
});
