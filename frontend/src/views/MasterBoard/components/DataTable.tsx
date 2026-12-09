// Data table card: AOI components/data-table.php + assets/js/components/data-table/
// (table.js columns, empty / loading / error states; pagination.js footer;
// loader.js is useBoardLoads). MUI DataGrid with server-side paging: the grid
// shows one server page (rowCount = total, 0-based paging model from
// toGridPaging), the footer below it pages the way AOI does (10 / 50 / 100 /
// 500 / ALL, which the MIT grid's own footer cannot). Rows are keyed by board
// id, so a live sync update keeps unchanged rows mounted; changed rows get
// .is-live-flash.
import { createContext, memo, useContext, useMemo, type ReactNode } from 'react';
import Button from '@mui/material/Button';
import Pagination from '@mui/material/Pagination';
import { alpha, keyframes } from '@mui/material/styles';
import { DataGrid, type GridColDef, type GridRenderCellParams } from '@mui/x-data-grid';
import { ArrowLeftRight, Layers } from 'lucide-react';
import { MSG } from '@/aoi/messages';
import type { BoardRow, Topology } from '@/aoi/types';
import { pageRange, toGridPaging, type PageSize, type TableView } from '../hooks/boardQuery';
import { defaultZone, isAllZones, zoneHasSheets, zoneMeta } from '../hooks/topology';
import { CellPcs, CellShelf, CellStatus, CellText, Spinner } from './cells';

type Props = {
  topology: Topology;
  zone: string;
  sheet: string;
  view: TableView;
  busy: boolean;
  page: number;
  pageSize: PageSize;
  filtered: boolean; // hasActiveFilters()
  flashIds: ReadonlySet<string>;
  onPage: (page: number) => void;
  onRetry: () => void;
  onSwitchZone: (zone: string) => void;
  // Edit Mode (board modal) — Task 4
  onOpen?: (id: string) => void;
};

type GridRow = {
  id: string;
  code: string;
  shelf: string;
  product: string;
  side: string;
  boardType: string;
  status: string;
  pcs: string;
  magSlot: string;
  zone: string;
  zoneShort: string;
  zoneLabel: string;
};

const toGridRow = (t: Topology) => (r: BoardRow): GridRow => {
  const zm = zoneMeta(t, r[9]);
  return {
    id: String(r[8]),
    code: r[0],
    shelf: r[1],
    product: r[2],
    side: r[3],
    boardType: r[4],
    status: r[5],
    pcs: r[6],
    magSlot: r[7],
    zone: r[9],
    zoneShort: zm.short || r[9],
    zoneLabel: zm.label,
  };
};

const text = (p: GridRenderCellParams<GridRow>) => <CellText v={p.value} />;

const COLUMNS: GridColDef<GridRow>[] = [
  { field: 'code', headerName: 'Number Code', flex: 1.2, minWidth: 160, renderCell: text },
  { field: 'shelf', headerName: 'Shelf', width: 100, renderCell: (p) => <CellShelf v={p.value} /> },
  { field: 'product', headerName: 'Product Model', flex: 1.4, minWidth: 170, renderCell: text },
  { field: 'side', headerName: 'Side', width: 80, renderCell: text },
  { field: 'boardType', headerName: 'Board Type', width: 120, renderCell: text },
  { field: 'status', headerName: 'G+D', width: 80, align: 'center', headerAlign: 'center', renderCell: (p) => <CellStatus v={p.value} /> },
  { field: 'pcs', headerName: 'OTHER', width: 100, renderCell: (p) => <CellPcs v={p.value} /> },
  { field: 'magSlot', headerName: 'Magazine / Slot', flex: 1, minWidth: 140, renderCell: text },
];
// All Zones view: rows of several zones share one table, so a Zone column leads (row[9])
const ZONE_COLUMN: GridColDef<GridRow> = {
  field: 'zoneShort',
  headerName: 'Zone',
  width: 110,
  renderCell: (p) => (
    <span className="truncate" title={p.row.zoneLabel}>
      {p.row.zoneShort}
    </span>
  ),
};

const flash = keyframes`from { background-color: var(--flash-bg); } to { background-color: transparent; }`;

function Centered({ children, role }: { children: ReactNode; role?: 'status' | 'alert' }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2 px-4 py-10 text-center text-xs text-base-content/60" role={role}>
      {children}
    </div>
  );
}

// The grid's "no rows" overlay: empty zone, error + retry, or AOI's empty texts
function Overlay(p: Props) {
  const { topology: t, zone, view } = p;
  if (!zoneHasSheets(t, zone)) {
    const defKey = defaultZone(t);
    const def = zoneMeta(t, defKey);
    return (
      <Centered role="status">
        <div className="flex size-10 items-center justify-center rounded-full bg-warning/15 text-warning" aria-hidden="true">
          <Layers size={18} />
        </div>
        <span className="text-sm font-semibold text-base-content">{MSG.emptyZoneTitle(zone)}</span>
        <span className="max-w-lg leading-relaxed">{MSG.emptyZoneDesc(zone, def.label, def.short || defKey)}</span>
        {zone === defKey ? null : (
          <Button
            size="small"
            variant="contained"
            color="success"
            disableElevation
            startIcon={<ArrowLeftRight size={14} aria-hidden="true" />}
            onClick={() => p.onSwitchZone(defKey)}
            sx={{ mt: 1, textTransform: 'none', fontWeight: 600 }}
          >
            {MSG.emptyZoneCta(def.short || defKey)}
          </Button>
        )}
      </Centered>
    );
  }
  if (view.status === 'error') {
    return (
      <Centered role="alert">
        <span className="text-sm font-medium text-error">{MSG.error}</span>
        <span>{MSG.errorHint}</span>
        <Button size="small" variant="outlined" onClick={p.onRetry} sx={{ mt: 1, textTransform: 'none', fontWeight: 600 }}>
          {MSG.retry}
        </Button>
      </Centered>
    );
  }
  const sub = p.filtered
    ? MSG.emptyFiltered
    : isAllZones(zone)
      ? MSG.emptyAllZones
      : p.sheet === 'ALL'
        ? MSG.emptyAllSheets
        : MSG.emptyNone;
  return (
    <Centered>
      <span className="text-sm font-medium text-base-content">{MSG.empty}</span>
      <span className="max-w-xl">{sub}</span>
    </Centered>
  );
}

// the grid's slots must be stable components: the overlay reads the table's props from here
const OverlayProps = createContext<Props | null>(null);
function NoRows() {
  const p = useContext(OverlayProps);
  return p ? <Overlay {...p} /> : null;
}

function Loading() {
  return (
    <Centered role="status">
      <Spinner />
      <span>{MSG.loading}</span>
    </Centered>
  );
}

// pagination.js footer: "Showing x to y of z results" + pages
// (first 3, last 3, current ±1 — MUI Pagination boundaryCount 3, siblingCount 1)
function Footer({ view, page, pageSize, onPage }: Pick<Props, 'view' | 'page' | 'pageSize' | 'onPage'>) {
  const range = view.status === 'error' ? null : pageRange(page, pageSize, view.total);
  if (!range) return <div id="pagination-footer" hidden />;
  return (
    <div
      id="pagination-footer"
      className="flex flex-col items-center justify-between gap-2 border-t border-base-300 px-4 py-2.5 sm:flex-row"
    >
      <p className="text-xs text-base-content/70">
        Showing <b className="font-semibold">{range.from}</b> to <b className="font-semibold">{range.to}</b> of{' '}
        <b className="font-semibold">{view.total}</b> results
      </p>
      <Pagination
        size="small"
        shape="rounded"
        color="primary"
        count={range.pages}
        page={Math.min(page, range.pages)}
        boundaryCount={3}
        siblingCount={1}
        onChange={(_, p) => onPage(p)}
        getItemAriaLabel={(type, p) =>
          type === 'page' ? `Page ${p}` : type === 'next' ? 'Next page' : type === 'previous' ? 'Previous page' : type
        }
        aria-label="Pagination"
      />
    </div>
  );
}

const SLOTS = { noRowsOverlay: NoRows, loadingOverlay: Loading };

function DataTable(p: Props) {
  const zoneCol = isAllZones(p.zone);
  const columns = useMemo(() => (zoneCol ? [ZONE_COLUMN, ...COLUMNS] : COLUMNS), [zoneCol]);
  const { topology } = p;
  const showRows = zoneHasSheets(topology, p.zone) && p.view.status === 'ready';
  const rows = useMemo(() => (showRows ? p.view.rows.map(toGridRow(topology)) : []), [showRows, p.view.rows, topology]);
  const loading = zoneHasSheets(topology, p.zone) && p.view.status === 'loading';
  const open = (id: string) => {
    if (!p.onOpen) return;
    if ((window.getSelection?.()?.toString().length ?? 0) > 0) return; // selecting text is not a click
    p.onOpen(id);
  };

  return (
    <OverlayProps.Provider value={p}>
    <div className="card card-border border-base-300 bg-base-100 shadow-sm overflow-hidden">
      <div id="table-wrapper" aria-busy={p.busy ? 'true' : 'false'} className="flex flex-col">
        <DataGrid<GridRow>
          rows={rows}
          columns={columns}
          aria-label={`Board records (${p.zone})`}
          paginationMode="server"
          rowCount={p.view.total}
          paginationModel={toGridPaging(p.page, p.pageSize)}
          hideFooter
          loading={loading}
          disableVirtualization
          disableColumnMenu
          disableColumnSorting
          disableColumnFilter
          disableRowSelectionOnClick
          density="compact"
          getRowClassName={(r) => (p.flashIds.has(String(r.id)) ? 'is-live-flash' : '')}
          onRowClick={(r) => open(String(r.id))}
          onCellKeyDown={(params, e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            open(String(params.id));
          }}
          slots={SLOTS}
          sx={(theme) => ({
            border: 0,
            borderRadius: 0,
            '--DataGrid-overlayHeight': '260px',
            '--flash-bg': alpha(theme.palette.warning.main, 0.3),
            '& .MuiDataGrid-columnHeaderTitle': { fontWeight: 600 },
            '& .MuiDataGrid-row': { cursor: p.onOpen ? 'pointer' : 'default' },
            '& .is-live-flash': { animation: `${flash} 2s ease-out` },
            '& .MuiDataGrid-cell:focus, & .MuiDataGrid-cell:focus-within': {
              outline: `2px solid ${theme.palette.primary.main}`,
              outlineOffset: -2,
            },
          })}
        />
      </div>
      <Footer view={p.view} page={p.page} pageSize={p.pageSize} onPage={p.onPage} />
    </div>
    </OverlayProps.Provider>
  );
}

export default memo(DataTable);
