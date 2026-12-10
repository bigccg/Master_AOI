import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { BootstrapGate, BootstrapProvider } from '@/aoi/BootstrapContext';
import DrawerMenu from '@/Layout/LayoutDrawer/Drawer.Config/DrawerMenu';
import PmPage from '../main/Page';
import { addMonthsYm, computePreviewNextDue, formatDisplayYm } from '../hooks/pmQuery';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const PM_BOOTSTRAP = {
  success: true,
  data: {
    csrfToken: 'csrf-pm-test',
    isAdmin: true,
    defectLabels: {},
    otherNoClass: ['Bare', 'Bad Mark'],
    perPage: 10,
    topology: {
      defaultZone: 'General',
      zoneOrder: ['General', 'AIXZ'],
      zones: {
        General: { label: 'ทั่วไป / General', short: 'General', active: true, sheets: ['B200_Gen'] },
        AIXZ: { label: 'AIXZ / โซน AIXZ', short: 'AIXZ', active: true, sheets: ['AX100'] },
      },
      sheets: {
        B200_Gen: { label: 'B200_Gen', zone: 'General', prefix: 'B', dot: 'bg-emerald-500', active: true },
        AX100: { label: 'AX100', zone: 'AIXZ', prefix: 'AX', dot: 'bg-sky-500', active: true },
      },
    },
    pmOperators: [{ name: 'Somchai', count: 3 }],
    pmSummary: { total: 2, overdue: 0, due_this_month: 0, due_soon: 1, normal: 1, action_needed: 1 },
  },
};

const PM_LIST = {
  success: true,
  today: '2026-03-26',
  zone: 'ALL',
  kpi: { total: 2, overdue: 0, due_this_month: 0, due_soon: 1, normal: 1, action_needed: 1 },
  due_months: [
    { value: '2026-04', label: '04/26', count: 1 },
    { value: '2026-05', label: '05/26', count: 1 },
  ],
  data: [
    {
      board_id: 101,
      code: 'AOI-P1-26-01-001',
      product: 'PROD-ALPHA',
      zone: 'General',
      zone_label: 'ทั่วไป / General',
      sheet: 'B200_Gen',
      shelf: 'B1',
      shelf_no: 1,
      side: 'F-Side',
      board_type: 'ES3261A',
      status: 'G',
      pcs_status: '',
      created_at: '2026-01-15 09:00:00',
      base_ym: '2026-01',
      base_display: '01/26',
      last_pm_at: null,
      last_pm_by: null,
      last_pm_note: null,
      pm_count: 0,
      next_due_ym: '2026-04',
      next_due_display: '04/26',
      pm_status: 'due_soon',
      urgency_rank: 2,
      days_until_due: 6,
      days_overdue: 0,
      warn_start_date: '2026-03-25',
      due_start_date: '2026-04-01',
      export_enabled: true,
    },
    {
      board_id: 102,
      code: 'AOI-P1-26-02-001',
      product: 'PROD-BETA',
      zone: 'General',
      zone_label: 'ทั่วไป / General',
      sheet: 'B200_Gen',
      shelf: 'B2',
      shelf_no: 2,
      side: 'B-Side',
      board_type: 'Aluminum',
      status: '',
      pcs_status: 'Bare',
      created_at: '2026-02-10 09:00:00',
      base_ym: '2026-02',
      base_display: '02/26',
      last_pm_at: null,
      last_pm_by: null,
      last_pm_note: null,
      pm_count: 1,
      next_due_ym: '2026-05',
      next_due_display: '05/26',
      pm_status: 'normal',
      urgency_rank: 3,
      days_until_due: 36,
      days_overdue: 0,
      warn_start_date: '2026-04-24',
      due_start_date: '2026-05-01',
      export_enabled: false,
    },
  ],
  total: 2,
  page: 1,
  pages: 1,
};

describe('pmQuery month-to-month helpers', () => {
  test('rolls 3-month cycles across year boundaries cleanly', () => {
    expect(addMonthsYm('2025-01', 3)).toBe('2025-04');
    expect(addMonthsYm('2025-10', 3)).toBe('2026-01');
    expect(addMonthsYm('2025-12', 3)).toBe('2026-03');
    expect(formatDisplayYm('2026-03')).toBe('03/26');
  });

  test('computePreviewNextDue preserves phase for early, on-time, and overdue catch-up', () => {
    expect(computePreviewNextDue('2026-04', '2026-03-26')).toBe('2026-07');
    expect(computePreviewNextDue('2025-12', '2025-12-10')).toBe('2026-03');
    expect(computePreviewNextDue('2025-04', '2026-12-10')).toBe('2027-01');
  });
});

describe('PmPage integration', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn((input: RequestInfo | URL) => {
      const u = new URL(String(input), 'http://x');
      if (u.pathname.endsWith('/api/bootstrap.php')) {
        return Promise.resolve(json(PM_BOOTSTRAP));
      }
      if (u.pathname.endsWith('/api/pm.php')) {
        return Promise.resolve(json(PM_LIST));
      }
      if (u.pathname.endsWith('/api/pm_export.php')) {
        return Promise.resolve(
          json({
            success: true,
            template_pending: true,
            message: 'ข้อมูลเอกสารพร้อมใช้งานแล้ว',
            document: {
              generated_at: '2026-03-26 10:00:00',
              board: {
                board_id: 101,
                code: 'AOI-P1-26-01-001',
                product: 'PROD-ALPHA',
                zone: 'General',
                zone_label: 'ทั่วไป / General',
                sheet: 'B200_Gen',
                shelf: 'B1',
                side: 'F-Side',
                board_type: 'ES3261A',
                status: 'G',
                pcs_status: '',
                created_at: '2026-01-15 09:00:00',
              },
              pm: {
                cycle_ym: '2026-04',
                cycle_display: '04/26',
                pm_status: 'due_soon',
                days_until_due: 6,
                days_overdue: 0,
                last_pm_at: null,
                last_pm_by: null,
                pm_count: 0,
              },
              signoff_fields: ['Prepared By', 'Checked By', 'Approved By'],
            },
          }),
        );
      }
      if (u.pathname.endsWith('/api/pm_complete.php')) {
        return Promise.resolve(
          json({
            success: true,
            message: 'บันทึกทำ PM บอร์ด AOI-P1-26-01-001 เรียบร้อยแล้ว (รอบถัดไป 07/26)',
            pm_summary: { total: 2, overdue: 0, due_this_month: 0, due_soon: 0, normal: 2, action_needed: 0 },
          }),
        );
      }
      if (u.pathname.endsWith('/api/pm_history.php')) {
        return Promise.resolve(
          json({
            success: true,
            board: PM_LIST.data[1],
            logs: [
              {
                id: 55,
                board_id: 102,
                board_code: 'AOI-P1-26-02-001',
                product: 'PROD-BETA',
                due_ym: '2026-02',
                due_display: '02/26',
                next_due_ym: '2026-05',
                next_due_display: '05/26',
                completed_by: 'Somchai',
                note: 'Cleaned',
                completed_at: '2026-02-15 11:00:00',
                is_latest: true,
              },
            ],
          }),
        );
      }
      return Promise.reject(new Error(`Unexpected URL: ${u.pathname}`));
    });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const renderPage = async () => {
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/pm.html']}>
          <BootstrapProvider page="pm">
            <BootstrapGate>
              <PmPage />
            </BootstrapGate>
          </BootstrapProvider>
        </MemoryRouter>,
      );
    });
  };

  test('renders PM table with Next Due, 7-day export gating, export preview, completion and history', async () => {
    await renderPage();

    expect(await screen.findByText('PROD-ALPHA')).toBeInTheDocument();
    expect(screen.getByText('PROD-BETA')).toBeInTheDocument();
    expect(screen.getByTestId('pm-next-due-101')).toHaveTextContent('04/26');
    expect(screen.getByTestId('pm-next-due-102')).toHaveTextContent('05/26');

    // Export enabled for due_soon (101), disabled for normal (102)
    expect(screen.getByTestId('pm-export-btn-101')).toBeEnabled();
    expect(screen.getByTestId('pm-export-btn-102')).toBeDisabled();

    // Open export preview modal
    await act(async () => {
      fireEvent.click(screen.getByTestId('pm-export-btn-101'));
    });
    const exportDialog = await screen.findByRole('dialog', { name: /Export เอกสารสำหรับเซ็น PM/, hidden: true });
    expect(await within(exportDialog).findByText(/QF-P1-PDS-1277 REV\.1 — AOI Board PM Sheet/i)).toBeInTheDocument();
    const singleLink = within(exportDialog).getByTestId('pm-single-download-link');
    expect(singleLink).toHaveAttribute('href', expect.stringContaining('api/pm_export.php'));
    expect(singleLink).toHaveAttribute('href', expect.stringContaining('board_id=101'));
    expect(singleLink).toHaveAttribute('href', expect.stringContaining('format=xlsx'));
    await act(async () => {
      fireEvent.click(within(exportDialog).getByRole('button', { name: 'ปิด', hidden: true }));
    });

    // Open Bulk Export modal and verify download URL + scope switch
    await act(async () => {
      fireEvent.click(screen.getByTestId('pm-bulk-export-btn'));
    });
    const bulkDialog = await screen.findByRole('dialog', { name: /Export เอกสาร PM รวม/, hidden: true });
    const bulkLink = within(bulkDialog).getByTestId('pm-bulk-download-link');
    expect(bulkLink).toHaveAttribute('href', expect.stringContaining('mode=bulk'));
    expect(bulkLink).toHaveAttribute('href', expect.stringContaining('scope=all'));
    expect(within(bulkDialog).getByTestId('pm-bulk-summary')).toHaveTextContent('2 รายการ → 1 ใบ');
    fireEvent.click(within(bulkDialog).getByText(/เฉพาะรายการที่ต้องทำ/));
    expect(bulkLink).toHaveAttribute('href', expect.stringContaining('scope=action_needed'));
    await act(async () => {
      fireEvent.click(within(bulkDialog).getByRole('button', { name: 'ยกเลิก', hidden: true }));
    });

    // Open Complete PM modal and submit
    await act(async () => {
      fireEvent.click(screen.getByTestId('pm-complete-btn-101'));
    });
    const completeDialog = await screen.findByRole('dialog', { name: /บันทึกทำ PM เสร็จ/, hidden: true });
    expect(within(completeDialog).getByText('04/26')).toBeInTheDocument();
    expect(within(completeDialog).getByText('07/26')).toBeInTheDocument();
    fireEvent.change(within(completeDialog).getByLabelText(/ผู้ทำ PM/), { target: { value: 'Somchai' } });
    await act(async () => {
      fireEvent.click(within(completeDialog).getByRole('button', { name: /ยืนยันทำ PM เสร็จ/, hidden: true }));
    });
    expect(await screen.findByText(/รอบถัดไป 07\/26/)).toBeInTheDocument();

    // Open History modal and verify Admin sees Undo button for latest log
    await act(async () => {
      fireEvent.click(screen.getByTestId('pm-history-btn-102'));
    });
    const historyDialog = await screen.findByRole('dialog', { name: /ประวัติการทำ PM/, hidden: true });
    expect(await within(historyDialog).findByTestId('pm-undo-log-55')).toBeInTheDocument();
  });

  test('DrawerMenu shows action_needed alert badge next to AOI PM when bootstrap has pmSummary', async () => {
    await act(async () => {
      render(
        <MemoryRouter initialEntries={['/index.html']}>
          <BootstrapProvider page="pm">
            <DrawerMenu isOpen toggleDrawer={() => {}} />
          </BootstrapProvider>
        </MemoryRouter>,
      );
    });
    const pmLink = (await screen.findByText('AOI PM')).closest('a')!;
    expect(await within(pmLink).findByText('1')).toBeInTheDocument();
  });
});
