import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import BoardDataGrid, {
  buildBoardColumns,
  sanitizePageSize,
} from '../components/BoardDataGrid';
import RackMapSection from '../components/RackMapSection';
import DefectMatrixSection from '../components/DefectMatrixSection';
import * as boardsApi from '@/utility/Service/API/boardsApi';
import type { BoardTuple, MatrixRow, SheetDataPayload } from '@/types/board';
import type { TopologyData } from '@/types/topology';

const SAMPLE_TOPO: TopologyData = {
  defaultZone: 'General',
  zoneOrder: ['General', 'AIXZ'],
  zones: {
    General: { label: 'ทั่วไป / General', short: 'General', active: true, sheets: ['B200_Gen'] },
    AIXZ: { label: 'AIXZ Line', short: 'AIXZ', active: true, sheets: ['A100_AIXZ'] },
  },
  sheets: {
    B200_Gen: { label: '200x250 mm', dot: 'emerald', prefix: 'B', zone: 'General', active: true },
    A100_AIXZ: { label: '100x100 mm', dot: 'blue', prefix: 'A', zone: 'AIXZ', active: true },
  },
};

const SAMPLE_ROWS: BoardTuple[] = [
  ['0001', 'B1', 'MODEL-X', 'F-Side', 'P-Board', 'G', '', 'M1 / Slot 1', '101', 'General'],
  ['0002', 'B2', 'MODEL-Y', 'B-Side', 'D-Board', 'D', 'Bare', 'M1 / Slot 2', '102', 'AIXZ'],
];

describe('BoardDataGrid & sanitizePageSize', () => {
  it('clamps out-of-range page sizes cleanly to MIT DataGrid max 100', () => {
    expect(sanitizePageSize(500)).toBe(100);
    expect(sanitizePageSize('all')).toBe(100);
    expect(sanitizePageSize(25)).toBe(25);
    expect(sanitizePageSize(50)).toBe(50);
    expect(sanitizePageSize(0)).toBe(10);
    expect(sanitizePageSize(undefined)).toBe(10);
  });

  it('includes Zone column only when isAllZones=true and disables sorting when sheet=ALL', () => {
    const singleCols = buildBoardColumns({ isAllZones: false, sheet: 'B200_Gen', topology: SAMPLE_TOPO });
    expect(singleCols.some((c) => c.field === 'zone')).toBe(false);
    expect(singleCols.find((c) => c.field === 'code')?.sortable).toBe(true);
    expect(singleCols.find((c) => c.field === 'mag_slot')?.sortable).toBe(false);

    const allZonesCols = buildBoardColumns({ isAllZones: true, sheet: 'ALL', topology: SAMPLE_TOPO });
    expect(allZonesCols[0].field).toBe('zone');
    expect(allZonesCols.every((c) => c.sortable === false)).toBe(true);
  });

  it('renders rows and invokes onEditBoard(id) on row click', () => {
    const onEditBoard = vi.fn();
    render(
      <BoardDataGrid
        rows={SAMPLE_ROWS}
        total={2}
        loading={false}
        isAllZones={true}
        sheet="ALL"
        page={1}
        pageSize={10}
        sort="shelf"
        dir="asc"
        topology={SAMPLE_TOPO}
        onPageChange={vi.fn()}
        onPageSizeChange={vi.fn()}
        onSortChange={vi.fn()}
        onEditBoard={onEditBoard}
        disableVirtualization
      />,
    );

    expect(screen.getByText('MODEL-X')).toBeInTheDocument();
    expect(screen.getByText('AIXZ')).toBeInTheDocument();

    fireEvent.click(screen.getByText('MODEL-X'));
    expect(onEditBoard).toHaveBeenCalledWith(101);
  });
});

describe('RackMapSection', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders 50 shelves per magazine, triggers callbacks, and confirms addMagazine when max', async () => {
    const shelves = Array.from({ length: 50 }, (_, idx) => {
      const no = idx + 1;
      const occupied = no === 1;
      return {
        no,
        shelf: `B${no}`,
        occupied,
        status: occupied ? 'G' : null,
        data: occupied
          ? { id: 501, shelf: 'B1', code: '0001', product: 'M1-PROD', status: 'G', pcs_status: '' }
          : null,
      };
    });

    const sheetData: SheetDataPayload = {
      zone: 'General',
      zone_label: 'ทั่วไป / General',
      all_zones: false,
      has_sheets: true,
      zone_sheets: [{ key: 'B200_Gen', label: '200x250 mm', dot: 'emerald', count: 50 }],
      sheet: 'B200_Gen',
      shelf_prefix: 'B',
      kpi: {
        total: 50,
        g: 50,
        d: 0,
        gd: 0,
        pct_g: 100,
        capacity: 50,
        used: 50,
        util: 100,
        max_shelf: 50,
        shelf_range: 'Shelf B1 - B50',
      },
      tab_counts: { B200_Gen: 50, ALL: 50 },
      zone_counts: {},
      rack: {
        mag_count: 1,
        is_max: true,
        capacity: 50,
        used_shelves: 50,
        magazines: [{ mag: 1, title: 'Magazine 1st', from: 1, to: 50, used: 50, full: true, shelves }],
        next_range: [51, 100],
        can_add_mag: true,
        add_mag_note: '',
      },
      free_shelves: [],
      free_by_mag: {},
      next_code: '0051',
      mag_options: [{ value: 'M1', label: 'Magazine 1st' }],
      defect_labels: { '1': 'WRONG COMP.' },
    };

    const onSelectEmptyShelf = vi.fn();
    const onEditBoard = vi.fn();
    const onRefresh = vi.fn().mockResolvedValue(undefined);
    const addMagSpy = vi.spyOn(boardsApi, 'addMagazine').mockResolvedValue({
      success: true,
      magazines: 2,
    });

    render(
      <RackMapSection
        sheetData={sheetData}
        onSelectEmptyShelf={onSelectEmptyShelf}
        onEditBoard={onEditBoard}
        onMagazineAdded={onRefresh}
      />,
    );

    expect(screen.getByText('B1')).toBeInTheDocument();
    expect(screen.getByText('B50')).toBeInTheDocument();
    expect(screen.getByText(/Magazine is Max/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'B1' }));
    expect(onEditBoard).toHaveBeenCalledWith(501);

    fireEvent.click(screen.getByRole('button', { name: 'B2' }));
    expect(onSelectEmptyShelf).toHaveBeenCalledWith('B2', 2);

    fireEvent.click(screen.getByRole('button', { name: /Add Magazine/i }));
    expect(screen.getByText(/Shelf B51-B100/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Confirm/i }));

    await waitFor(() => {
      expect(addMagSpy).toHaveBeenCalledWith({
        zone: 'General',
        sheet: 'B200_Gen',
        magazines: 1,
      });
      expect(onRefresh).toHaveBeenCalled();
    });
  });
});

describe('DefectMatrixSection', () => {
  it('renders single/grouped defect rows with DEFECT_LABELS legend and OTHER note tooltip', () => {
    const row: MatrixRow = {
      id: 77,
      zone: 'General',
      sheet: 'B200_Gen',
      code: '0077',
      shelf: 'B12',
      shelf_no: 12,
      product: 'P-DEFECT',
      status: 'D',
      defects: [1, 5],
      other: true,
      other_text: 'Bent pin near J4',
    };

    const onEditBoard = vi.fn();
    render(
      <DefectMatrixSection
        isAllZones={true}
        groups={[{ zone: 'General', label: 'ทั่วไป / General', total: 1, data: [row] }]}
        rows={[row]}
        total={1}
        defectLabels={{ '1': 'WRONG COMP.', '5': 'TOMBSTONE' }}
        topology={SAMPLE_TOPO}
        loading={false}
        onEditBoard={onEditBoard}
      />,
    );

    expect(screen.getByText('P-DEFECT')).toBeInTheDocument();
    expect(screen.getByText(/WRONG COMP\./)).toBeInTheDocument();
    expect(screen.getByTitle('Bent pin near J4')).toBeInTheDocument();

    fireEvent.click(screen.getByText('P-DEFECT'));
    expect(onEditBoard).toHaveBeenCalledWith(77);
  });
});
