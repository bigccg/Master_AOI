// 4-stage pipeline cell of a program row: AOI assets/js/components/programs/
// stepper.js renderProgStepperHtml() + the cell events of table.js
// (initProgTableEvents): click = toggle (asks first), Shift+click / right
// click / Shift+Enter / Shift+F10 / ContextMenu key = status menu, Space /
// Enter = toggle, 0 / 2 = set. Hover / focus tooltip says who did it and when:
// MUI Tooltip in a portal (a CSS tooltip above the first row was clipped under
// the sticky table header and showed as a black bar — user 2026-12-07).
import { memo, type KeyboardEvent, type MouseEvent } from 'react';
import Tooltip from '@mui/material/Tooltip';
import { Check, Contrast } from 'lucide-react';
import type { ProgramRow } from '@/aoi/types';
import { nextStageStatus, stepCells } from '../hooks/programRow';

// Visual capsule of one stage (also used by the stage guide and the confirm)
export function StepChip({ val, num, isNext = false, size = 'md' }: { val: number; num: number; isNext?: boolean; size?: 'md' | 'lg' }) {
  const dim = size === 'lg' ? 'size-10 text-sm' : 'size-8 text-sm';
  const tone =
    val === 2
      ? 'bg-success text-success-content border-success'
      : val === 1
        ? 'bg-warning/20 text-warning border-warning'
        : val === 9
          ? 'bg-base-200 text-base-content/70 border-base-content/30 line-through'
          : 'bg-base-100 text-base-content border-base-content/35';
  const glow = isNext ? 'ring-2 ring-primary/60 ring-offset-1 ring-offset-base-100 border-primary' : '';
  return (
    <span aria-hidden="true" className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 font-mono font-bold ${dim} ${tone} ${glow}`}>
      {val === 2 ? <Check size={size === 'lg' ? 18 : 14} strokeWidth={3} /> : val === 1 ? <Contrast size={size === 'lg' ? 18 : 14} /> :val === 9 ? <span className="text-[9px]">N/A</span> : num}
    </span>
  );
}

type Props = {
  row: ProgramRow;
  onCycle: (id: number, stage: number) => void;
  onSet: (id: number, stage: number, to: number) => void;
  onMenu: (id: number, stage: number, x: number, y: number) => void;
};

function Stepper({ row, onCycle, onSet, onMenu }: Props) {
  const cells = stepCells(row);

  const click = (e: MouseEvent, n: number) => {
    if (e.shiftKey) onMenu(row.id, n, e.clientX, e.clientY);
    else onCycle(row.id, n);
  };
  const context = (e: MouseEvent, n: number) => {
    e.preventDefault();
    onMenu(row.id, n, e.clientX, e.clientY);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>, n: number, val: number) => {
    if ((e.shiftKey && (e.key === 'Enter' || e.key === 'F10')) || e.key === 'ContextMenu') {
      e.preventDefault();
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      onMenu(row.id, n, r.left, r.bottom + 4);
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onSet(row.id, n, nextStageStatus(val));
      return;
    }
    if (e.key === '0' || e.key === '2') {
      e.preventDefault();
      e.stopPropagation();
      onSet(row.id, n, parseInt(e.key, 10));
    }
  };

  return (
    <div className="flex items-center justify-center">
      {cells.map((c) => (
        <div key={c.num} className="flex items-center">
          <Tooltip title={c.tooltip} placement="top" arrow disableInteractive enterDelay={150} describeChild>
          <div
            role="button"
            tabIndex={0}
            data-prog-id={row.id}
            data-stage-num={c.num}
            data-status-val={c.val}
            aria-label={c.tooltip}
            onClick={(e) => click(e, c.num)}
            onContextMenu={(e) => context(e, c.num)}
            onKeyDown={(e) => key(e, c.num, c.val)}
            className="relative cursor-pointer rounded-full outline-offset-2 transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-primary"
          >
            <StepChip val={c.val} num={c.num} isNext={c.isNext} />
            {c.warn ? (
              <span
                className="absolute -right-1 -top-1 flex size-3.5 items-center justify-center rounded-full bg-warning text-[9px] font-bold text-warning-content"
                title="ขั้นตอนนี้เสร็จก่อนขั้นตอนก่อนหน้า"
              >
                !
              </span>
            ) : null}
          </div>
          </Tooltip>
          {c.connector !== 'none' ? (
            <span
              aria-hidden="true"
              className={`mx-0.5 h-0.5 w-3 rounded-full ${
                c.connector === 'active' ? 'bg-success' : c.connector === 'partial' ? 'bg-warning' : 'bg-base-content/25'
              }`}
            />
          ) : null}
        </div>
      ))}
    </div>
  );
}

export default memo(Stepper);
