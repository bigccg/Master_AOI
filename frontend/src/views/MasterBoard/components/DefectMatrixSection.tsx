import React, { useMemo } from 'react';
import { CheckCircle2, MessageSquare, AlertTriangle } from 'lucide-react';
import StatusBadge from '@/components/common/StatusBadge';
import type { MatrixGroup, MatrixRow } from '@/types/board';
import type { TopologyData } from '@/types/topology';

export interface DefectMatrixSectionProps {
  isAllZones: boolean;
  groups: MatrixGroup[];
  rows: MatrixRow[];
  total: number;
  defectLabels: Record<string, string>;
  topology: TopologyData;
  loading: boolean;
  error?: string | null;
  onEditBoard: (id: number) => void;
  onRetry?: () => void;
}

const DefectTable: React.FC<{
  title: string;
  isAllZones: boolean;
  rows: MatrixRow[];
  defectEntries: Array<[number, string]>;
  topology: TopologyData;
  loading: boolean;
  onEditBoard: (id: number) => void;
}> = ({ title, isAllZones, rows, defectEntries, topology, loading, onEditBoard }) => {
  const counts = useMemo(() => {
    const map: Record<string, number> = { OTHER: 0 };
    for (const [code] of defectEntries) {
      map[String(code)] = 0;
    }
    for (const r of rows) {
      const codeSet = new Set((r.defects || []).map(Number));
      for (const [code] of defectEntries) {
        if (codeSet.has(code)) map[String(code)] += 1;
      }
      if (r.other || (r.other_text && r.other_text.trim() !== '')) {
        map.OTHER += 1;
      }
    }
    return map;
  }, [rows, defectEntries]);

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-base-300 bg-base-200/50">
        <div className="flex items-center gap-2">
          <AlertTriangle size={15} className="text-warning" />
          <h3 className="text-xs font-bold uppercase tracking-wide text-base-content/85">{title}</h3>
        </div>
        <span className="badge badge-ghost badge-sm font-mono">{rows.length} rows</span>
      </div>

      <div className="overflow-x-auto">
        <table className="table table-xs w-full">
          <thead>
            <tr className="bg-base-200/40 text-base-content/75">
              <th className="sticky left-0 z-20 bg-base-200">Number Code</th>
              <th className="sticky left-20 z-20 bg-base-200">Shelf</th>
              {isAllZones ? <th>Zone</th> : null}
              <th>Product Model</th>
              <th>G+D</th>
              {defectEntries.map(([code, label]) => (
                <th key={code} title={`${code} · ${label}`} className="text-center font-mono">
                  {code}
                </th>
              ))}
              <th title="Other · ข้อบกพร่องอื่นๆ" className="text-center">
                Other
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 ? (
              <tr>
                <td colSpan={(isAllZones ? 5 : 4) + defectEntries.length + 1} className="text-center py-8">
                  <span className="loading loading-spinner loading-sm text-primary" />
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td
                  colSpan={(isAllZones ? 5 : 4) + defectEntries.length + 1}
                  className="text-center py-8 text-xs text-base-content/60"
                >
                  ไม่พบรายการบอร์ด Defect ในเงื่อนไขที่เลือก / No defect boards match current filters
                </td>
              </tr>
            ) : (
              rows.map((r) => {
                const codeSet = new Set((r.defects || []).map(Number));
                const otherText = (r.other_text || '').trim();
                const hasOther = Boolean(r.other || otherText !== '');
                const otherTip = otherText || 'OTHER (ไม่ได้ระบุรายละเอียด)';

                return (
                  <tr
                    key={r.id}
                    onClick={() => onEditBoard(r.id)}
                    className="hover cursor-pointer"
                  >
                    <td className="sticky left-0 z-10 bg-base-100 font-mono font-semibold">
                      {r.code}
                    </td>
                    <td className="sticky left-20 z-10 bg-base-100 font-mono font-bold">
                      <span className="badge badge-outline badge-xs">{r.shelf}</span>
                    </td>
                    {isAllZones ? (
                      <td>
                        <span className="badge badge-success badge-soft badge-xs">
                          {topology.zones[r.zone]?.short || r.zone}
                        </span>
                      </td>
                    ) : null}
                    <td className="max-w-44 truncate font-medium" title={r.product}>
                      {r.product}
                    </td>
                    <td>
                      <StatusBadge value={r.status} size="xs" />
                    </td>
                    {defectEntries.map(([code, label]) => {
                      const hit = codeSet.has(code);
                      return (
                        <td
                          key={code}
                          className="text-center"
                          title={hit ? `${code} · ${label} (${r.shelf} · ${r.code})` : undefined}
                        >
                          {hit ? (
                            <span
                              className="inline-flex items-center justify-center text-error"
                              aria-label={`${code} ${label}`}
                            >
                              <CheckCircle2 size={14} />
                            </span>
                          ) : (
                            <span className="text-base-content/30">-</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="text-center" title={hasOther ? otherTip : undefined}>
                      {hasOther ? (
                        <span
                          aria-label={otherTip}
                          className="inline-flex items-center justify-center text-warning"
                        >
                          <MessageSquare size={14} />
                        </span>
                      ) : (
                        <span className="text-base-content/30">-</span>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot>
            <tr className="bg-base-200/60 font-mono font-semibold">
              <td className="sticky left-0 z-10 bg-base-200">Total</td>
              <td className="sticky left-20 z-10 bg-base-200 text-primary">{rows.length}</td>
              {isAllZones ? <td className="text-base-content/40">-</td> : null}
              <td className="text-right font-sans text-base-content/70">รวม Defect:</td>
              <td className="text-center text-base-content/40">-</td>
              {defectEntries.map(([code]) => {
                const c = counts[String(code)] || 0;
                return (
                  <td
                    key={code}
                    className={`text-center ${c > 0 ? 'text-error font-bold' : 'text-base-content/40'}`}
                  >
                    {c}
                  </td>
                );
              })}
              <td
                className={`text-center ${
                  counts.OTHER > 0 ? 'text-warning font-bold' : 'text-base-content/40'
                }`}
              >
                {counts.OTHER || 0}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
};

const DefectMatrixSection: React.FC<DefectMatrixSectionProps> = ({
  isAllZones,
  groups,
  rows,
  total,
  defectLabels,
  topology,
  loading,
  error = null,
  onEditBoard,
  onRetry,
}) => {
  const defectEntries = useMemo(
    () =>
      Object.entries(defectLabels)
        .map(([k, v]) => [Number(k), String(v)] as [number, string])
        .filter(([k]) => Number.isFinite(k))
        .sort((a, b) => a[0] - b[0]),
    [defectLabels],
  );

  if (error) {
    return (
      <div role="alert" className="alert alert-error justify-between">
        <span className="text-sm">{error}</span>
        {onRetry ? (
          <button type="button" onClick={onRetry} className="btn btn-sm">
            ลองใหม่ / Retry
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap gap-1.5 px-1">
        {defectEntries.map(([code, label]) => (
          <span key={code} className="badge badge-ghost badge-sm font-mono text-[11px]">
            {code}: {label}
          </span>
        ))}
      </div>

      {isAllZones && groups.length > 0 ? (
        <div className="space-y-4">
          {groups.map((grp) => (
            <DefectTable
              key={grp.zone}
              title={`Defect Matrix — ${grp.label}`}
              isAllZones={true}
              rows={grp.data}
              defectEntries={defectEntries}
              topology={topology}
              loading={loading}
              onEditBoard={onEditBoard}
            />
          ))}
        </div>
      ) : (
        <DefectTable
          title={`Defect Matrix (${total} rows)`}
          isAllZones={isAllZones}
          rows={rows}
          defectEntries={defectEntries}
          topology={topology}
          loading={loading}
          onEditBoard={onEditBoard}
        />
      )}
    </section>
  );
};

export default DefectMatrixSection;
