// BootstrapContext — what AOI's PHP pages hand their JS in window.* (csrfToken,
// isAdmin, TOPOLOGY, ...), read from api/bootstrap.php. "page" there selects
// the view; AOI uses ?page= for table paging, so the request is built from
// explicit values and never forwards the browser's query string.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import bootPrograms from '@/test/fixtures/bootstrap-programs.json';
import { BootstrapGate, BootstrapProvider, useBootstrap, useBoardBootstrap, useBootstrapState } from '@/aoi/BootstrapContext';
import { apiPost } from '@/aoi/api/client';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

const requestUrl = (i = 0) => new URL(String(fetchMock.mock.calls[i][0]), 'http://x');

let refreshFn: () => Promise<void> = async () => {};

const Probe = () => {
  const { data, page, refresh } = useBootstrap();
  refreshFn = refresh;
  return (
    <div>
      <span data-testid="page">{page}</span>
      <span data-testid="admin">{String(data.isAdmin)}</span>
      <span data-testid="per">{data.perPage}</span>
    </div>
  );
};

const BoardProbe = () => {
  const { data } = useBoardBootstrap();
  return <span data-testid="zone">{`${data.zone}|${data.sheet}|${data.topology.defaultZone}|${data.nextCode}`}</span>;
};

describe('BootstrapProvider', () => {
  it('board: requests page=board with explicit zone/sheet only, ignoring the paging ?page=', async () => {
    window.history.replaceState(null, '', '/index.html?page=3&q=CAOZ&zone=General');
    fetchMock.mockResolvedValue(json(bootBoard));
    render(
      <BootstrapProvider page="board" zone="General" sheet="A150_Gen">
        <BootstrapGate>
          <Probe />
          <BoardProbe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    expect(await screen.findByTestId('page')).toHaveTextContent('board');
    const u = requestUrl();
    expect(u.pathname).toBe('/api/bootstrap.php');
    expect([...u.searchParams.entries()]).toEqual([
      ['page', 'board'],
      ['zone', 'General'],
      ['sheet', 'A150_Gen'],
    ]);
    expect(screen.getByTestId('admin')).toHaveTextContent('false');
    expect(screen.getByTestId('per')).toHaveTextContent(String(bootBoard.data.perPage));
    expect(screen.getByTestId('zone')).toHaveTextContent(
      `${bootBoard.data.zone}|${bootBoard.data.sheet}|${bootBoard.data.topology.defaultZone}|${bootBoard.data.nextCode}`,
    );
  });

  it('programs: page=programs, no zone/sheet', async () => {
    fetchMock.mockResolvedValue(json(bootPrograms));
    render(
      <BootstrapProvider page="programs">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    expect(await screen.findByTestId('page')).toHaveTextContent('programs');
    expect([...requestUrl().searchParams.entries()]).toEqual([['page', 'programs']]);
  });

  it('the csrfToken from bootstrap is what later POSTs send', async () => {
    fetchMock.mockResolvedValueOnce(json(bootBoard));
    render(
      <BootstrapProvider page="board">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    await screen.findByTestId('page');
    fetchMock.mockResolvedValueOnce(json({ success: true }));
    await apiPost('api/delete.php', { id: 1 });
    expect(JSON.parse(String((fetchMock.mock.calls[1][1] as RequestInit).body)).csrf).toBe(bootBoard.data.csrfToken);
  });

  it('refresh() refetches (e.g. isAdmin after sign-in)', async () => {
    fetchMock.mockResolvedValueOnce(json(bootBoard));
    render(
      <BootstrapProvider page="board">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    await screen.findByTestId('page');
    fetchMock.mockResolvedValueOnce(json({ ...bootBoard, data: { ...bootBoard.data, isAdmin: true } }));
    await act(async () => {
      await refreshFn();
    });
    expect(screen.getByTestId('admin')).toHaveTextContent('true');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('children outside the gate stay mounted while loading and after a failure', async () => {
    let fail!: (e: unknown) => void;
    fetchMock.mockReturnValueOnce(new Promise((_, rej) => (fail = rej)));
    render(
      <BootstrapProvider page="board">
        <span data-testid="shell">shell</span>
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    const shell = screen.getByTestId('shell');
    expect(screen.getByRole('status')).toHaveTextContent('กำลังโหลดข้อมูล... / Loading data...');
    await act(async () => fail(new TypeError('Failed to fetch')));
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ / Failed to Load Data')).toBeInTheDocument();
    expect(screen.getByTestId('shell')).toBe(shell);
  });

  it('load failure shows the AOI error text with a retry that works', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(
      <BootstrapProvider page="board">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ / Failed to Load Data')).toBeInTheDocument();
    fetchMock.mockResolvedValueOnce(json(bootBoard));
    await act(async () => {
      screen.getByRole('button', { name: 'ลองโหลดใหม่ / Retry' }).click();
    });
    await waitFor(() => expect(screen.getByTestId('page')).toHaveTextContent('board'));
  });
});

describe('BootstrapProvider: stale responses', () => {
  const deferred = () => {
    let resolve!: (r: Response) => void;
    const promise = new Promise<Response>((res) => (resolve = res));
    return { promise, resolve };
  };

  it('board -> programs: a board answer arriving after the programs one is ignored (data + csrf token)', async () => {
    const board = deferred();
    const programs = deferred();
    fetchMock.mockReturnValueOnce(board.promise).mockReturnValueOnce(programs.promise);
    const view = render(
      <BootstrapProvider page="board">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    view.rerender(
      <BootstrapProvider page="programs">
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>,
    );
    await act(async () => programs.resolve(json(bootPrograms)));
    expect(await screen.findByTestId('page')).toHaveTextContent('programs');
    await act(async () =>
      board.resolve(json({ ...bootBoard, data: { ...bootBoard.data, csrfToken: 'stale-board-token' } })),
    );
    expect(screen.getByTestId('page')).toHaveTextContent('programs');
    fetchMock.mockResolvedValueOnce(json({ success: true }));
    await apiPost('api/delete.php', { id: 1 });
    expect(JSON.parse(String((fetchMock.mock.calls[2][1] as RequestInit).body)).csrf).toBe(
      bootPrograms.data.csrfToken,
    );
  });

  it('board -> programs -> board: the first board answer arriving last does not leave the page loading', async () => {
    const board1 = deferred();
    const programs = deferred();
    const board2 = deferred();
    fetchMock
      .mockReturnValueOnce(board1.promise)
      .mockReturnValueOnce(programs.promise)
      .mockReturnValueOnce(board2.promise);
    const ui = (page: 'board' | 'programs') => (
      <BootstrapProvider page={page}>
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>
    );
    const view = render(ui('board'));
    view.rerender(ui('programs'));
    view.rerender(ui('board'));
    await act(async () => board2.resolve(json({ ...bootBoard, data: { ...bootBoard.data, perPage: 50 } })));
    expect(await screen.findByTestId('per')).toHaveTextContent('50');
    await act(async () => programs.resolve(json(bootPrograms)));
    await act(async () => board1.resolve(json(bootBoard)));
    expect(screen.getByTestId('page')).toHaveTextContent('board');
    expect(screen.getByTestId('per')).toHaveTextContent('50');
  });

  it('a failure on one page does not show the error box on the next page, not even for one render', async () => {
    const seen: string[] = [];
    const StatusLog = () => {
      seen.push(useBootstrapState().status);
      return null;
    };
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    const ui = (page: 'board' | 'programs') => (
      <BootstrapProvider page={page}>
        <StatusLog />
        <BootstrapGate>
          <Probe />
        </BootstrapGate>
      </BootstrapProvider>
    );
    const view = render(ui('board'));
    expect(await screen.findByText('โหลดข้อมูลไม่สำเร็จ / Failed to Load Data')).toBeInTheDocument();
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    seen.length = 0;
    view.rerender(ui('programs'));
    expect(seen).not.toContain('error');
    expect(screen.getByRole('status')).toHaveTextContent('กำลังโหลดข้อมูล... / Loading data...');
  });
});
