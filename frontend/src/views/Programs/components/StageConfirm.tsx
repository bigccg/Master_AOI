// Stage change confirmation: AOI stepper.js confirmProgStageChange() — every
// status change asks first; nothing is saved until confirmed. MUI Dialog
// (alertdialog): from → to capsules, the program, the stage, a warning when
// earlier stages are not done (or that undoing clears who / when), "saved as".
// Confirm has focus: Enter confirms, Esc cancels.
// StageMenu: the status menu of a cell (stepper.js openProgContextMenu).
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import ListItemIcon from '@mui/material/ListItemIcon';
import ListSubheader from '@mui/material/ListSubheader';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { ArrowRight, Check, Circle, RotateCcw, TriangleAlert, User } from 'lucide-react';
import type { ProgramStage } from '@/aoi/types';
import { isFSide, machineBadge, skippedBefore, STAGE_NAMES, stageStatusLabel } from '../hooks/programRow';
import type { StageConfirmReq } from '../hooks/useProgramsState';
import { StepChip } from './Stepper';

type Props = {
  req: StageConfirmReq | null;
  stages: Record<string, ProgramStage>;
  onClose: (ok: boolean) => void;
};

export default function StageConfirm({ req, stages, onClose }: Props) {
  const open = req !== null;
  return (
    <Dialog
      open={open}
      onClose={() => onClose(false)}
      maxWidth="xs"
      fullWidth
      aria-labelledby="prog-sc-title"
      slotProps={{ paper: { role: 'alertdialog' } }}
    >
      {req ? <Body req={req} stages={stages} onClose={onClose} /> : null}
    </Dialog>
  );
}

function Body({ req, stages, onClose }: { req: StageConfirmReq; stages: Record<string, ProgramStage>; onClose: (ok: boolean) => void }) {
  const { row, stage, from, to, user } = req;
  const meta = stages[String(stage)];
  const toComplete = to === 2;
  const skipped = toComplete ? skippedBefore(row, stage) : [];
  const f = isFSide(row.side);
  const mach = machineBadge(row.machine_type);

  return (
    <>
      <DialogContent sx={{ pt: 3 }}>
        <div className="flex items-center justify-center gap-3 pb-3" aria-hidden="true">
          <StepChip val={from} num={stage} size="lg" />
          <ArrowRight size={18} className="text-base-content/40" />
          <StepChip val={to} num={stage} size="lg" />
        </div>
        <h3 id="prog-sc-title" className="text-center text-base font-semibold">
          {toComplete ? 'ยืนยันว่าขั้นนี้เสร็จสมบูรณ์?' : 'ย้อนกลับเป็น “ยังไม่ได้ทำ”?'}
        </h3>

        <div className="mt-3 flex flex-col gap-2 rounded-box border border-base-300 bg-base-200/40 p-3 text-sm">
          <div className="flex items-center gap-2">
            <strong className="truncate font-mono">{row.product_model}</strong>
            <span className={`badge badge-sm badge-soft ${f ? 'badge-success' : 'badge-info'}`}>{f ? 'F' : 'B'}</span>
            <span className="badge badge-sm badge-soft">{mach.label}</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-primary-content">{stage}</span>
            <div className="flex flex-col leading-tight">
              <b>{meta?.label || `ขั้นที่ ${stage}`}</b>
              {meta?.th ? <small className="text-base-content/60">{meta.th}</small> : null}
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span>{stageStatusLabel(from)}</span>
            <ArrowRight size={13} aria-hidden="true" />
            <span className={`font-semibold ${toComplete ? 'text-success' : ''}`}>{toComplete ? 'เสร็จสมบูรณ์' : 'ยังไม่ได้ทำ'}</span>
          </div>
        </div>

        {skipped.length ? (
          <div role="note" className="alert alert-warning alert-soft mt-3 py-2 text-xs">
            <TriangleAlert size={14} aria-hidden="true" />
            <span>{`ขั้น ${skipped.join(', ')} ยังไม่เสร็จ — ยืนยันว่าจะทำขั้น ${stage} ข้ามลำดับ?`}</span>
          </div>
        ) : !toComplete ? (
          <div role="note" className="alert alert-soft mt-3 py-2 text-xs">
            <RotateCcw size={14} aria-hidden="true" />
            <span>ระบบจะล้างชื่อผู้ทำและเวลาของขั้นนี้ (กดเลิกทำได้ภายหลัง)</span>
          </div>
        ) : null}

        {user ? (
          <p className="mt-3 flex items-center justify-center gap-1 text-xs text-base-content/60">
            <User size={12} aria-hidden="true" />
            <span>{`บันทึกในชื่อ ${user}`}</span>
          </p>
        ) : null}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button color="inherit" onClick={() => onClose(false)}>
          ยกเลิก <kbd className="kbd kbd-xs ml-1">Esc</kbd>
        </Button>
        <Button
          autoFocus
          variant="contained"
          color={toComplete ? 'success' : 'warning'}
          onClick={() => onClose(true)}
          startIcon={toComplete ? <Check size={15} aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />}
        >
          {toComplete ? 'ยืนยัน เสร็จแล้ว' : 'ยืนยัน ย้อนกลับ'}
        </Button>
      </DialogActions>
    </>
  );
}

export type StageMenuReq = { id: number; stage: number; val: number; x: number; y: number };

export function StageMenu({ req, onPick, onClose }: { req: StageMenuReq | null; onPick: (to: number) => void; onClose: () => void }) {
  return (
    <Menu
      open={req !== null}
      onClose={onClose}
      anchorReference="anchorPosition"
      anchorPosition={req ? { left: req.x, top: req.y } : undefined}
    >
      {req ? (
        <ListSubheader sx={{ lineHeight: '32px', fontSize: 12 }}>{`ขั้น ${req.stage} · ${STAGE_NAMES[req.stage] || `ขั้นที่ ${req.stage}`}`}</ListSubheader>
      ) : null}
      {[
        { val: 0, label: 'ตั้งเป็น ยังไม่ได้ทำ', icon: <Circle size={15} /> },
        { val: 2, label: 'ตั้งเป็น เสร็จสมบูรณ์', icon: <Check size={15} className="text-success" /> },
      ].map((o) => (
        <MenuItem key={o.val} selected={req?.val === o.val} onClick={() => onPick(o.val)} dense>
          <ListItemIcon>{o.icon}</ListItemIcon>
          {o.label}
        </MenuItem>
      ))}
    </Menu>
  );
}
