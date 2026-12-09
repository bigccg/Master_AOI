// AOI Program Tracker (programs.html) — AOI programs.php. Section order as AOI:
// (header: Export with the active filters, app-header.php) KPI cards, command
// bar, stage guide, programs table; toast with undo at the bottom.
// Programs are never created here: they come from Defect (D / G+D) boards on
// the Master Board (AOI's Quick Add dock is not on its page, and
// api/program_save.php always refuses).
// State, URL sync, loads, live sync and every write: hooks/useProgramsState.ts.
// Look: the template's — MUI (Table, Dialog, Popover, Menu, Snackbar,
// TextField) with daisyUI cards / badges in theme colours.
import { useState } from 'react';
import { FileSpreadsheet } from 'lucide-react';
import { useProgramsBootstrap } from '@/aoi/BootstrapContext';
import { programsExportUrl } from '@/aoi/api/endpoints';
import CommandBar from '../components/CommandBar';
import KpiCards from '../components/KpiCards';
import NoteDialog from '../components/NoteDialog';
import OperatorPicker from '../components/OperatorPicker';
import ProgramsTable from '../components/ProgramsTable';
import StageConfirm, { StageMenu, type StageMenuReq } from '../components/StageConfirm';
import StageGuide from '../components/StageGuide';
import UndoToast from '../components/UndoToast';
import { stageVal } from '../hooks/programRow';
import { filterParams, hasFilter } from '../hooks/programsQuery';
import { useProgramsState } from '../hooks/useProgramsState';

const ProgramsPage = () => {
  const { data: boot } = useProgramsBootstrap();
  const s = useProgramsState(boot);
  const [menu, setMenu] = useState<StageMenuReq | null>(null);
  const [picker, setPicker] = useState<{ anchor: HTMLElement; id: number } | null>(null);
  const [noteId, setNoteId] = useState<number | null>(null);

  const rowOf = (id: number | null | undefined) => (id == null ? null : (s.view.rows.find((r) => r.id === id) ?? null));
  const pickerRow = rowOf(picker?.id);
  const noteRow = rowOf(noteId);

  const openMenu = (id: number, stage: number, x: number, y: number) => {
    const r = rowOf(id);
    if (r) setMenu({ id, stage, val: stageVal(r, stage), x, y });
  };

  return (
    <div className="flex flex-col gap-4 text-base-content">
      <div className="flex justify-end">
        <a
          href={programsExportUrl(filterParams(s.query))}
          download
          title="ส่งออกรายการโปรแกรมเป็นไฟล์ CSV โดยไม่ต้องรีเฟรชหน้าเว็บ"
          className="btn btn-sm border-base-300 bg-base-100 shadow-sm"
        >
          <FileSpreadsheet size={15} className="text-success" aria-hidden="true" />
          <span>ส่งออก / Export</span>
        </a>
      </div>

      <KpiCards kpi={s.kpi} />

      <CommandBar
        query={s.query}
        searchInput={s.searchInput}
        onSearchInput={s.setSearchInput}
        searchCount={s.query.search && s.view.status !== 'loading' && s.view.status !== 'error' ? s.view.total : null}
        machines={boot.programMachines ?? []}
        owners={s.owners}
        onFilter={s.setFilter}
        onPageSize={s.setPageSize}
        onSavedView={s.savedView}
        onClear={s.clearFilters}
      />

      <StageGuide stages={boot.programStages ?? {}} />

      <ProgramsTable
        view={s.view}
        stages={boot.programStages ?? {}}
        page={s.query.page}
        pageSize={s.query.pageSize}
        filtered={hasFilter(s.query)}
        flashIds={s.flashIds}
        onPage={s.goToPage}
        onRetry={s.reload}
        onClear={s.clearFilters}
        onCycle={s.cycleStage}
        onSet={s.requestStageChange}
        onMenu={openMenu}
        onAssign={(anchor, id) => setPicker({ anchor, id })}
        onNote={setNoteId}
      />

      <StageConfirm req={s.confirm} stages={boot.programStages ?? {}} onClose={s.resolveConfirm} />

      <StageMenu
        req={menu}
        onClose={() => setMenu(null)}
        onPick={(to) => {
          const m = menu;
          setMenu(null);
          if (m && to !== m.val) s.requestStageChange(m.id, m.stage, to);
        }}
      />

      <OperatorPicker
        anchor={pickerRow ? (picker?.anchor ?? null) : null}
        row={pickerRow}
        operators={s.operators}
        onAssign={(owner, isNew) => {
          const id = picker?.id;
          setPicker(null);
          if (id != null) void s.assignOwner(id, owner, isNew);
        }}
        onSaveOnly={s.addOperator}
        onDelete={s.deleteOperator}
        onClose={() => setPicker(null)}
      />

      <NoteDialog
        row={noteRow}
        onSave={(note) => noteRow && void s.saveNote(noteRow.id, note)}
        onClose={() => setNoteId(null)}
      />

      <UndoToast toast={s.toast} onUndo={() => void s.runUndo()} onClose={s.closeToast} />
    </div>
  );
};

export default ProgramsPage;
