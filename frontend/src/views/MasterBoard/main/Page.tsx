import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, History, Plus, Settings2 } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import { usePageHeaderActions } from '@/context/HeaderActionsContext';
import { isAllZones } from '@/utility/topologyHelpers';
import ZoneShelfSelector from '../components/ZoneShelfSelector';
import MasterKpiRow from '../components/MasterKpiRow';
import BoardFilterBar from '../components/BoardFilterBar';
import BoardDataGrid from '../components/BoardDataGrid';
import DefectMatrixSection from '../components/DefectMatrixSection';
import RackMapSection from '../components/RackMapSection';
import BoardFormModal from '../components/BoardFormModal';
import ExportStationModal from '../components/ExportStationModal';
import TopologyManagerModal from '../components/TopologyManagerModal';
import BackupManagerModal from '../components/BackupManagerModal';
import { useMasterBoardState } from '../hooks/useMasterBoardState';

const MasterBoardPage: React.FC = () => {
  const {
    data: bootstrapData,
    topology,
    isAdmin,
    insertBlockedReason,
    refreshBootstrap,
  } = useBootstrap();

  const [boardModalState, setBoardModalState] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    editId?: number;
    initialShelf?: string;
  }>({ open: false, mode: 'add' });
  const [exportState, setExportState] = useState<{
    open: boolean;
    scope: 'boards' | 'matrix';
  }>({ open: false, scope: 'boards' });
  const [topologyOpen, setTopologyOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);

  const anyModalOpen =
    boardModalState.open || exportState.open || topologyOpen || backupOpen;

  const {
    filters,
    updateParams,
    sheetData,
    boardsData,
    matrixData,
    tableLoading,
    matrixLoading,
    tableError,
    matrixError,
    syncStatus,
    syncNow,
    reloadAll,
    editParamId,
    manageParam,
  } = useMasterBoardState(anyModalOpen);

  useEffect(() => {
    if (editParamId) {
      setBoardModalState({ open: true, mode: 'edit', editId: editParamId });
      updateParams({ edit: null });
    }
  }, [editParamId, updateParams]);

  useEffect(() => {
    if (manageParam && isAdmin) {
      setTopologyOpen(true);
      updateParams({ manage: null });
    }
  }, [manageParam, isAdmin, updateParams]);

  const allZones = isAllZones(filters.zone);
  const blockedReason = insertBlockedReason(filters.zone, filters.sheet);

  const headerActionsNode = useMemo(
    () => (
      <div className="flex items-center gap-1.5">
        <span title={blockedReason || 'เพิ่มบอร์ดใหม่ / Add New Board'}>
          <button
            type="button"
            disabled={Boolean(blockedReason)}
            onClick={() => setBoardModalState({ open: true, mode: 'add' })}
            className="btn btn-primary btn-sm gap-1"
          >
            <Plus size={15} />
            <span className="hidden lg:inline">Add Board</span>
          </button>
        </span>

        <button
          type="button"
          onClick={() =>
            setExportState({
              open: true,
              scope: 'boards',
            })
          }
          className="btn btn-outline btn-sm gap-1"
          title="Export Station (.xlsx / .csv)"
        >
          <FileDown size={15} />
          <span className="hidden xl:inline">Export</span>
        </button>

        {isAdmin ? (
          <>
            <button
              type="button"
              onClick={() => setTopologyOpen(true)}
              className="btn btn-ghost btn-sm border border-base-300 gap-1"
              title="Manage Zones & Shelves"
            >
              <Settings2 size={15} />
              <span className="hidden xl:inline">Manage</span>
            </button>
            <button
              type="button"
              onClick={() => setBackupOpen(true)}
              className="btn btn-ghost btn-sm border border-base-300 gap-1"
              title="Data Backup & Time-Machine"
            >
              <History size={15} />
              <span className="hidden xl:inline">Backup</span>
            </button>
          </>
        ) : null}
      </div>
    ),
    [blockedReason, isAdmin, filters.sheet],
  );

  const syncBanner = useMemo(
    () => ({
      status: syncStatus,
      onSyncNow: () => void syncNow(true),
    }),
    [syncStatus, syncNow],
  );

  usePageHeaderActions(headerActionsNode, syncBanner);

  return (
    <section className="space-y-4">
      <ZoneShelfSelector
        zone={filters.zone}
        sheet={filters.sheet}
        sheetData={sheetData}
        onZoneChange={(nextZone) =>
          updateParams({ zone: nextZone, sheet: 'ALL', shelf: 'ALL' }, true)
        }
        onSheetChange={(nextSheet) => updateParams({ sheet: nextSheet, shelf: 'ALL' }, true)}
      />

      <MasterKpiRow
        kpi={sheetData?.kpi}
        activeStatusFilter={filters.status}
        onStatusToggle={(st) =>
          updateParams({ status: filters.status === st ? 'ALL' : st }, true)
        }
      />

      <BoardFilterBar
        filters={filters}
        sheetData={sheetData}
        periodOptions={boardsData?.period_options ?? matrixData?.period_options ?? []}
        truncated={boardsData?.truncated}
        onPatchFilters={updateParams}
        onResetFilters={() =>
          updateParams(
            {
              q: '',
              shelf: 'ALL',
              period: 'ALL',
              board_type: 'ALL',
              status: 'ALL',
              other: 'ALL',
            },
            true,
          )
        }
      />

      <BoardDataGrid
        rows={boardsData?.data ?? []}
        total={boardsData?.total ?? 0}
        loading={tableLoading}
        error={tableError}
        hasSheets={boardsData?.has_sheets ?? sheetData?.has_sheets ?? true}
        zone={filters.zone}
        isAllZones={allZones}
        sheet={filters.sheet}
        page={filters.page}
        pageSize={filters.pageSize}
        sort={filters.sort}
        dir={filters.dir}
        topology={topology}
        onPageChange={(page) => updateParams({ page })}
        onPageSizeChange={(pageSize) => updateParams({ pageSize, page: 1 })}
        onSortChange={(sort, dir) => updateParams({ sort, dir }, true)}
        onEditBoard={(id) => setBoardModalState({ open: true, mode: 'edit', editId: id })}
        onSwitchDefaultZone={() =>
          updateParams({ zone: topology.defaultZone, sheet: 'ALL' }, true)
        }
        onRetry={() => void reloadAll()}
      />

      {filters.sheet === 'ALL' ? (
        <DefectMatrixSection
          isAllZones={allZones}
          groups={matrixData?.groups ?? []}
          rows={matrixData?.data ?? []}
          total={matrixData?.total ?? 0}
          defectLabels={
            matrixData?.defect_labels ??
            sheetData?.defect_labels ??
            bootstrapData?.constants?.defect_labels ??
            {}
          }
          topology={topology}
          loading={matrixLoading}
          error={matrixError}
          onEditBoard={(id) => setBoardModalState({ open: true, mode: 'edit', editId: id })}
          onRetry={() => void reloadAll()}
        />
      ) : sheetData && sheetData.has_sheets ? (
        <RackMapSection
          sheetData={sheetData}
          rackPerPage={bootstrapData?.rack_per_page ?? 6}
          insertBlockedReason={blockedReason}
          onSelectEmptyShelf={(shelf) =>
            setBoardModalState({ open: true, mode: 'add', initialShelf: shelf })
          }
          onEditBoard={(id) => setBoardModalState({ open: true, mode: 'edit', editId: id })}
          onMagazineAdded={reloadAll}
        />
      ) : null}

      <BoardFormModal
        open={boardModalState.open}
        mode={boardModalState.mode}
        editId={boardModalState.editId}
        initialShelf={boardModalState.initialShelf}
        zone={filters.zone}
        sheet={filters.sheet}
        sheetData={sheetData}
        onClose={() => setBoardModalState({ open: false, mode: 'add' })}
        onSaved={reloadAll}
        onDeleted={reloadAll}
      />

      <ExportStationModal
        open={exportState.open}
        initialScope={exportState.scope}
        currentFilters={filters}
        onClose={() => setExportState({ open: false, scope: 'boards' })}
      />

      <TopologyManagerModal
        open={topologyOpen}
        onClose={() => setTopologyOpen(false)}
        onTopologyChanged={reloadAll}
      />

      <BackupManagerModal
        open={backupOpen}
        onClose={() => setBackupOpen(false)}
        onRestored={async () => {
          await refreshBootstrap();
          await reloadAll();
        }}
      />
    </section>
  );
};

export default MasterBoardPage;
