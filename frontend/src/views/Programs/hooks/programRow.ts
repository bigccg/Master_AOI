// What a program row shows, after AOI assets/js/components/programs/
// stepper.js (dates, stage labels, next status, stepper cells) and table.js
// (side / machine badges, Master Samples pill). Pure functions only.
import type { ProgramRow } from '@/aoi/types';

export const STAGE_NUMS = [1, 2, 3, 4] as const;
export type StageNum = (typeof STAGE_NUMS)[number];

// stepper.js stage names (short forms used in cells, toasts and the menu)
export const STAGE_NAMES: Record<number, string> = {
  1: 'Capture P/D',
  2: 'Make Good/Sheet',
  3: 'Master G+D',
  4: 'Run Test',
};

type StageFields = { [K in `stage_${StageNum}`]: number } & { [K in `stage_${StageNum}_${'by' | 'at'}`]: string };
const fields = (r: ProgramRow) => r as unknown as StageFields;

export const stageVal = (r: ProgramRow, n: number): number =>
  parseInt(String(fields(r)[`stage_${n as StageNum}`]), 10) || 0;
export const stageBy = (r: ProgramRow, n: number): string => fields(r)[`stage_${n as StageNum}_by`] || '';
export const stageAt = (r: ProgramRow, n: number): string => fields(r)[`stage_${n as StageNum}_at`] || '';

export const withStage = (r: ProgramRow, n: number, val: number, by: string, at: string): ProgramRow =>
  ({ ...r, [`stage_${n}`]: val, [`stage_${n}_by`]: by, [`stage_${n}_at`]: at }) as ProgramRow;

function parseProgramDate(s: string): Date | null {
  if (!s) return null;
  const d = new Date(String(s).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}
const pad = (n: number) => String(n).padStart(2, '0');

/** DD/MM/YYYY */
export function formatProgramDate(s: string): string {
  if (!s) return '—';
  const d = parseProgramDate(s);
  if (!d) return String(s);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
}

/** DD/MM/YYYY HH:mm น. */
export function formatProgramDateTime(s: string): string {
  if (!s) return '—';
  const d = parseProgramDate(s);
  if (!d) return String(s);
  return `${formatProgramDate(s)} ${pad(d.getHours())}:${pad(d.getMinutes())} น.`;
}

// Two user-selectable states: not started (0) <-> complete (2); legacy 1 / 9 -> complete.
export const nextStageStatus = (curr: number): number => (curr === 2 ? 0 : 2);

export function stageStatusLabel(val: number): string {
  if (val === 2) return 'เสร็จสมบูรณ์';
  if (val === 1) return 'กำลังทำ';
  if (val === 9) return 'ไม่ต้องทำ (N/A)';
  return 'ยังไม่ได้ทำ';
}

export type StepCell = {
  num: number;
  val: number;
  isNext: boolean; // the first stage still to do (glowing border)
  warn: boolean; // done although an earlier stage is not
  connector: 'none' | 'active' | 'partial' | 'idle'; // line to the next cell
  tooltip: string;
};

// renderProgStepperHtml()
export function stepCells(r: ProgramRow): StepCell[] {
  const vals = STAGE_NUMS.map((n) => stageVal(r, n));
  const nextIdx = vals.findIndex((v) => v === 0 || v === 1);
  let skippedBefore = false;
  return STAGE_NUMS.map((num, idx) => {
    const val = vals[idx];
    const warn = val === 2 && skippedBefore;
    if (val === 0) skippedBefore = true;
    const status = val === 2 ? 'เสร็จสมบูรณ์' : val === 1 ? 'กำลังทำ' : val === 9 ? 'ไม่ต้องทำ (N/A)' : 'ยังไม่ได้ทำ';
    const by = stageBy(r, num);
    const at = stageAt(r, num);
    const byStr = by ? `โดย ${by}` : 'ยังไม่ระบุผู้ทำ';
    const atStr = at ? formatProgramDateTime(at) : 'ยังไม่บันทึกเวลา';
    return {
      num,
      val,
      isNext: idx === nextIdx,
      warn,
      connector: idx === STAGE_NUMS.length - 1 ? 'none' : val === 2 || val === 9 ? 'active' : val === 1 ? 'partial' : 'idle',
      tooltip: `ขั้น ${num} · ${STAGE_NAMES[num]} · ${status} · ${byStr} · ${atStr}`,
    };
  });
}

// stages before n that are not done yet (confirm warning when skipping ahead)
export const skippedBefore = (r: ProgramRow, n: number): number[] =>
  STAGE_NUMS.filter((k) => k < n && [0, 1].includes(stageVal(r, k)));

export const isFSide = (side: string): boolean => String(side || 'F-Side').trim().toUpperCase().startsWith('F');

export type MachineKind = 'omron' | 'yamaha' | 'tri';
export function machineBadge(machine: string): { kind: MachineKind; label: string } {
  const m = String(machine || '');
  if (m.includes('3D') || m.includes('YAMAHA')) return { kind: 'yamaha', label: '3D' };
  if (m.includes('TRI')) return { kind: 'tri', label: 'TRI' };
  return { kind: 'omron', label: '2D' };
}

// Master Samples: one pill for what is on the Master Board (D and G+D only)
export function masterSamples(r: ProgramRow): { label: string; kind: 'both' | 'd' | 'gd' | 'none'; title: string } {
  const d = parseInt(String(r.master_d), 10) || 0;
  const gd = parseInt(String(r.master_gd), 10) || 0;
  const dSh = String(r.master_d_shelves || '').trim();
  const gdSh = String(r.master_gd_shelves || '').trim();
  if (d === 0 && gd === 0) return { label: '—', kind: 'none', title: 'ไม่มีแผ่น Defect ใน Master Board' };
  const tip: string[] = [];
  if (d > 0) tip.push(`Defect ${d} แผ่น${dSh ? ` · ${dSh}` : ''}`);
  if (gd > 0) tip.push(`Good+Defect ${gd} แผ่น${gdSh ? ` · ${gdSh}` : ''}`);
  const title = tip.join('\n');
  if (d > 0 && gd > 0) return { label: 'Defect + G+D', kind: 'both', title };
  if (d > 0) return { label: 'Defect', kind: 'd', title };
  return { label: 'Good+Defect', kind: 'gd', title };
}
