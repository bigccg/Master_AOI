// Defect Matrix ticks: click a cell to add / remove a defect (api/defects.php), the
// Other column opens a popup for the remark.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import boardsMatrix from '@/test/fixtures/boards-matrix.json';
import { aoiProviders, AoiPageGate } from '@/aoi/AoiShell';
import DefectMatrixPage from '@/views/DefectMatrix/main/Page';

const flash = vi.hoisted(() => vi.fn());
vi.mock('@/aoi/flash', () => ({ showFlash: flash }));
vi.setConfig({ testTimeout: 20_000 });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let matrixBody: unknown = boardsMatrix;
let defectsAnswer: (body: Record<string, unknown>, u: URL) => Promise<Response> = () => Promise.resolve(json({ success: true }));
const calls = (endpoint: string) =>
  fetchMock.mock.calls.map(([u]) => new URL(String(u), 'http://x')).filter((u) => u.pathname.endsWith(`/api/${endpoint}`));

beforeEach(() => {
  flash.mockReset();
  matrixBody = boardsMatrix;
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(bootBoard));
    if (u.pathname.endsWith('/api/defects.php')) return defectsAnswer(JSON.parse(String(init?.body ?? '{}')), u);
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


const row = boardsMatrix.data[0]; // D board with defects 1 2 3 4 5 6 11, no Other
const bodies = () => fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/defects.php')).map(([u, i]) => ({ url: new URL(String(u), 'http://x'), body: JSON.parse(String((i as RequestInit).body)) }));
const rowEl = (c: HTMLElement) => c.querySelector(`tr[data-id="${row.id}"]`) as HTMLElement;

describe('Defect Matrix ticks', () => {
  it('click a ticked cell removes the defect, an empty cell adds it; the row follows the server answer', async () => {
    defectsAnswer = (b) =>
      Promise.resolve(
        json({ success: true, id: b.id, defects: b.on ? [...row.defects, b.code].sort((x, y) => Number(x) - Number(y)) : row.defects.filter((c) => c !== b.code), other: false, other_text: '' }),
      );
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(rowEl(container)).toBeTruthy());
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Defect 7 / }));
    await waitFor(() => expect(bodies()).toHaveLength(1));
    expect(bodies()[0].body).toMatchObject({ id: row.id, code: 7, on: true });
    expect(typeof bodies()[0].body.csrf).toBe('string');
    await waitFor(() => expect(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 7 / })).toBeInTheDocument());
    expect(rowEl(container)).toHaveAttribute('data-defects', expect.stringContaining('7'));

    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 1 / }));
    await waitFor(() => expect(bodies()).toHaveLength(2));
    expect(bodies()[1].body).toMatchObject({ id: row.id, code: 1, on: false });
    await waitFor(() => expect(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Defect 1 / })).toBeInTheDocument());
  });

  it('a tick shows at once, before the server has answered; a refusal puts the cell back', async () => {
    let answer: (r: Response) => void = () => {};
    let n = 0;
    // the first request waits for the test, every later one is refused at once
    defectsAnswer = () => (n++ === 0 ? new Promise<Response>((res) => (answer = res)) : Promise.resolve(json({ success: false, errors: ['refused'] }, 422)));
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(rowEl(container)).toBeTruthy());
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Defect 7 / }));
    // no answer yet, the cell is already ticked and other cells stay usable
    expect(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 7 / })).toBeInTheDocument();
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / }));
    expect(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Defect 2 / })).toBeInTheDocument();
    await waitFor(() => expect(bodies()).toHaveLength(1)); // taps on one board go in order: the second waits for the first
    answer(json({ success: false, errors: ['refused'] }, 422));
    await waitFor(() => expect(flash).toHaveBeenCalledWith('err', 'refused'));
    await waitFor(() => expect(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Defect 7 / })).toBeInTheDocument());
    await waitFor(() => expect(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / })).toBeInTheDocument());
  });

  it('a refused change shows the server message and keeps the cell', async () => {
    const onErr = 'รหัส Defects ไม่ถูกต้อง';
    defectsAnswer = () => Promise.resolve(json({ success: false, errors: [onErr] }, 422));
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(rowEl(container)).toBeTruthy());
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / }));
    await waitFor(() => expect(flash).toHaveBeenCalledWith('err', onErr));
    expect(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / })).toBeInTheDocument();
  });

  it('taking off the last defect asks first: Cancel changes nothing, confirm resends with confirm_good and the board leaves the matrix', async () => {
    const one = { ...row, defects: [2], other: false, other_text: '' };
    matrixBody = { ...boardsMatrix, data: [one, ...boardsMatrix.data.slice(1)] };
    defectsAnswer = (b) =>
      b.confirm_good
        ? Promise.resolve(json({ success: true, id: b.id, status: 'G', defects: [], other: false, other_text: '' }))
        : Promise.resolve(json({ success: false, needs_confirm: true, errors: ['confirm'] }, 422));
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(rowEl(container)).toBeTruthy());
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / }));
    let ask = await screen.findByRole('alertdialog', { name: /Good/ });
    expect(ask).toHaveTextContent(one.code);
    fireEvent.click(within(ask).getByRole('button', { name: /ยกเลิก/ }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(rowEl(container)).toBeTruthy();
    expect(flash).not.toHaveBeenCalled();

    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^ลบ Defect 2 / }));
    ask = await screen.findByRole('alertdialog', { name: /Good/ });
    fireEvent.click(within(ask).getByRole('button', { name: /เปลี่ยนเป็น G/ }));
    await waitFor(() => expect(bodies().at(-1)!.body).toMatchObject({ id: row.id, code: 2, on: false, confirm_good: true }));
    await waitFor(() => expect(rowEl(container)).toBeNull());
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('Other: the empty cell opens a popup; Save sends other + the remark', async () => {
    defectsAnswer = (b) => Promise.resolve(json({ success: true, id: b.id, defects: row.defects, other: true, other_text: b.other_text }));
    const { container } = renderAt('/defect_matrix.html?zone=General');
    await waitFor(() => expect(rowEl(container)).toBeTruthy());
    fireEvent.click(within(rowEl(container)).getByRole('button', { name: /^เพิ่ม Other/ }));
    const dlg = await screen.findByRole('dialog', { name: /Other/ });
    fireEvent.change(within(dlg).getByLabelText(/รายละเอียด/), { target: { value: 'รอยขีดข่วนที่มุม' } });
    fireEvent.click(within(dlg).getByRole('button', { name: /บันทึก/ }));
    await waitFor(() => expect(bodies()).toHaveLength(1));
    expect(bodies()[0].body).toMatchObject({ id: row.id, other: true, other_text: 'รอยขีดข่วนที่มุม' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Other/ })).toBeNull());
    expect(within(rowEl(container)).getByRole('button', { name: /^แก้ไข Other .*รอยขีดข่วนที่มุม/ })).toBeInTheDocument();
  });

  it('Other already set: the popup shows the remark; Remove sends other false; Esc closes without a request', async () => {
    const withOther = boardsMatrix.data.find((r) => r.other)!;
    defectsAnswer = (b) => Promise.resolve(json({ success: true, id: b.id, defects: withOther.defects, other: false, other_text: '' }));
    const { container } = renderAt('/defect_matrix.html?zone=General');
    const el = () => container.querySelector(`tr[data-id="${withOther.id}"]`) as HTMLElement;
    await waitFor(() => expect(el()).toBeTruthy());
    fireEvent.click(within(el()).getByRole('button', { name: /^แก้ไข Other/ }));
    let dlg = await screen.findByRole('dialog', { name: /Other/ });
    expect(within(dlg).getByLabelText(/รายละเอียด/)).toHaveValue(withOther.other_text);
    fireEvent.keyDown(dlg, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /Other/ })).toBeNull());
    expect(bodies()).toHaveLength(0);

    fireEvent.click(within(el()).getByRole('button', { name: /^แก้ไข Other/ }));
    dlg = await screen.findByRole('dialog', { name: /Other/ });
    fireEvent.click(within(dlg).getByRole('button', { name: /ลบ Other/ }));
    await waitFor(() => expect(bodies()).toHaveLength(1));
    expect(bodies()[0].body).toMatchObject({ id: withOther.id, other: false });
    await waitFor(() => expect(within(el()).getByRole('button', { name: /^เพิ่ม Other/ })).toBeInTheDocument());
  });
});
