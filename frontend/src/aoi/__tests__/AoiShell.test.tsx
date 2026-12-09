// AoiShell in the real LayoutDrawer (as SmfApp mounts it): the bootstrap
// gate sits around the routed page only, so the drawer and app bar stay
// mounted across board <-> programs navigation and when the bootstrap fails.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { Link, Route, Routes } from 'react-router-dom';
import LayoutDrawer from '@/Layout/LayoutDrawer/Layout.Drawer';
import { aoiProviders, AoiAppBarActions, AoiOverlay, AoiPageGate } from '@/aoi/AoiShell';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import bootPrograms from '@/test/fixtures/bootstrap-programs.json';
import adminStatus from '@/test/fixtures/admin_auth-status.json';

// jsdom has no matchMedia (next-themes and the theme switcher read it).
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

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let releasePrograms: () => void = () => {};
let bootstrapFails = false;

beforeEach(() => {
  bootstrapFails = false;
  window.history.replaceState(null, '', '/index.html');
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const u = new URL(String(input), 'http://x');
    if (u.pathname.endsWith('/api/admin_auth.php')) return Promise.resolve(json(adminStatus));
    if (u.pathname.endsWith('/api/bootstrap.php')) {
      if (bootstrapFails) return Promise.reject(new TypeError('Failed to fetch'));
      if (u.searchParams.get('page') === 'programs') {
        return new Promise<Response>((resolve) => (releasePrograms = () => resolve(json(bootPrograms))));
      }
      return Promise.resolve(json(bootBoard));
    }
    return Promise.reject(new Error(`unexpected ${u.pathname}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const renderShell = () =>
  act(async () => {
    render(
      <LayoutDrawer basename="/" providers={aoiProviders} appBarActions={<AoiAppBarActions />} overlay={<AoiOverlay />}>
        <AoiPageGate>
          <Routes>
            <Route
              path="/index.html"
              element={
                <>
                  <h1>board page</h1>
                  <Link to="/programs.html">to programs</Link>
                </>
              }
            />
            <Route path="/programs.html" element={<h1>programs page</h1>} />
          </Routes>
        </AoiPageGate>
      </LayoutDrawer>,
    );
  });

test('board -> programs: drawer and app bar stay mounted; only the content waits for the bootstrap', async () => {
  await renderShell();
  expect(await screen.findByRole('heading', { name: 'board page' })).toBeInTheDocument();
  const appBar = screen.getByTestId('app-bar');
  const main = screen.getByTestId('app-main');
  // The app bar title is a persistent app bar node. AOI's clock card and Live
  // Sync badge were removed from the app bar on purpose (user decision).
  const barTitle = within(appBar).getByRole('heading');
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  expect(screen.queryByText('Live Sync')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'คลิกเพื่ออัปเดตข้อมูลทันที (Sync Now)' })).not.toBeInTheDocument();

  await act(async () => {
    fireEvent.click(screen.getByRole('link', { name: 'to programs' }));
  });
  // programs bootstrap still on its way: spinner in the content area, shell untouched
  expect(within(main).getByRole('status')).toHaveTextContent('กำลังโหลดข้อมูล... / Loading data...');
  expect(screen.getByTestId('app-bar')).toBe(appBar);
  expect(within(screen.getByTestId('app-bar')).getByRole('heading')).toBe(barTitle);

  await act(async () => releasePrograms());
  expect(await screen.findByRole('heading', { name: 'programs page' })).toBeInTheDocument();
  expect(screen.getByTestId('app-bar')).toBe(appBar);
  expect(screen.getByTestId('app-main')).toBe(main);
  expect(within(screen.getByTestId('app-bar')).getByRole('heading')).toBe(barTitle);
  // the app bar no longer asks for the admin status (only the Administrator page does)
  expect(fetchMock.mock.calls.filter(([u]) => String(u).includes('admin_auth.php'))).toHaveLength(0);
});

test('bootstrap failure: app bar and drawer still render; error + Retry in the content area', async () => {
  bootstrapFails = true;
  await renderShell();
  const main = screen.getByTestId('app-main');
  expect(await within(main).findByText('โหลดข้อมูลไม่สำเร็จ / Failed to Load Data')).toBeInTheDocument();
  expect(screen.getByTestId('app-bar')).toBeInTheDocument();
  expect(screen.queryByText('Live Sync')).not.toBeInTheDocument();
  expect(screen.queryByRole('timer')).not.toBeInTheDocument();
  expect(screen.getAllByRole('navigation').length).toBeGreaterThan(0); // drawer menu still there for navigation

  bootstrapFails = false;
  await act(async () => {
    fireEvent.click(within(main).getByRole('button', { name: 'ลองโหลดใหม่ / Retry' }));
  });
  expect(await screen.findByRole('heading', { name: 'board page' })).toBeInTheDocument();
});
