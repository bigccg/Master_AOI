// KPI cards of the Programs page: AOI components/programs/kpi-cards.php +
// assets/js/components/programs/kpi.js (renderProgKpis). Display only (no
// click-to-filter). daisyUI cards in theme colours, as the Master Board's.
// Numbers come from api/programs.php (kpi), and from each stage / undo answer.
import type { ReactNode } from 'react';
import { CircleCheck, Boxes, Hourglass, Layers, TriangleAlert } from 'lucide-react';
import type { ProgramsKpi } from '@/aoi/types';

const TONE = {
  primary: { text: 'text-base-content', icon: 'bg-primary/10 text-primary', dot: 'bg-primary' },
  success: { text: 'text-success', icon: 'bg-success/10 text-success', dot: 'bg-success' },
  warning: { text: 'text-warning', icon: 'bg-warning/10 text-warning', dot: 'bg-warning' },
  neutral: { text: 'text-base-content', icon: 'bg-base-200 text-base-content/70', dot: 'bg-base-content/40' },
  error: { text: 'text-error', icon: 'bg-error/10 text-error', dot: 'bg-error' },
} as const;

type CardProps = {
  title: string;
  valueId: string;
  value: string;
  sub: ReactNode;
  icon: ReactNode;
  tone: keyof typeof TONE;
  dot?: boolean;
  className?: string;
};

function KpiCard({ title, valueId, value, sub, icon, tone, dot, className = '' }: CardProps) {
  const t = TONE[tone];
  return (
    <div className={`card card-border border-base-300 bg-base-100 shadow-sm ${className}`}>
      <div className="card-body flex-row items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {dot ? <span className={`size-2.5 shrink-0 rounded-full ${t.dot}`} aria-hidden="true" /> : null}
            <p className="text-xs font-medium text-base-content/70">{title}</p>
          </div>
          <p className={`mt-1 font-mono text-2xl font-bold ${t.text}`} id={valueId}>
            {value}
          </p>
          {sub}
        </div>
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-box ${t.icon}`} aria-hidden="true">
          {icon}
        </div>
      </div>
    </div>
  );
}

const SUB = 'mt-0.5 text-[11px] text-base-content/60';

export default function KpiCards({ kpi }: { kpi: ProgramsKpi | null }) {
  const n = (v: number | undefined) => String(v ?? 0);
  const mach = `OMRON ${n(kpi?.omron)} · YAMAHA ${n(kpi?.yamaha)} · TRI ${n(kpi?.tri)}`;
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="สรุปภาพรวมสถานะโปรแกรม">
      <KpiCard
        title="Total Programs (ทั้งหมด)"
        valueId="kpi-num-total"
        value={n(kpi?.total)}
        tone="primary"
        icon={<Layers size={18} />}
        sub={
          <p className={`${SUB} max-w-[170px] truncate font-mono`} id="kpi-breakdown-mach" title={mach}>
            {mach}
          </p>
        }
      />
      <KpiCard
        title="Complete (เสร็จสมบูรณ์)"
        valueId="kpi-num-complete"
        value={n(kpi?.complete)}
        tone="success"
        dot
        icon={<CircleCheck size={18} />}
        sub={
          <p className={SUB}>
            <span id="kpi-pct-complete">{`${n(kpi?.pct_complete)}%`}</span> of total
          </p>
        }
      />
      <KpiCard
        title="Wait Master (รอแผ่น)"
        valueId="kpi-num-wait-master"
        value={n(kpi?.wait_master)}
        tone="warning"
        dot
        icon={<Boxes size={18} />}
        sub={<p className={SUB}>รอแผ่น Master G/D</p>}
      />
      <KpiCard
        title="Queued (รอทำโปรแกรม)"
        valueId="kpi-num-queued"
        value={n(kpi?.queued)}
        tone="neutral"
        dot
        icon={<Hourglass size={18} />}
        sub={<p className={SUB}>รอดำเนินการสร้างโปรแกรม</p>}
      />
      <KpiCard
        title="Overdue (ค้าง > 14 วัน)"
        valueId="kpi-num-overdue"
        value={n(kpi?.overdue)}
        tone="error"
        dot
        className="col-span-2 md:col-span-1"
        icon={<TriangleAlert size={18} />}
        sub={<p className="mt-0.5 text-[11px] font-medium text-error">ต้องติดตามเร่งด่วน</p>}
      />
    </section>
  );
}
