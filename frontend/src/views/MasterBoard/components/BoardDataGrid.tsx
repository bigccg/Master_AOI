import React, { useMemo } from 'react';
import { DataGrid, type GridColDef, type GridSortModel } from '@mui/x-data-grid';
import { ArrowRightLeft, Layers } from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge';
import type { BoardTuple } from '@/types/board';
import type { TopologyData } from '@/types/topology';
import type { SortDirection } from '../hooks/useMasterBoardState';

const ALLOWED_PAGE_SIZES = [10, 25, 50, 100] as const;

export function sanitizePageSize(raw: number | string | null | undefined): number {
  if (raw === 'all' || raw === 'ALL') return 100;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 10;
  if (num >= 100) return 100;
  if ((ALLOWED_PAGE_SIZES as readonly number[]).includes(num)) return num;
  for (let i = ALLOWED_PAGE_SIZES.length - 1; i >= 0; i -= 1) {
    if (num >= ALLOWED_PAGE_SIZES[i]) return ALLOWED_PAGE_SIZES[i];
  }
  return 10;
}

export interface BoardGridRow {
  id: number;
  zone: string;
  code: string;
  shelf: string;
  product: string;
  side: string;
  board_type: string;
  status: string;
  pcs_status: string;
  mag_slot: string;
}

export function buildBoardColumns(opts: {
  isAllZones: boolean;
  sheet: string;
  topology: TopologyData;
}): GridColDef<BoardGridRow>[] {
  const canSort = opts.sheet !== 'ALL';

  const baseCols: GridColDef<BoardGridRow>[] = [
    {
      field: 'code',
      headerName: 'Number Code',
      minWidth: 120,
      flex: 0.8,
      sortable: canSort,
      renderCell: (params) => (
        <span className="font-mono font-semibold text-xs">{params.value}</span>
      ),
    },
    {
      field: 'shelf',
      headerName: 'Shelf',
      minWidth: 90,
      flex: 0.6,
      sortable: canSort,
      renderCell: (params) => (
        <span className="badge badge-outline badge-sm font-mono font-bold">
          {params.value}
        </span>
      ),
    },
    {
      field: 'product',
      headerName: 'Product Model',
      minWidth: 180,
      flex: 1.5,
      sortable: canSort,
    },
    {
      field: 'side',
      headerName: 'Side',
      minWidth: 90,
      flex: 0.6,
      sortable: canSort,
    },
    {
      field: 'board_type',
      headerName: 'Board Type',
      minWidth: 115,
      flex: 0.8,
      sortable: canSort,
    },
    {
      field: 'status',
      headerName: 'G+D',
      minWidth: 95,
      flex: 0.6,
      sortable: canSort,
      renderCell: (params) => <StatusBadge value={String(params.value || '')} />,
    },
    {
      field: 'pcs_status',
      headerName: 'OTHER',
      minWidth: 110,
      flex: 0.8,
      sortable: canSort,
      renderCell: (params) => <StatusBadge value={String(params.value || '')} />,
    },
    {
      field: 'mag_slot',
      headerName: 'Magazine / Slot',
      minWidth: 150,
      flex: 1,
      sortable: false,
    },
  ];

  if (opts.isAllZones) {
    const zoneCol: GridColDef<BoardGridRow> = {
      field: 'zone',
      headerName: 'Zone',
      minWidth: 105,
      flex: 0.7,
      sortable: false,
      renderCell: (params) => {
        const key = String(params.value || '');
        const label = opts.topology.zones[key]?.short || key;
        return (
          <span
            title={opts.topology.zones[key]?.label || key}
            className="badge badge-primary badge-soft badge-sm font-semibold"
          >
            {label}
          </span>
        );
      },
    };
    return [zoneCol, ...baseCols];
  }

  return baseCols;
}

export interface BoardDataGridProps {
  rows: BoardTuple[];
  total: number;
  loading: boolean;
  error?: string | null;
  hasSheets?: boolean;
  zone?: string;
  isAllZones: boolean;
  sheet: string;
  page: number;
  pageSize: number;
  sort: string;
  dir: SortDirection;
  topology: TopologyData;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onSortChange: (sort: string, dir: SortDirection) => void;
  onEditBoard: (id: number) => void;
  onSwitchDefaultZone?: () => void;
  onRetry?: () => void;
  disableVirtualization?: boolean;
}

const BoardDataGrid: React.FC<BoardDataGridProps> = ({
  rows,
  total,
  loading,
  error = null,
  hasSheets = true,
  zone = '',
  isAllZones,
  sheet,
  page,
  pageSize,
  sort,
  dir,
  topology,
  onPageChange,
  onPageSizeChange,
  onSortChange,
  onEditBoard,
  onSwitchDefaultZone,
  onRetry,
  disableVirtualization = false,
}) => {
  const safePageSize = sanitizePageSize(pageSize);

  const gridRows = useMemo<BoardGridRow[]>(
    () =>
      rows.map(([code, shelf, product, side, board_type, status, pcs_status, mag_slot, id, rowZone]) => ({
        id: Number(id),
        zone: rowZone,
        code,
        shelf,
        product,
        side,
        board_type,
        status,
        pcs_status,
        mag_slot,
      })),
    [rows],
  );

  const columns = useMemo(
    () => buildBoardColumns({ isAllZones, sheet, topology }),
    [isAllZones, sheet, topology],
  );

  const sortModel = useMemo<GridSortModel>(
    () => (sheet === 'ALL' ? [] : [{ field: sort, sort: dir }]),
    [sheet, sort, dir],
  );

  if (!hasSheets && zone) {
    const defZone = topology.defaultZone;
    const defLabel = topology.zones[defZone]?.short || defZone;
    return (
      <div className="card bg-base-100 border border-base-300 shadow-xs">
        <div className="card-body items-center text-center py-12 gap-3">
          <div className="w-11 h-11 rounded-full bg-warning/15 text-warning grid place-items-center">
            <Layers size={20} />
          </div>
          <h3 className="font-bold text-sm">ยังไม่มี Shelf ในโซน {zone}</h3>
          <p className="text-xs text-base-content/70 max-w-md">
            โซนนี้ยังไม่มี Shelf กำหนดค่าไว้ในระบบ ข้อมูลในโซนอื่นยังคงใช้งานได้ตามปกติ
          </p>
          {onSwitchDefaultZone && zone !== defZone ? (
            <button type="button" onClick={onSwitchDefaultZone} className="btn btn-primary btn-sm gap-1.5">
              <ArrowRightLeft size={14} />
              กลับไปโซน {defLabel}
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="alert alert-error shadow-xs justify-between">
        <span className="text-sm">{error}</span>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn btn-sm">
            ลองใหม่ / Retry
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-base-300 bg-base-200/50">
        <span className="text-xs font-bold uppercase tracking-wider text-base-content/75">
          Master AOI Board Records
        </span>
        <span className="badge badge-ghost badge-sm font-mono">
          {total.toLocaleString()} items
        </span>
      </div>
      <div className="w-full" style={{ minHeight: 420 }}>
        <DataGrid
          rows={gridRows}
          columns={columns}
          rowCount={total}
          loading={loading}
          paginationMode="server"
          sortingMode="server"
          pageSizeOptions={[10, 25, 50, 100]}
          paginationModel={{
            page: Math.max(0, page - 1),
            pageSize: safePageSize,
          }}
          onPaginationModelChange={(model) => {
            if (model.pageSize !== safePageSize) {
              onPageSizeChange(sanitizePageSize(model.pageSize));
            } else {
              onPageChange(model.page + 1);
            }
          }}
          sortModel={sortModel}
          onSortModelChange={(model) => {
            if (sheet === 'ALL') return;
            const first = model[0];
            if (first?.field) {
              onSortChange(first.field, first.sort === 'desc' ? 'desc' : 'asc');
            }
          }}
          onRowClick={(params) => onEditBoard(Number(params.id))}
          disableRowSelectionOnClick
          disableColumnMenu
          disableVirtualization={disableVirtualization}
          autoHeight
          sx={{
            border: 0,
            '& .MuiDataGrid-row': { cursor: 'pointer' },
            '& .MuiDataGrid-cell': { display: 'flex', alignItems: 'center' },
          }}
        />
      </div>
    </div>
  );
};

export default BoardDataGrid;
