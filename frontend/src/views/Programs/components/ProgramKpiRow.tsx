import React from 'react';
import {
  AlarmClock,
  CheckCircle2,
  Clock3,
  Cpu,
  Hourglass,
} from 'lucide-react';
import KpiCard from '@/components/common/KpiCard';
import type { ProgramKpi } from '@/types/program';

export interface ProgramKpiRowProps {
  kpi: ProgramKpi | null;
  activeStatus: string;
  onStatusFilter: (status: string) => void;
}

const ProgramKpiRow: React.FC<ProgramKpiRowProps> = ({
  kpi,
  activeStatus,
  onStatusFilter,
}) => {
  const total = kpi?.total ?? 0;
  const complete = kpi?.complete ?? 0;
  const pctComplete = kpi?.pct_complete ?? 0;
  const waitMaster = kpi?.wait_master ?? 0;
  const queued = kpi?.queued ?? 0;
  const overdue = kpi?.overdue ?? 0;

  return (
    <div className="space-y-2">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          title="Total Programs"
          value={total}
          subtitle={`2D ${kpi?.omron ?? 0} · 3D ${kpi?.yamaha ?? 0} · TRI ${kpi?.tri ?? 0}`}
          icon={<Cpu size={18} />}
          accent="primary"
          active={activeStatus === 'ALL'}
          onClick={() => onStatusFilter('ALL')}
        />
        <KpiCard
          title="Complete"
          value={complete}
          subtitle={`${pctComplete}% Complete`}
          progressPct={pctComplete}
          icon={<CheckCircle2 size={18} />}
          accent="success"
          active={activeStatus === 'complete'}
          onClick={() => onStatusFilter(activeStatus === 'complete' ? 'ALL' : 'complete')}
        />
        <KpiCard
          title="Wait Master Board"
          value={waitMaster}
          subtitle="Stage 1-2 done, awaiting Master"
          icon={<Hourglass size={18} />}
          accent="info"
          active={activeStatus === 'wait_master'}
          onClick={() =>
            onStatusFilter(activeStatus === 'wait_master' ? 'ALL' : 'wait_master')
          }
        />
        <KpiCard
          title="Queued / In Progress"
          value={queued}
          subtitle="Stage 1 pending"
          icon={<Clock3 size={18} />}
          accent="warning"
          active={activeStatus === 'queued'}
          onClick={() => onStatusFilter(activeStatus === 'queued' ? 'ALL' : 'queued')}
        />
        <KpiCard
          title="Overdue (> 14d)"
          value={overdue}
          subtitle={kpi?.unlinked ? `${kpi.unlinked} unlinked to Master` : 'Updated within SLA'}
          icon={<AlarmClock size={18} />}
          accent="error"
          active={activeStatus === 'overdue'}
          onClick={() => onStatusFilter(activeStatus === 'overdue' ? 'ALL' : 'overdue')}
        />
      </div>
    </div>
  );
};

export default ProgramKpiRow;
