import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BoardFormModal from '../components/BoardFormModal';
import ExportStationModal from '../components/ExportStationModal';
import AdminPage from '@/views/Admin/main/Page';
import * as boardsApi from '@/utility/Service/API/boardsApi';
import * as exportApi from '@/utility/Service/API/exportApi';
import * as adminApi from '@/utility/Service/API/adminApi';
import type { SheetDataPayload } from '@/types/board';
import type { TopologyData } from '@/types/topology';

const mockRefreshBootstrap = vi.fn().mockResolvedValue(null);
const mockSetAdminState = vi.fn();
const mockUpdateCsrf = vi.fn();
const mockApplyTopology = vi.fn();

let mockBootstrapState = {
  loading: false,
  csrfToken: 'csrf_tok_1',
  isAdmin: false,
  adminAuth: {
    mode: 'ip_or_password',
    ip_allowed: false,
    ip_signed_out: false,
  },
  topology: {
    defaultZone: 'General',
    zoneOrder: ['General'],
    zones: {
      General: { label: 'ทั่วไป / General', short: 'General', active: true, sheets: ['B200_Gen'] },
    } as TopologyData['zones'],
    sheets: {
      B200_Gen: { label: '200x250 mm', dot: 'bg-emerald-500', prefix: 'B', zone: 'General', active: true },
    } as TopologyData['sheets'],
  },
  data: {
    admin_configured: true,
    next_code: 'AOI-26-01-009',
    constants: {
      board_types: ['P-Board', 'D-Board'],
      board_sides: ['F-Side', 'B-Side'],
      other_options: ['Bare', 'Bad Mark'],
      other_no_class: ['Bare', 'Bad Mark'],
      defect_labels: {
        '1': 'WRONG COMP.',
        '5': 'TOMBSTONE',
      },
      sheet_dot_palette: { emerald: 'Emerald' },
    },
  },
  refreshBootstrap: mockRefreshBootstrap,
  applyTopology: mockApplyTopology,
  updateCsrf: mockUpdateCsrf,
  setAdminState: mockSetAdminState,
};

vi.mock('@/context/BootstrapContext', () => ({
  useBootstrap: () => mockBootstrapState,
}));

const SAMPLE_SHEET_DATA: SheetDataPayload = {
  zone: 'General',
  zone_label: 'ทั่วไป / General',
  all_zones: false,
  has_sheets: true,
  zone_sheets: [{ key: 'B200_Gen', label: '200x250 mm', dot: 'emerald', count: 1 }],
  sheet: 'B200_Gen',
  shelf_prefix: 'B',
  kpi: {
    total: 1,
    g: 1,
    d: 0,
    gd: 0,
    pct_g: 100,
    capacity: 50,
    used: 1,
    util: 2,
    max_shelf: 1,
    shelf_range: 'Shelf B1 - B1',
  },
  tab_counts: { B200_Gen: 1, ALL: 1 },
  zone_counts: {},
  rack: {
    mag_count: 1,
    is_max: false,
    capacity: 50,
    used_shelves: 1,
    magazines: [],
    next_range: [51, 100],
    can_add_mag: false,
    add_mag_note: '',
  },
  free_shelves: [2, 3],
  free_by_mag: {
    '1': [
      { no: 2, shelf: 'B2' },
      { no: 3, shelf: 'B3' },
    ],
  },
  next_code: 'AOI-26-01-009',
  mag_options: [{ value: 'M1', label: 'Magazine 1st' }],
  defect_labels: { '1': 'WRONG COMP.', '5': 'TOMBSTONE' },
};

describe('BoardFormModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('reveals defect panel for D/GD and clears/locks classification + hides panel for Bare/Bad Mark', async () => {
    const saveSpy = vi.spyOn(boardsApi, 'saveBoard').mockResolvedValue({
      success: true,
      id: 99,
      code: 'AOI-26-01-009',
      shelf: 'B2',
      message: 'saved',
    });

    const onClose = vi.fn();
    const onSaved = vi.fn();

    render(
      <BoardFormModal
        open={true}
        mode="add"
        initialShelf="B2"
        zone="General"
        sheet="B200_Gen"
        sheetData={SAMPLE_SHEET_DATA}
        onClose={onClose}
        onSaved={onSaved}
        onDeleted={vi.fn()}
      />,
    );

    expect(screen.queryByText(/WRONG COMP\./)).not.toBeInTheDocument();

    // Select Defect [D] -> reveals Defect panel & checkboxes
    const radioD = screen.getByRole('radio', { name: /Master \[D\]/i });
    fireEvent.click(radioD);
    expect(screen.getByText(/WRONG COMP\./)).toBeInTheDocument();
    expect(screen.getByPlaceholderText(/ระบุรายละเอียด Other/i)).toBeInTheDocument();

    // Select Other = Bare -> clears & disables G/D/GD radios and hides Defect panel
    const otherSelect = screen.getByLabelText('Other', { selector: 'select' });
    fireEvent.change(otherSelect, { target: { value: 'Bare' } });

    expect(radioD).toBeDisabled();
    expect(radioD).not.toBeChecked();
    expect(screen.queryByText(/WRONG COMP\./)).not.toBeInTheDocument();

    // Revert Other -> submit with D + defects
    fireEvent.change(otherSelect, { target: { value: '' } });
    fireEvent.click(radioD);
    fireEvent.click(screen.getByRole('checkbox', { name: /WRONG COMP\./i }));

    fireEvent.change(screen.getByLabelText(/Product Model/i), { target: { value: 'NKGZ-100' } });
    fireEvent.change(screen.getByLabelText(/Side/i), { target: { value: 'F-Side' } });
    fireEvent.change(screen.getByLabelText(/Board Type/i), { target: { value: 'P-Board' } });

    fireEvent.click(screen.getByRole('button', { name: /บันทึก|Save/i }));

    await waitFor(() => {
      expect(saveSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          zone: 'General',
          sheet: 'B200_Gen',
          shelf: 'B2',
          product: 'NKGZ-100',
          side: 'F-Side',
          board_type: 'P-Board',
          status: 'D',
          pcs_status: '',
          defects: '1',
        }),
      );
      expect(onSaved).toHaveBeenCalled();
    });
  });
});

describe('ExportStationModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('fetches preview counts, builds export download URL, renders format switcher, and has zero Import controls', async () => {
    const previewSpy = vi.spyOn(exportApi, 'fetchExportPreview').mockResolvedValue({
      success: true,
      total_boards: 12,
      matrix_rows: 4,
      cnt_g: 8,
      cnt_d: 3,
      cnt_gd: 1,
      cnt_bare: 0,
      cnt_bad_mark: 0,
      years: { '2026': 12 },
      months: { '12': 12 },
      zone_counts: { General: 12 },
      sheet_counts: { B200_Gen: 12 },
      zones_meta: mockBootstrapState.topology.zones,
      sheets_meta: mockBootstrapState.topology.sheets,
      summary_text: 'Summary test',
    });

    render(
      <ExportStationModal
        open={true}
        initialScope="boards"
        currentFilters={{
          zone: 'General',
          sheet: 'ALL',
          q: '',
          shelf: 'ALL',
          period: 'ALL',
          board_type: 'ALL',
          status: 'ALL',
          other: 'ALL',
          page: 1,
          pageSize: 10,
          sort: 'shelf',
          dir: 'asc',
        }}
        onClose={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(previewSpy).toHaveBeenCalled();
      expect(screen.getAllByText('12').length).toBeGreaterThanOrEqual(1);
    });

    expect(screen.getByRole('button', { name: /Excel/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /CSV/i })).toBeInTheDocument();
    expect(screen.queryByText(/Import Station|นำเข้าไฟล์ Excel/i)).not.toBeInTheDocument();

    const dlLink = screen.getByRole('link', { name: /ส่งออก|Download|Export/i });
    expect(dlLink.getAttribute('href')).toContain('api/export.php');
    expect(dlLink.getAttribute('href')).toContain('export=1');
  });

  it('prunes hidden selectedSheets when selected zones change', async () => {
    const prevTopo = mockBootstrapState.topology;
    mockBootstrapState = {
      ...mockBootstrapState,
      topology: {
        defaultZone: 'General',
        zoneOrder: ['General', 'Plant2'],
        zones: {
          General: { label: 'General', short: 'Gen', active: true, sheets: ['B200_Gen'] },
          Plant2: { label: 'Plant 2', short: 'P2', active: true, sheets: ['P2_A'] },
        },
        sheets: {
          B200_Gen: { label: '200x250 mm', dot: 'bg-emerald-500', prefix: 'B', zone: 'General', active: true },
          P2_A: { label: 'P2 A', dot: 'bg-sky-500', prefix: 'PA', zone: 'Plant2', active: true },
        },
      },
    };
    const previewSpy = vi.spyOn(exportApi, 'fetchExportPreview').mockResolvedValue({
      success: true,
      total_boards: 5,
      matrix_rows: 1,
      cnt_g: 4,
      cnt_d: 1,
      cnt_gd: 0,
      cnt_bare: 0,
      cnt_bad_mark: 0,
      years: {},
      months: {},
      zone_counts: { General: 4, Plant2: 1 },
      sheet_counts: { B200_Gen: 4, P2_A: 1 },
      zones_meta: {},
      sheets_meta: {},
      summary_text: 'Summary',
    });

    try {
      render(
        <ExportStationModal
          open={true}
          initialScope="boards"
          currentFilters={{
            zone: 'General',
            sheet: 'B200_Gen',
            q: '',
            shelf: 'ALL',
            period: 'ALL',
            board_type: 'ALL',
            status: 'ALL',
            other: 'ALL',
            page: 1,
            pageSize: 10,
            sort: 'shelf',
            dir: 'asc',
          }}
          onClose={vi.fn()}
        />,
      );

      // Select Plant2 and deselect General -> B200_Gen is no longer available and should be pruned
      fireEvent.click(screen.getByRole('button', { name: /P2/i }));
      fireEvent.click(screen.getByRole('button', { name: /Gen/i }));

      await waitFor(() => {
        const lastCall = previewSpy.mock.calls.at(-1)?.[0];
        expect(lastCall?.zones).toBe('Plant2');
        expect(lastCall?.sheets).toBe('ALL');
      });
    } finally {
      mockBootstrapState.topology = prevTopo;
    }
  });
});

describe('AdminPage', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    mockBootstrapState = {
      ...mockBootstrapState,
      isAdmin: false,
      data: { ...mockBootstrapState.data, admin_configured: true },
      adminAuth: { mode: 'ip_or_password', ip_allowed: false, ip_signed_out: false },
    };
  });

  it('shows server setup guidance when admin is not configured', () => {
    mockBootstrapState.data.admin_configured = false;
    render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );
    expect(screen.getAllByText(/config\/admin\.php/).length).toBeGreaterThanOrEqual(1);
  });

  it('shows IP auto-login when ip_allowed and ip_signed_out, password login, and sign-out when signed in', async () => {
    mockBootstrapState.adminAuth = {
      mode: 'ip_or_password',
      ip_allowed: true,
      ip_signed_out: true,
    };
    const ipSpy = vi.spyOn(adminApi, 'loginAdminByIp').mockResolvedValue({
      success: true,
      is_admin: true,
      csrf: 'c2',
    });

    const { rerender } = render(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /IP/i }));
    await waitFor(() => expect(ipSpy).toHaveBeenCalledTimes(1));

    mockBootstrapState.isAdmin = true;
    const logoutSpy = vi.spyOn(adminApi, 'logoutAdmin').mockResolvedValue({
      success: true,
      is_admin: false,
      csrf: 'c3',
    });
    rerender(
      <MemoryRouter>
        <AdminPage />
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: /Sign Out|ออกจากระบบ/i }));
    await waitFor(() => expect(logoutSpy).toHaveBeenCalledTimes(1));
  });
});
