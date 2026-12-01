import React, { useMemo, useState } from 'react';
import { FileDown, RefreshCw } from 'lucide-react';
import { usePageHeaderActions } from '@/context/HeaderActionsContext';
import type { ProgramRow } from '@/types/program';
import { programsExportUrl } from '@/utility/Service/API/programsApi';
import ProgramKpiRow from '../components/ProgramKpiRow';
import StageGuideCard from '../components/StageGuideCard';
import ProgramCommandBar from '../components/ProgramCommandBar';
import ProgramsTable from '../components/ProgramsTable';
import OperatorModal from '../components/OperatorModal';
import RemarkModal from '../components/RemarkModal';
import UndoToast from '../components/UndoToast';
import { useProgramsState } from '../hooks/useProgramsState';

const ProgramsPage: React.FC = () => {
  const [operatorModalRow, setOperatorModalRow] = useState<ProgramRow | null>(null);
  const [remarkModalRow, setRemarkModalRow] = useState<ProgramRow | null>(null);

  const anyModalOpen = Boolean(operatorModalRow || remarkModalRow);

  const {
    filters,
    updateParams,
    density,
    setDensity,
    rows,
    kpi,
    owners,
    setOwners,
    operators,
    setOperators,
    machines,
    total,
    pages,
    loading,
    error,
    syncStatus,
    syncNow,
    loadPrograms,
    applyProgramUpdate,
    handleStageChange,
    undoToast,
    setUndoToast,
    handleUndo,
    savedView,
    applySavedView,
    resetFilters,
    setKpi,
  } = useProgramsState(anyModalOpen);

  const headerActionsNode = useMemo(() => {
    const csvHref = programsExportUrl({
      q: filters.q,
      machine: filters.machine,
      owner: filters.owner,
      status: filters.status,
      stage: filters.stage,
      sort: filters.sort,
      dir: filters.dir,
    });
    return (
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void syncNow(true)}
          className="btn btn-ghost btn-sm border border-base-300 gap-1"
          title="ซิงค์ข้อมูลล่าสุด / Refresh"
        >
          <RefreshCw size={14} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
          <span className="hidden lg:inline">Refresh</span>
        </button>
        <a href={csvHref} target="_self" className="btn btn-outline btn-sm gap-1">
          <FileDown size={14} />
          <span className="hidden xl:inline">Export CSV</span>
        </a>
      </div>
    );
  }, [filters, syncNow, syncStatus]);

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
      <ProgramKpiRow
        kpi={kpi}
        activeStatus={filters.status}
        onStatusFilter={(st) => updateParams({ status: st }, true)}
      />

      <StageGuideCard />

      <ProgramCommandBar
        filters={filters}
        machines={machines}
        owners={owners}
        density={density}
        savedView={savedView}
        onPatchFilters={updateParams}
        onSavedView={applySavedView}
        onDensityChange={setDensity}
        onResetFilters={resetFilters}
      />

      <ProgramsTable
        rows={rows}
        loading={loading}
        error={error}
        density={density}
        sort={filters.sort}
        dir={filters.dir}
        page={filters.page}
        pages={pages}
        total={total}
        onSortChange={(sort, dir) => updateParams({ sort, dir }, true)}
        onPageChange={(page) => updateParams({ page })}
        onStageChange={handleStageChange}
        onOpenOperatorModal={(r) => setOperatorModalRow(r)}
        onOpenRemarkModal={(r) => setRemarkModalRow(r)}
        onRetry={() => void loadPrograms()}
      />

      <OperatorModal
        open={Boolean(operatorModalRow)}
        program={operatorModalRow}
        operators={operators}
        onClose={() => setOperatorModalRow(null)}
        onSaved={(res) => {
          if (res.program) applyProgramUpdate(res.program);
          if (res.kpi) setKpi(res.kpi);
          if (res.audit_id && operatorModalRow) {
            setUndoToast({
              title: 'อัปเดตผู้รับผิดชอบสำเร็จ',
              detail: operatorModalRow.product_model,
              programId: operatorModalRow.id,
              auditId: res.audit_id,
            });
          }
        }}
        onConflict={() => loadPrograms()}
        onOperatorsChanged={(nextOps, nextOwners) => {
          setOperators(nextOps);
          if (Array.isArray(nextOwners)) setOwners(nextOwners);
        }}
      />

      <RemarkModal
        open={Boolean(remarkModalRow)}
        program={remarkModalRow}
        onClose={() => setRemarkModalRow(null)}
        onConflict={() => loadPrograms()}
        onSaved={(res) => {
          if (res.program) applyProgramUpdate(res.program);
          if (res.kpi) setKpi(res.kpi);
          if (res.audit_id && remarkModalRow) {
            setUndoToast({
              title: 'บันทึกหมายเหตุสำเร็จ',
              detail: remarkModalRow.product_model,
              programId: remarkModalRow.id,
              auditId: res.audit_id,
            });
          }
        }}
      />

      <UndoToast
        toast={undoToast}
        onUndo={handleUndo}
        onDismiss={() => setUndoToast(null)}
      />
    </section>
  );
};

export default ProgramsPage;
