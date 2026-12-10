// Master Board (index.html) — AOI index.php. Section order as AOI:
// (flash = aoi/flash.ts toasts) KPI cards, filters, data table, Defect Matrix,
// rack map; the zone / shelf selectors and page buttons of AOI's header come
// first (components/layout/app-header.php + sheet-tabs.php).
// State, URL sync, data loads and live sync: hooks/useBoardState.ts.
// Look: the template's — MUI (DataGrid, Tabs, TextField, Button, Chip) and
// daisyUI cards in theme colours; charts (Defect Matrix, rack map) in Recharts.
// Master SPI (views/MasterSpi) and Master Dummy (views/MasterDummy) render this
// page under <DataLineProvider line="spi" | "dummy">: same UI, every request
// goes to that line's data set (useDataLine in the hooks and write actions).
import { useCallback, useEffect, useState } from 'react';
import { addMagazine, getBoard, getSheetData } from '@/aoi/api/endpoints';
import { useBoardBootstrap } from '@/aoi/BootstrapContext';
import { onDataChanged } from '@/aoi/dataEvents';
import { useDataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { SheetData } from '@/aoi/types';
import BoardHeader from '../components/BoardHeader';
import BoardModal, { type BoardModalMode } from '../components/BoardModal';
import DataTable from '../components/DataTable';
import DefectMatrixLink from '../components/DefectMatrixLink';
import Filters from '../components/Filters';
import KpiCards from '../components/KpiCards';
import RackInsertConfirm from '../components/RackInsertConfirm';
import RackMap, { type RackSlotClick } from '../components/RackMap';
import SheetTabs from '../components/SheetTabs';
import { insertBlockedReason, zoneMeta } from '../hooks/topology';
import { hasActiveFilters, useBoardState } from '../hooks/useBoardState';

const MasterBoardPage = () => {
  const { data: boot } = useBoardBootstrap();
  const b = useBoardState(boot);
  const line = useDataLine();
  const { topology: t, state: s, sheetData: sd } = b;

  const [modalMode, setModalMode] = useState<BoardModalMode | null>(null);
  const [rackConfirmShelf, setRackConfirmShelf] = useState<string | null>(null);

  // an administrator saved zones / shelves or restored a backup: reload the table and the sheet data
  const { reload } = b;
  useEffect(() => onDataChanged(reload), [reload]);

  // sheet data of another zone / shelf (still loading after a switch) is not shown as this one's counts
  const sdCurrent = sd && sd.zone === s.zone ? sd : null;
  const blocked = insertBlockedReason(t, s.zone, s.sheet);
  const filtered = hasActiveFilters(s);

  const openAddModal = useCallback(
    (initialShelf?: string) => {
      const reason = insertBlockedReason(t, s.zone, s.sheet);
      if (reason) {
        showFlash('err', reason);
        return;
      }
      setModalMode({ kind: 'add', zone: s.zone, sheet: s.sheet, initialShelf });
    },
    [t, s.zone, s.sheet],
  );

  const openEditModal = useCallback(
    async (id: string) => {
      try {
        const res = await getBoard(id, s.zone, s.sheet, line);
        if (!res.success || !res.data) {
          throw new Error(res.message || 'Cannot load record');
        }
        const record = res.data;
        const recZone = record.zone || s.zone;
        const recSheet = record.sheet || (s.sheet === 'ALL' ? '' : s.sheet);
        let modalSheetData: SheetData | null = sdCurrent;
        const needFetch =
          Boolean(recSheet) &&
          (s.sheet === 'ALL' || s.zone !== recZone || s.sheet !== recSheet || !sdCurrent);
        if (needFetch) {
          try {
            const shRes = await getSheetData({ zone: recZone, sheet: recSheet }, undefined, line);
            if (shRes?.success && shRes.data) modalSheetData = shRes.data;
          } catch {
            // Fall back to current sheetData; BoardModal still includes record.shelf
          }
        }
        setModalMode({ kind: 'edit', record, sheetData: modalSheetData });
      } catch (err) {
        const msg = err instanceof Error ? err.message : MSG.error;
        showFlash('err', `ไม่สามารถโหลดข้อมูลบอร์ดได้ กรุณาลองอีกครั้ง: ${msg}`);
      }
    },
    [s.zone, s.sheet, line, sdCurrent],
  );

  const handleSlotClick = useCallback(
    (slot: RackSlotClick) => {
      if (slot.occupied && slot.boardId) {
        void openEditModal(slot.boardId);
      } else if (!slot.occupied) {
        setRackConfirmShelf(slot.shelf);
      }
    },
    [openEditModal],
  );

  const handleAddMagazine = useCallback(async () => {
    if (!sdCurrent) return;
    try {
      const res = await addMagazine(
        { zone: s.zone, sheet: s.sheet, magazines: sdCurrent.rack.mag_count },
        line,
      );
      if (res.success) {
        showFlash('ok', res.message || 'เพิ่ม Magazine เรียบร้อยแล้ว / Magazine added.');
        reload();
      } else {
        showFlash('err', res.message || res.error || MSG.error);
      }
    } catch {
      showFlash('err', MSG.networkError);
    }
  }, [sdCurrent, s.zone, s.sheet, line, reload]);

  const handleMutated = useCallback(
    (message: string) => {
      showFlash('ok', message);
      reload();
    },
    [reload],
  );

  return (
    <div className="flex flex-col gap-4 text-base-content">
      <BoardHeader
        zoneLabel={zoneMeta(t, s.zone).label}
        sheet={s.sheet}
        blockedReason={blocked}
        onAddBoard={() => openAddModal()}
      />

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
        onOpen={openEditModal}
      />

      {b.showMatrix && line === 'aoi' ? <DefectMatrixLink zone={s.zone} /> : null}

      {b.showRack && sd && sd.has_sheets && !sd.all_zones ? (
        <RackMap
          rack={sd.rack}
          shelfPrefix={sd.shelf_prefix}
          otherNoClass={boot.otherNoClass}
          blockedReason={blocked}
          onSlotClick={handleSlotClick}
          onAddMagazine={handleAddMagazine}
        />
      ) : null}

      {rackConfirmShelf ? (
        <RackInsertConfirm
          shelf={rackConfirmShelf}
          onClose={() => setRackConfirmShelf(null)}
          onConfirm={() => {
            const target = rackConfirmShelf;
            setRackConfirmShelf(null);
            openAddModal(target);
          }}
        />
      ) : null}

      {modalMode ? (
        <BoardModal
          mode={modalMode}
          sheetData={sdCurrent}
          nextCode={sdCurrent?.next_code || boot.nextCode || ''}
          defectLabels={b.defectLabels}
          otherNoClass={boot.otherNoClass}
          line={line}
          onSaved={handleMutated}
          onDeleted={handleMutated}
          onClose={() => setModalMode(null)}
        />
      ) : null}
    </div>
  );
};

export default MasterBoardPage;
