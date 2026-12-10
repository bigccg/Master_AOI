import type { ReactNode } from 'react';
import { BellRing, CalendarCheck2, CalendarClock, Layers, TriangleAlert } from 'lucide-react';
import type { PmKpi } from '@/aoi/types';
import type { PmStatusFilter } from '../hooks/pmQuery';

const TONE = {
  primary: { text: 'text-base-content', icon: 'bg-primary/15 text-primary', ring: 'ring-primary' },
  error: { text: 'text-error', icon: 'bg-error/15 text-error', ring: 'ring-error' },
  warning: { text: 'text-warning', icon: 'bg-warning/15 text-warning', ring: 'ring-warning' },
  info: { text: 'text-info', icon: 'bg-info/15 text-info', ring: 'ring-info' },
  success: { text: 'text-success', icon: 'bg-success/15 text-success', ring: 'ring-success' },
} as const;

type CardProps = {
  title: string;
  value: number;
  sub: string;
  icon: ReactNode;
  tone: keyof typeof TONE;
  active: boolean;
  onClick: () => void;
  testId: string;
};

function PmKpiCard({ title, value, sub, icon, tone, active, onClick, testId }: CardProps) {
  const t = TONE[tone];
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className={`card card-border border-base-300 bg-base-100 text-left shadow-sm transition-all hover:border-base-content/30 cursor-pointer ${
        active ? `ring-2 ${t.ring} border-transparent` : ''
      }`}
    >
      <div className="card-body flex-row items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="text-xs font-medium text-base-content/75 truncate">{title}</p>
          <p className={`mt-1 font-mono text-2xl font-bold ${t.text}`}>{value}</p>
          <p className="mt-0.5 text-[11px] text-base-content/60 truncate">{sub}</p>
        </div>
        <div className={`flex size-10 shrink-0 items-center justify-center rounded-box ${t.icon}`} aria-hidden="true">
          {icon}
        </div>
      </div>
    </button>
  );
}

type Props = {
  kpi: PmKpi | null;
  activeStatus: PmStatusFilter;
  onSelectStatus: (status: PmStatusFilter) => void;
};

export default function PmKpiCards({ kpi, activeStatus, onSelectStatus }: Props) {
  const toggle = (target: PmStatusFilter) => {
    onSelectStatus(activeStatus === target ? 'ALL' : target);
  };

  return (
    <section className="grid grid-cols-2 gap-3 lg:grid-cols-5" aria-label="สรุปภาพรวมสถานะ PM บอร์ด AOI">
      <PmKpiCard
        testId="pm-kpi-total"
        title="บอร์ด AOI ทั้งหมด"
        value={kpi?.total ?? 0}
        sub="รอบ PM ทุกๆ 3 เดือน"
        tone="primary"
        icon={<Layers size={18} />}
        active={activeStatus === 'ALL'}
        onClick={() => onSelectStatus('ALL')}
      />
      <PmKpiCard
        testId="pm-kpi-overdue"
        title="เลยกำหนด / Overdue"
        value={kpi?.overdue ?? 0}
        sub="ต้องทำ PM ทันที"
        tone="error"
        icon={<TriangleAlert size={18} />}
        active={activeStatus === 'overdue'}
        onClick={() => toggle('overdue')}
      />
      <PmKpiCard
        testId="pm-kpi-due-month"
        title="ถึงรอบเดือนนี้ / Due Now"
        value={kpi?.due_this_month ?? 0}
        sub="ครบกำหนดในเดือนนี้"
        tone="warning"
        icon={<CalendarClock size={18} />}
        active={activeStatus === 'due_this_month'}
        onClick={() => toggle('due_this_month')}
      />
      <PmKpiCard
        testId="pm-kpi-due-soon"
        title="ใกล้ถึงรอบ ≤ 7 วัน"
        value={kpi?.due_soon ?? 0}
        sub="แจ้งเตือนล่วงหน้า 7 วัน"
        tone="info"
        icon={<BellRing size={18} />}
        active={activeStatus === 'due_soon'}
        onClick={() => toggle('due_soon')}
      />
      <PmKpiCard
        testId="pm-kpi-normal"
        title="ปกติ / Normal"
        value={kpi?.normal ?? 0}
        sub="ยังไม่เข้าช่วงแจ้งเตือน"
        tone="success"
        icon={<CalendarCheck2 size={18} />}
        active={activeStatus === 'normal'}
        onClick={() => toggle('normal')}
      />
    </section>
  );
}
