import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import ProgramsTable from '../components/ProgramsTable';
import UndoToast from '../components/UndoToast';
import RemarkModal from '../components/RemarkModal';
import OperatorModal from '../components/OperatorModal';
import * as programsApi from '@/utility/Service/API/programsApi';
import type { ProgramRow } from '@/types/program';

const SAMPLE_ROW: ProgramRow = {
  id: 11,
  product_model: 'NKGZ-248MS-0A',
  side: 'F-Side',
  family_key: 'NKGZ',
  machine_type: 'OMRON (2D)',
  stage_1: 2,
  stage_1_by: 'Somchai',
  stage_1_at: '2026-11-20 09:00:00',
  stage_2: 0,
  stage_2_by: '',
  stage_2_at: '',
  stage_3: 0,
  stage_3_by: '',
  stage_3_at: '',
  stage_4: 0,
  stage_4_by: '',
  stage_4_at: '',
  master_d: 1,
  master_gd: 0,
  master_d_shelves: 'B2',
  master_gd_shelves: '',
  has_master_defect: true,
  owner: 'Somchai',
  shelf: 'B2',
  program_ok: '',
  wait_reason: '',
  note: 'Check fiducial',
  version: 5,
  created_at: '2026-11-18 08:00:00',
  updated_at: '2026-11-20 09:00:00',
  updated_rel: '20/11/2026',
  is_complete: false,
  overdue_days: 0,
};

describe('ProgramsTable 4-Stage Stepper', () => {
  it('opens confirmation on stage click and calls onStageUpdate with expectedVersion, plus context menu supports 0/1/2/9', async () => {
    const onStageUpdate = vi.fn().mockResolvedValue(undefined);
    render(
      <MemoryRouter>
        <ProgramsTable
          rows={[SAMPLE_ROW]}
          loading={false}
          density="standard"
          sort="updated_at"
          dir="desc"
          onSortChange={vi.fn()}
          onStageChange={onStageUpdate}
          onOpenOperatorModal={vi.fn()}
          onOpenRemarkModal={vi.fn()}
        />
      </MemoryRouter>,
    );

    const stage2Btn = screen.getByRole('button', { name: /Stage 2/i });
    fireEvent.click(stage2Btn);

    // Confirm popup opens and triggers update to status 2 with version 5
    const confirmBtn = screen.getByRole('button', { name: /ยืนยัน|Confirm/i });
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(onStageUpdate).toHaveBeenCalledWith(SAMPLE_ROW, 2, 2);
    });

    // Context menu supports 0, 1, 2, 9
    fireEvent.contextMenu(stage2Btn, { clientX: 120, clientY: 120 });
    const naBtn = screen.getByRole('menuitem', { name: /N\/A|ไม่ต้องทำ/i });
    fireEvent.click(naBtn);
    fireEvent.click(screen.getByRole('button', { name: /ยืนยัน|Confirm/i }));

    await waitFor(() => {
      expect(onStageUpdate).toHaveBeenCalledWith(SAMPLE_ROW, 2, 9);
    });
  });
});

describe('UndoToast keyboard shortcut', () => {
  it('invokes undo callback with programId and auditId when Ctrl+Z is pressed', async () => {
    const onUndo = vi.fn().mockResolvedValue(undefined);
    render(
      <UndoToast
        toast={{
          title: 'อัปเดตขั้น 2 สำเร็จ',
          detail: 'NKGZ-248MS-0A',
          programId: 11,
          auditId: 88,
        }}
        onUndo={onUndo}
        onDismiss={vi.fn()}
      />,
    );

    fireEvent.keyDown(document, { key: 'z', ctrlKey: true });
    await waitFor(() => {
      expect(onUndo).toHaveBeenCalledWith(11, 88);
    });
  });
});

describe('RemarkModal', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('saves note cleanly without window.prompt via programsApi.updateMeta', async () => {
    const promptSpy = vi.spyOn(window, 'prompt').mockImplementation(() => null);
    const metaSpy = vi.spyOn(programsApi, 'updateMeta').mockResolvedValue({
      success: true,
      program: { ...SAMPLE_ROW, note: 'Updated note', version: 6 },
      audit_id: 91,
    });
    const onSaved = vi.fn();

    render(
      <RemarkModal
        open={true}
        program={SAMPLE_ROW}
        onClose={vi.fn()}
        onSaved={onSaved}
      />,
    );

    const textarea = screen.getByRole('textbox');
    fireEvent.change(textarea, { target: { value: 'Updated note' } });
    fireEvent.click(screen.getByRole('button', { name: /บันทึก|Save/i }));

    await waitFor(() => {
      expect(promptSpy).not.toHaveBeenCalled();
      expect(metaSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 11,
          note: 'Updated note',
          version: 5,
        }),
      );
      expect(onSaved).toHaveBeenCalled();
    });
  });
});

describe('OperatorModal', () => {
  beforeEach(() => vi.restoreAllMocks());

  it('supports assigning operator, adding new operator, and deleting operator option', async () => {
    const metaSpy = vi.spyOn(programsApi, 'updateMeta').mockResolvedValue({
      success: true,
      program: { ...SAMPLE_ROW, owner: 'Wichai', version: 6 },
      owners: ['Somchai', 'Wichai'],
      operators: [
        { name: 'Somchai', count: 1 },
        { name: 'Wichai', count: 1 },
      ],
    });
    const addSpy = vi.spyOn(programsApi, 'addProgramOperator').mockResolvedValue({
      success: true,
      name: 'Wichai',
      owners: ['Somchai', 'Wichai'],
      operators: [
        { name: 'Somchai', count: 1 },
        { name: 'Wichai', count: 0 },
      ],
    });
    const delSpy = vi.spyOn(programsApi, 'deleteProgramOperator').mockResolvedValue({
      success: true,
      name: 'TempOp',
      owners: ['Somchai'],
      operators: [{ name: 'Somchai', count: 1 }],
    });

    const onSaved = vi.fn();
    const onOperatorsChanged = vi.fn();

    render(
      <OperatorModal
        open={true}
        program={SAMPLE_ROW}
        operators={[
          { name: 'Somchai', count: 1 },
          { name: 'TempOp', count: 0 },
        ]}
        onClose={vi.fn()}
        onSaved={onSaved}
        onOperatorsChanged={onOperatorsChanged}
      />,
    );

    // Add new operator
    fireEvent.change(screen.getByPlaceholderText(/เพิ่มชื่อผู้ทำ|New operator/i), {
      target: { value: 'Wichai' },
    });
    fireEvent.click(screen.getByRole('button', { name: /เพิ่มรายชื่อ|Add/i }));
    await waitFor(() => expect(addSpy).toHaveBeenCalledWith('Wichai'));

    // Assign existing operator
    fireEvent.click(screen.getByRole('button', { name: 'Somchai' }));
    await waitFor(() =>
      expect(metaSpy).toHaveBeenCalledWith(
        expect.objectContaining({ id: 11, owner: 'Somchai', version: 5 }),
      ),
    );

    // Delete TempOp option
    fireEvent.click(screen.getByRole('button', { name: /Delete TempOp|ลบ TempOp/i }));
    await waitFor(() => expect(delSpy).toHaveBeenCalledWith('TempOp'));
  });
});
