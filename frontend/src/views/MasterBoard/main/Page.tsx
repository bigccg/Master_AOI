// Master Board (index.html) — AOI index.php, read side. Section order as AOI:
// (flash = aoi/flash.ts toasts) KPI cards, filters, data table, Defect Matrix,
// rack map; the zone / shelf selectors and page buttons of AOI's header come
// first (components/layout/app-header.php + sheet-tabs.php).
// State, URL sync, data loads and live sync: hooks/useBoardState.ts.
// Look: the template's — MUI (DataGrid, Tabs, TextField, Button, Chip) and
// daisyUI cards in theme colours; charts (Defect Matrix, rack map) in Recharts.
// Hooks for later tasks: onAddBoard / onOpen / onSlotClick / onAddMagazine
// (Task 4: board modal, rack cell -> edit / add, Add Magazine), onExportStation (Task 5).
// Master SPI (views/MasterSpi) is this page under <DataLineProvider line="spi">: same UI,
// every request goes to the SPI data set (useDataLine in the hooks).
import { useEffect } from 'react';
import { useBoardBootstrap } from '@/aoi/BootstrapContext';
import { onDataChanged } from '@/aoi/dataEvents';
import BoardHeader from '../components/BoardHeader';
import DataTable from '../components/DataTable';
import { useDataLine } from '@/aoi/dataLine';
import DefectMatrixLink from '../components/DefectMatrixLink';
import Filters from '../components/Filters';
import KpiCards from '../components/KpiCards';
import RackMap from '../components/RackMap';
import SheetTabs from '../components/SheetTabs';
import { insertBlockedReason, zoneMeta } from '../hooks/topology';
import { hasActiveFilters, useBoardState } from '../hooks/useBoardState';

const MasterBoardPage = () => {
  const { data: boot } = useBoardBootstrap();
  const b = useBoardState(boot);
  const line = useDataLine();
  const { topology: t, state: s, sheetData: sd } = b;

  // an administrator saved zones / shelves or restored a backup: reload the table and the sheet data
  const { reload } = b;
  useEffect(() => onDataChanged(reload), [reload]);

  // sheet data of another zone / shelf (still loading after a switch) is not shown as this one's counts
  const sdCurrent = sd && sd.zone === s.zone ? sd : null;
  const blocked = insertBlockedReason(t, s.zone, s.sheet);
  const filtered = hasActiveFilters(s);

  return (
    <div className="flex flex-col gap-4 text-base-content">
      <BoardHeader zoneLabel={zoneMeta(t, s.zone).label} sheet={s.sheet} blockedReason={blocked} />

      <SheetTabs
        topology={t}
        zone={s.zone}
        sheet={s.sheet}
        tabCounts={sdCurrent?.tab_counts ?? {}}
        onZone={b.switchZone}
        onSheet={b.switchSheet}
      />

      <KpiCards kpi={sd?.kpi ?? null} shelfPrefix={sd?.shelf_prefix ?? ''} hasSheets={b.hasSheets} sheet={s.sheet} />

      <Filters
        filters={s}
        searchInput={b.searchInput}
        onSearchInput={b.setSearchInput}
        searchCount={s.search && b.table.status === 'ready' ? b.table.total : null}
        magOptions={sdCurrent?.mag_options ?? []}
        periodOptions={b.periodOptions ?? []}
        pageSize={s.pageSize}
        onFilter={b.setFilter}
        onPageSize={b.setPageSize}
        onRefresh={b.reload}
        onClear={b.clearFilters}
      />

      <DataTable
        topology={t}
        zone={s.zone}
        sheet={s.sheet}
        view={b.table}
        busy={b.tableBusy}
        page={s.page}
        pageSize={s.pageSize}
        filtered={filtered}
        flashIds={b.flashIds}
        onPage={b.goToPage}
        onRetry={b.reload}
        onSwitchZone={b.switchZone}
      />

      {b.showMatrix && line === 'aoi' ? <DefectMatrixLink zone={s.zone} /> : null}

      {b.showRack && sd && sd.has_sheets && !sd.all_zones ? (
        <RackMap
          rack={sd.rack}
          shelfPrefix={sd.shelf_prefix}
          otherNoClass={boot.otherNoClass}
          blockedReason={blocked}
        />
      ) : null}
    </div>
  );
};

export default MasterBoardPage;
