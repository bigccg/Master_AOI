import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Layers,
  Grid2x2Check,
  Database,
} from 'lucide-react';
import KpiCard from '@/components/common/KpiCard';
import type { SheetKpi } from '@/types/board';

export interface MasterKpiRowProps {
  kpi: SheetKpi | null | undefined;
  activeStatusFilter: string;
  onStatusToggle: (status: 'G' | 'D' | 'GD') => void;
}

const MasterKpiRow: React.FC<MasterKpiRowProps> = ({
  kpi,
  activeStatusFilter,
  onStatusToggle,
}) => {
  const total = kpi?.total ?? 0;
  const g = kpi?.g ?? 0;
  const d = kpi?.d ?? 0;
  const gd = kpi?.gd ?? 0;
  const pctG = kpi?.pct_g ?? 0;
  const used = kpi?.used ?? 0;
  const capacity = kpi?.capacity ?? 0;
  const util = kpi?.util ?? 0;
  const shelfRange = kpi?.shelf_range || '-';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
      <KpiCard
        title="Total Master Boards"
        value={total}
        subtitle={`G ${g} · D ${d} · G+D ${gd}`}
        icon={<Database size={18} />}
        accent="primary"
      />
      <KpiCard
        title="Good (G)"
        value={g}
        subtitle={`${pctG}% of Total`}
        progressPct={pctG}
        icon={<CheckCircle2 size={18} />}
        accent="success"
        active={activeStatusFilter === 'G'}
        onClick={() => onStatusToggle('G')}
      />
      <KpiCard
        title="Defect (D)"
        value={d}
        subtitle="Click to filter D boards"
        icon={<AlertTriangle size={18} />}
        accent="error"
        active={activeStatusFilter === 'D'}
        onClick={() => onStatusToggle('D')}
      />
      <KpiCard
        title="Good + Defect (G+D)"
        value={gd}
        subtitle="Click to filter G+D boards"
        icon={<Layers size={18} />}
        accent="warning"
        active={activeStatusFilter === 'GD'}
        onClick={() => onStatusToggle('GD')}
      />
      <KpiCard
        title="Shelf Utilization"
        value={`${util}%`}
        subtitle={`${used}/${capacity} slots · ${shelfRange}`}
        progressPct={util}
        icon={<Grid2x2Check size={18} />}
        accent="info"
      />
    </div>
  );
};

export default MasterKpiRow;
