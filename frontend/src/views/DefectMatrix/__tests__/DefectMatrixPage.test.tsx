// Defect Matrix page (defect_matrix.html, AOI only): the matrix
// of a zone's All Size Magazine on a page of its own.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import boardsMatrix from '@/test/fixtures/boards-matrix.json';
import { aoiProviders, AoiPageGate } from '@/aoi/AoiShell';
import DefectMatrixPage from '@/views/DefectMatrix/main/Page';

vi.mock('@/aoi/flash', () => ({ showFlash: vi.fn() }));
vi.setConfig({ testTimeout: 20_000 });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let matrixBody: unknown = boardsMatrix;
const calls = (endpoint: string) =>
  fetchMock.mock.calls.map(([u]) => new URL(String(u), 'http://x')).filter((u) => u.pathname.endsWith(`/api/${endpoint}`));

beforeEach(() => {
  matrixBody = boardsMatrix;
  fetchMock = vi.fn((input: RequestInfo | URL) => {
    const u = new URL(String(input), 'http://x');
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(bootBoard));
    if (u.pathname.endsWith('/api/boards.php') && u.searchParams.get('matrix') === '1') return Promise.resolve(json(matrixBody));
    return Promise.reject(new Error(`unexpected ${u.pathname}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const Shell = () =>
  aoiProviders(
    <AoiPageGate>
      <Routes>
        <Route path="/defect_matrix.html" element={<DefectMatrixPage />} />
      </Routes>
    </AoiPageGate>,
  );

const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Shell />
    </MemoryRouter>,
  );

describe('Defect Matrix page', () => {
  it('loads the whole matrix of the zone at once, without a line parameter on AOI', async () => {
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(container.querySelectorAll('tr.dm-row').length).toBe(boardsMatrix.data.length));
    const m = calls('boards.php');
    expect(m).toHaveLength(1);
    expect(Object.fromEntries(m[0].searchParams.entries())).toEqual({ zone: 'General', sheet: 'ALL', matrix: '1' });
    expect(container.querySelector('#defect-matrix-title')).toHaveTextContent(
      'Defect Matrix: All Size Magazines — โซน General (ตารางข้อบกพร่องทุก Shelf ในโซน)',
    );
    expect(container.querySelector('#defect-matrix-chart svg.recharts-surface')).toBeInTheDocument();
    expect(calls('sheet_data.php')).toHaveLength(0);
  });

  it('status filter reloads the matrix with status=D', async () => {
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(container.querySelectorAll('tr.dm-row').length).toBe(boardsMatrix.data.length));
    fireEvent.change(screen.getByLabelText('สถานะ / Status:'), { target: { value: 'D' } });
    await waitFor(() => expect(calls('boards.php').at(-1)!.searchParams.get('status')).toBe('D'));
  });

  it('a big zone is limited to 500 rows a page; the user changes page', async () => {
    const many = Array.from({ length: 1200 }, (_, i) => ({ ...boardsMatrix.data[i % boardsMatrix.data.length], id: 10_000 + i }));
    matrixBody = { ...boardsMatrix, data: many, total: many.length };
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(container.querySelectorAll('tr.dm-row').length).toBeGreaterThan(0));
    expect(container.querySelectorAll('tr.dm-row').length).toBeLessThan(150);
    expect(container.querySelector('#defect-matrix-counter')).toHaveTextContent('1200 rows');
    expect(container.querySelector('tfoot')).toHaveTextContent('1200');
    const pg = container.querySelector('#defect-matrix-pagination')!;
    expect(pg).toHaveTextContent('Showing 1 to 500 of 1200 rows');
    fireEvent.click(screen.getByRole('button', { name: /page 3/i }));
    await waitFor(() => expect(pg).toHaveTextContent('Showing 1001 to 1200 of 1200 rows'));
    expect(container.querySelector('tr.dm-row')).toHaveAttribute('data-id', '11000');
  });
});
