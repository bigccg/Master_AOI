// KPI cards, scoped to the selected zone & shelf: AOI components/kpi-cards.php
// + assets/js/components/kpi-cards.js (renderKpi). daisyUI cards in theme
// colours, lucide icons. Numbers come from api/sheet_data.php (kpi); until it
// answers the cards show "-".
import type { ReactNode } from 'react';
import { Boxes, CircleCheck, Layers, TriangleAlert, Warehouse } from 'lucide-react';
import type { SheetKpi } from '@/aoi/types';

type Props = {
  kpi: SheetKpi | null;
  shelfPrefix: string;
  hasSheets: boolean;
  sheet: string;
};

// tone = a daisyUI colour name (text-*, bg-*/10)
const TONE = {
  primary: { text: 'text-primary', icon: 'bg-primary/10 text-primary', dot: 'bg-primary' },
  success: { text: 'text-success', icon: 'bg-success/10 text-success', dot: 'bg-success' },
  error: { text: 'text-error', icon: 'bg-error/10 text-error', dot: 'bg-error' },
  warning: { text: 'text-warning', icon: 'bg-warning/10 text-warning', dot: 'bg-warning' },
  neutral: { text: 'text-base-content', icon: 'bg-base-200 text-base-content/70', dot: 'bg-base-content' },
} as const;

type CardProps = {
  title: ReactNode;
  titleId?: string;
  value: string;
  valueId: string;
  sub?: ReactNode;
  icon: ReactNode;
  tone: keyof typeof TONE;
  dot?: boolean;
  className?: string;
};

function KpiCard({ title, titleId, value, valueId, sub, icon, tone, dot, className = '' }: CardProps) {
  const t = TONE[tone];
  return (
    <div className={`card card-border border-base-300 bg-base-100 shadow-sm ${className}`}>
      <div className="card-body flex-row items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            {dot ? <span className={`size-2.5 rounded-full ${t.dot}`} aria-hidden="true" /> : null}
            <p className="text-xs font-medium text-base-content/70" id={titleId}>
              {title}
            </p>
          </div>
          <p className={`mt-1 font-mono text-2xl font-bold ${tone === 'primary' || tone === 'neutral' ? 'text-base-content' : t.text}`} id={valueId}>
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

export default function KpiCards({ kpi, shelfPrefix, hasSheets, sheet }: Props) {
  const v = (n: number | undefined) => (kpi ? String(n) : '-');
  const utilPrefix = !hasSheets
    ? 'No Sheets'
    : shelfPrefix === 'ALL' || sheet === 'ALL'
      ? 'All Sheets'
      : `Rack ${shelfPrefix}`;
  const util = kpi?.util ?? 0;

  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label="KPI">
      <KpiCard
        title="Total Boards (ทั้งหมด)"
        value={v(kpi?.total)}
        valueId="kpi-total"
        tone="primary"
        icon={<Layers size={18} />}
        sub={
          <p className={SUB} id="kpi-shelf-range">
            {kpi?.shelf_range ?? ''}
          </p>
        }
      />
      <KpiCard
        title="Master GOOD [G]"
        value={v(kpi?.g)}
        valueId="kpi-good"
        tone="success"
        dot
        icon={<CircleCheck size={18} />}
        sub={
          <p className={SUB} id="kpi-pct-good">
            {kpi ? `${kpi.pct_g}% of section` : ''}
          </p>
        }
      />
      <KpiCard
        title="Master Defect [D]"
        value={v(kpi?.d)}
        valueId="kpi-defect"
        tone="error"
        dot
        icon={<TriangleAlert size={18} />}
        sub={<p className={SUB}>Defect Golden Sample</p>}
      />
      <KpiCard
        title="Mixed [G+D]"
        value={v(kpi?.gd)}
        valueId="kpi-mixed"
        tone="warning"
        dot
        icon={<Boxes size={18} />}
        sub={<p className={SUB}>Combination Sheets</p>}
      />
      <KpiCard
        className="col-span-2 md:col-span-1"
        titleId="kpi-util-title"
        title={
          <>
            {utilPrefix} Utilization{' '}
            <span className="text-base-content/50">{kpi ? `(${kpi.used}/${kpi.capacity})` : ''}</span>
          </>
        }
        value={kpi ? `${util}%` : '-'}
        valueId="kpi-util-text"
        tone="neutral"
        icon={<Warehouse size={18} />}
        sub={
          <progress
            id="kpi-util-bar"
            className="progress progress-primary mt-1.5 h-1.5 w-28"
            value={util}
            max={100}
            aria-label={`${utilPrefix} Utilization`}
          />
        }
      />
    </section>
  );
}
