// Master Board, edit side — Add / Edit / Delete modal, Defect Panel, Bare/Bad Mark lock,
// Rack Map empty-slot confirm, backend error preservation (CODE_LOCK_BUSY_ERROR), and line forwarding.
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import bootBoard from '@/test/fixtures/bootstrap-board.json';
import sheetOne from '@/test/fixtures/sheet_data-sheet.json';
import boardsSheet from '@/test/fixtures/boards-sheet.json';
import { BootstrapGate, BootstrapProvider } from '@/aoi/BootstrapContext';
import { DataLineProvider, type DataLine } from '@/aoi/dataLine';
import MasterBoardPage from '@/views/MasterBoard/main/Page';

const flash = vi.hoisted(() => vi.fn());
vi.mock('@/aoi/flash', () => ({ showFlash: flash }));

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let fetchMock: ReturnType<typeof vi.fn>;
let override: (u: URL, init?: RequestInit) => Promise<Response> | undefined;

beforeEach(() => {
  flash.mockReset();
  override = () => undefined;
  fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
    const u = new URL(String(input), 'http://x');
    const q = u.searchParams;
    const special = override(u, init);
    if (special) return special;
    if (u.pathname.endsWith('/api/bootstrap.php')) return Promise.resolve(json(structuredClone(bootBoard)));
    if (u.pathname.endsWith('/api/sheet_data.php')) {
      const data = { ...structuredClone(sheetOne.data), zone: q.get('zone') || 'General', sheet: q.get('sheet') || 'A150_Gen' };
      return Promise.resolve(json({ ...sheetOne, data }));
    }
    if (u.pathname.endsWith('/api/boards.php')) {
      return Promise.resolve(json(structuredClone(boardsSheet)));
    }
    return Promise.reject(new Error(`unexpected ${u.pathname}`));
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

vi.setConfig({ testTimeout: 20_000 });

async function renderBoard(url = '/index.html?zone=General&sheet=A150_Gen', line: DataLine = 'aoi') {
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[url]}>
        <DataLineProvider line={line}>
          <BootstrapProvider page="board">
            <BootstrapGate>
              <MasterBoardPage />
            </BootstrapGate>
          </BootstrapProvider>
        </DataLineProvider>
      </MemoryRouter>
    </StrictMode>,
  );
  await waitFor(() => expect(view.container.querySelector('#kpi-total')).toBeInTheDocument());
  await waitFor(() => expect(screen.getByText(boardsSheet.data[0][0])).toBeInTheDocument());
  return view;
}

const firstFreeShelf = () => {
  const map = sheetOne.data.free_by_mag as Record<string, { no: number; shelf: string }[]>;
  const firstGroup = Object.values(map)[0];
  return firstGroup[0].shelf;
};

describe('Master Board (edit)', () => {
  it('Add Board opens modal, selects defects for D, POSTs FormData + csrf to api/save.php and reloads', async () => {
    let savedForm: FormData | null = null;
    override = (u, init) => {
      if (u.pathname.endsWith('/api/save.php')) {
        savedForm = init?.body as FormData;
        return Promise.resolve(
          json({ success: true, message: 'บันทึกข้อมูลเรียบร้อย / Saved.', id: 999, code: 'AOI-P1-26-12-001' }),
        );
      }
      return undefined;
    };

    await renderBoard();
    const boardsCallsBefore = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/boards.php')).length;

    fireEvent.click(screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add New AOI Board Record / บันทึกข้อมูลบอร์ดใหม่')).toBeInTheDocument();

    const freeShelf = firstFreeShelf();
    fireEvent.change(within(dialog).getByLabelText(/Shelf Slot/), { target: { value: freeShelf } });
    fireEvent.change(within(dialog).getByLabelText(/Product Model/), { target: { value: 'NKGZ-248MS-0A' } });
    fireEvent.change(within(dialog).getByLabelText(/Side/), { target: { value: 'F-Side' } });
    fireEvent.change(within(dialog).getByLabelText(/Board Type/), { target: { value: 'Aluminum' } });

    // Select D -> Defect Panel appears
    fireEvent.click(within(dialog).getByLabelText('Master [D]'));
    const defectPanel = await screen.findByRole('region', { name: 'Select Defects / เลือกข้อบกพร่อง' });
    fireEvent.click(within(defectPanel).getByRole('checkbox', { name: /^1\./ }));
    fireEvent.click(within(defectPanel).getByRole('checkbox', { name: 'OTHER' }));
    fireEvent.change(within(defectPanel).getByPlaceholderText('ระบุรายละเอียด Other...'), {
      target: { value: 'bent pin' },
    });

    fireEvent.click(within(dialog).getByRole('button', { name: /บันทึกลง A150_Gen/ }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(savedForm).toBeInstanceOf(FormData);
    expect(savedForm!.get('zone')).toBe('General');
    expect(savedForm!.get('sheet')).toBe('A150_Gen');
    expect(savedForm!.get('id')).toBe('0');
    expect(savedForm!.get('shelf')).toBe(freeShelf);
    expect(savedForm!.get('product')).toBe('NKGZ-248MS-0A');
    expect(savedForm!.get('side')).toBe('F-Side');
    expect(savedForm!.get('board_type')).toBe('Aluminum');
    expect(savedForm!.get('board_status')).toBe('D');
    expect(savedForm!.get('defects')).toBe('1,OTHER:bent pin');
    expect(savedForm!.get('csrf')).toBe(bootBoard.data.csrfToken);

    expect(flash).toHaveBeenCalledWith('ok', 'บันทึกข้อมูลเรียบร้อย / Saved.');
    await waitFor(() => {
      const boardsCallsAfter = fetchMock.mock.calls.filter(([u]) => String(u).includes('/api/boards.php')).length;
      expect(boardsCallsAfter).toBeGreaterThan(boardsCallsBefore);
    });
  });

  it('selecting Other = Bare locks Board Classification, clears defects, and submits empty status', async () => {
    let savedForm: FormData | null = null;
    override = (u, init) => {
      if (u.pathname.endsWith('/api/save.php')) {
        savedForm = init?.body as FormData;
        return Promise.resolve(json({ success: true, message: 'Saved Bare' }));
      }
      return undefined;
    };

    await renderBoard();
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByLabelText('Master [D]'));
    expect(await screen.findByRole('region', { name: 'Select Defects / เลือกข้อบกพร่อง' })).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/Other/), { target: { value: 'Bare' } });
    expect(screen.queryByRole('region', { name: 'Select Defects / เลือกข้อบกพร่อง' })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText('Master [G]')).toBeDisabled();
    expect(within(dialog).getByLabelText('Master [D]')).toBeDisabled();
    expect(within(dialog).getByLabelText('[G+D] Mixed')).toBeDisabled();

    fireEvent.change(within(dialog).getByLabelText(/Shelf Slot/), { target: { value: firstFreeShelf() } });
    fireEvent.change(within(dialog).getByLabelText(/Product Model/), { target: { value: 'BARE-01' } });
    fireEvent.change(within(dialog).getByLabelText(/Side/), { target: { value: 'B-Side' } });
    fireEvent.change(within(dialog).getByLabelText(/Board Type/), { target: { value: 'ES3261A' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /บันทึกลง A150_Gen/ }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(savedForm!.get('pcs')).toBe('Bare');
    expect(savedForm!.get('board_status')).toBe('');
    expect(savedForm!.get('defects')).toBe('');
  });

  it('shows CODE_LOCK_BUSY_ERROR verbatim without closing modal or losing typed input', async () => {
    const busyMsg =
      'ยังไม่ได้บันทึกรายการนี้ เนื่องจากระบบกำลังออก Number Code ให้ผู้ใช้งานอื่นอยู่ กรุณากดบันทึกอีกครั้ง / This record was not saved because the system is issuing a Number Code to another user. Please click Save again.';
    override = (u) => {
      if (u.pathname.endsWith('/api/save.php')) {
        return Promise.resolve(json({ success: false, errors: [busyMsg] }, 503));
      }
      return undefined;
    };

    await renderBoard();
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText(/Shelf Slot/), { target: { value: firstFreeShelf() } });
    fireEvent.change(within(dialog).getByLabelText(/Product Model/), { target: { value: 'KEEP-ME-99' } });
    fireEvent.change(within(dialog).getByLabelText(/Side/), { target: { value: 'F-Side' } });
    fireEvent.change(within(dialog).getByLabelText(/Board Type/), { target: { value: 'L67068' } });
    fireEvent.click(within(dialog).getByLabelText('Master [G]'));
    fireEvent.click(within(dialog).getByRole('button', { name: /บันทึกลง A150_Gen/ }));

    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(busyMsg);
    expect(within(dialog).getByLabelText(/Product Model/)).toHaveValue('KEEP-ME-99');
  });

  it('clicking a table row loads api/get.php, edits, and supports Delete with confirmation', async () => {
    const row = boardsSheet.data[0];
    const rowId = Number(row[8]);
    let deleteBody: Record<string, unknown> | null = null;
    override = (u, init) => {
      if (u.pathname.endsWith('/api/get.php')) {
        return Promise.resolve(
          json({
            success: true,
            data: {
              id: rowId,
              zone: 'General',
              sheet: 'A150_Gen',
              code: row[0],
              shelf: row[1],
              shelf_no: 1,
              product: row[2],
              side: row[3] || 'F-Side',
              board_type: row[4] || 'Aluminum',
              status: 'D',
              pcs_status: '',
              defects: '1,3',
              created_at: '2026-01-01 00:00:00',
            },
          }),
        );
      }
      if (u.pathname.endsWith('/api/delete.php')) {
        deleteBody = JSON.parse(String(init?.body || '{}'));
        return Promise.resolve(json({ success: true, message: 'ลบรายการเรียบร้อยแล้ว / Record deleted.' }));
      }
      return undefined;
    };

    await renderBoard();
    fireEvent.click(screen.getByText(row[0]));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Edit AOI Board Record / แก้ไขข้อมูลบอร์ด')).toBeInTheDocument();
    expect(within(dialog).getByLabelText(/Product Model/)).toHaveValue(row[2]);
    expect(await screen.findByRole('region', { name: 'Select Defects / เลือกข้อบกพร่อง' })).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /ลบรายการ \/ Delete/ }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(row[0]);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Confirm' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(deleteBody).toEqual({ id: rowId, csrf: bootBoard.data.csrfToken });
    expect(flash).toHaveBeenCalledWith('ok', 'ลบรายการเรียบร้อยแล้ว / Record deleted.');
  });

  it('clicking an empty rack slot opens RackInsertConfirm and pre-fills Shelf in Add modal', async () => {
    const { container } = await renderBoard();
    const emptySlot = container.querySelector('[data-occupied="false"]') as HTMLElement;
    expect(emptySlot).not.toBeNull();
    const slotName = emptySlot.getAttribute('data-slot')!;

    fireEvent.click(emptySlot);
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent(slotName);
    fireEvent.click(within(confirm).getByRole('button', { name: 'Confirm' }));

    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(/Shelf Slot/)).toHaveValue(slotName);
  });

  it('forwards line=spi when saving on Master SPI', async () => {
    let saveUrl = '';
    override = (u) => {
      if (u.pathname.endsWith('/api/save.php')) {
        saveUrl = u.toString();
        return Promise.resolve(json({ success: true, message: 'Saved SPI' }));
      }
      return undefined;
    };

    await renderBoard('/spi.html?zone=General&sheet=A150_Gen', 'spi');
    fireEvent.click(screen.getByRole('button', { name: 'เพิ่มบอร์ด / Add Board' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Add New SPI Board Record / บันทึกข้อมูลบอร์ดใหม่')).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText(/Shelf Slot/), { target: { value: firstFreeShelf() } });
    fireEvent.change(within(dialog).getByLabelText(/Product Model/), { target: { value: 'SPI-MOD-1' } });
    fireEvent.change(within(dialog).getByLabelText(/Side/), { target: { value: 'F-Side' } });
    fireEvent.change(within(dialog).getByLabelText(/Board Type/), { target: { value: 'Aluminum' } });
    fireEvent.click(within(dialog).getByLabelText('Master [G]'));
    fireEvent.click(within(dialog).getByRole('button', { name: /บันทึกลง A150_Gen/ }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(new URL(saveUrl).searchParams.get('line')).toBe('spi');
  });
});
