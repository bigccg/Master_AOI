// Stage guide ("how to read the 4-stage pipeline") above the table: AOI
// components/programs/stage-guide.php + stepper.js initProgStageGuide(). Built
// from the bootstrap's programStages (PROGRAM_STAGES) so it never drifts from
// the pipeline. Open by default; collapsing is remembered (aoiProgGuideCollapsed).
import { Fragment, useState } from 'react';
import { ChevronRight, ChevronUp, MousePointerClick, Route } from 'lucide-react';
import type { ProgramStage } from '@/aoi/types';
import { StepChip } from './Stepper';

const KEY = 'aoiProgGuideCollapsed';

function readCollapsed(): boolean {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

export default function StageGuide({ stages }: { stages: Record<string, ProgramStage> }) {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      localStorage.setItem(KEY, next ? '1' : '0');
    } catch {
      // storage blocked
    }
  };
  const entries = Object.entries(stages).sort(([a], [b]) => Number(a) - Number(b));

  return (
    <section id="prog-stage-guide" className="card card-border border-base-300 bg-base-100 shadow-sm" aria-label="คู่มืออ่านสถานะ 4 ขั้นตอน">
      <button
        type="button"
        id="prog-guide-toggle"
        aria-expanded={!collapsed}
        aria-controls="prog-guide-body"
        onClick={toggle}
        className="flex w-full cursor-pointer items-center gap-2 px-4 py-2.5 text-left text-sm font-semibold"
      >
        <Route size={15} className="text-primary" aria-hidden="true" />
        <span>วิธีอ่านสถานะ 4 ขั้นตอน</span>
        <span className="ml-auto text-xs font-normal text-base-content/60">{collapsed ? 'แสดง' : 'ซ่อน'}</span>
        <ChevronUp size={15} aria-hidden="true" className={`transition-transform ${collapsed ? 'rotate-180' : ''}`} />
      </button>

      {collapsed ? null : (
        <div id="prog-guide-body" className="flex flex-col gap-3 border-t border-base-300 px-4 py-3">
          <ol className="flex flex-wrap items-center gap-2">
            {entries.map(([n, s], i) => (
              <Fragment key={n}>
                <li className="flex items-center gap-2 rounded-box bg-base-200/60 px-3 py-1.5">
                  <span className="flex size-6 items-center justify-center rounded-full bg-primary font-mono text-xs font-bold text-primary-content">
                    {n}
                  </span>
                  <div className="flex flex-col leading-tight">
                    <strong className="text-xs">{s.label}</strong>
                    <span className="text-[11px] text-base-content/60">{s.th}</span>
                  </div>
                </li>
                {i < entries.length - 1 ? (
                  <li aria-hidden="true" className="text-base-content/40">
                    <ChevronRight size={14} />
                  </li>
                ) : null}
              </Fragment>
            ))}
          </ol>

          <div className="flex flex-col gap-2 text-xs text-base-content/70 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-3" aria-label="ความหมายของสัญลักษณ์">
              <span className="inline-flex items-center gap-1.5">
                <StepChip val={0} num={1} />
                ยังไม่ได้ทำ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <StepChip val={2} num={1} />
                เสร็จแล้ว
              </span>
              <span className="inline-flex items-center gap-1.5">
                <StepChip val={0} num={2} isNext />
                ขอบเรืองแสง = ขั้นถัดไปที่ต้องทำ
              </span>
            </div>
            <p className="inline-flex items-start gap-1.5">
              <MousePointerClick size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                คลิกที่ช่องเพื่อสลับ ยังไม่ได้ทำ ⇄ เสร็จแล้ว (จะมีหน้าต่างให้ยืนยันก่อนบันทึกทุกครั้ง) · เอาเมาส์ชี้ช่องเพื่อดูว่าใครทำและเมื่อไร
              </span>
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
