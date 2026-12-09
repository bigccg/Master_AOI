// Defect Matrix of the zone's All Size Magazine: too many rows to draw under the
// table (the page lagged), so it has a page of its own (views/DefectMatrix).
// This card opens it for the zone on screen. Only the AOI line has defects: SPI / Dummy boards carry none,
// so Master SPI / Master Dummy show no card (MasterBoardPage).
import { Link } from 'react-router-dom';
import { ArrowUpRight, Grid3x3 } from 'lucide-react';
import { pagePath } from '@/routes/config';
import { matrixTitleText } from './DefectMatrix';

export default function DefectMatrixLink({ zone }: { zone: string }) {
  const file = 'defect_matrix';
  return (
    <section id="defect-matrix-link" className="card card-border border-base-300 bg-base-100 shadow-sm">
      <div className="card-body flex-row flex-wrap items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center gap-2">
          <Grid3x3 size={16} className="shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-xs font-bold uppercase tracking-wider">{matrixTitleText(zone)}</h2>
            <p className="text-[11px] text-base-content/60">
              ข้อมูลเยอะ จึงแยกเป็นหน้าใหม่ — ดูข้อบกพร่องทุก Shelf พร้อมกันได้ในหน้านี้
            </p>
          </div>
        </div>
        <Link to={`${pagePath(file)}?zone=${encodeURIComponent(zone)}`} className="btn btn-sm btn-primary gap-1">
          เปิด Defect Matrix
          <ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
