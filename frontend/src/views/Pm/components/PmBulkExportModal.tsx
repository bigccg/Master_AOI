import { useState } from 'react';
import { BellRing, FileSpreadsheet, Filter, Layers, X } from 'lucide-react';
import { pmBulkExportUrl } from '@/aoi/api/endpoints';
import type { PmKpi } from '@/aoi/types';
import { ModalShell } from '@/pages/ComponentGlobal/Modal/ModalShell';
import { hasActiveFilter, type PmQuery } from '../hooks/pmQuery';

const ROWS_PER_PAGE = 33;

type ScopeOption = 'all' | 'action_needed' | 'filtered';

type Props = {
  open: boolean;
  query: PmQuery;
  globalKpi: PmKpi | null;
  currentKpi: PmKpi | null;
  filteredTotal: number;
  onClose: () => void;
};

function pageCountOf(rows: number): number {
  return Math.max(1, Math.ceil(rows / ROWS_PER_PAGE));
}

export default function PmBulkExportModal({
  open,
  query,
  globalKpi,
  currentKpi,
  filteredTotal,
  onClose,
}: Props) {
  const [scope, setScope] = useState<ScopeOption>('all');

  if (!open) return null;

  const filtered = hasActiveFilter(query);
  const effectiveScope: ScopeOption = scope === 'filtered' && !filtered ? 'all' : scope;

  const allCount = globalKpi?.total ?? currentKpi?.total ?? filteredTotal;
  const actionCount = currentKpi?.action_needed ?? globalKpi?.action_needed ?? 0;

  const selectedCount =
    effectiveScope === 'all'
      ? allCount
      : effectiveScope === 'action_needed'
        ? actionCount
        : filteredTotal;

  const selectedPages = pageCountOf(selectedCount);

  const downloadHref =
    effectiveScope === 'all'
      ? pmBulkExportUrl('all', { sort: query.sort, dir: query.dir })
      : effectiveScope === 'action_needed'
        ? pmBulkExportUrl('action_needed', { zone: query.zone, sort: query.sort, dir: query.dir })
        : pmBulkExportUrl('filtered', {
            q: query.search || undefined,
            zone: query.zone,
            status: query.status,
            due_month: query.dueMonth,
            sort: query.sort,
            dir: query.dir,
          });

  return (
    <ModalShell titleId="pm-bulk-export-title" onClose={onClose} boxClassName="max-w-xl sm:max-w-xl">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="pm-bulk-export-title" className="text-lg font-bold text-base-content flex items-center gap-2">
            <FileSpreadsheet size={20} className="text-success" />
            <span>Export เอกสาร PM รวม (QF-P1-PDS-1277 REV.1)</span>
          </h2>
          <p className="mt-0.5 text-xs text-base-content/75">
            สร้างไฟล์ Excel (.xlsx) ต้นฉบับ 100% — ตาราง 33 แถว/ใบ เมื่อเกินจะขึ้นใบใหม่พร้อมหัว-ท้ายฟอร์มและ Page Break อัตโนมัติ
          </p>
        </div>
        <button type="button" onClick={onClose} className="btn btn-sm btn-circle btn-ghost" aria-label="ปิดหน้าต่าง">
          <X size={16} />
        </button>
      </div>

      <div className="flex flex-col gap-2.5">
        <label
          className={`flex items-center gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
            effectiveScope === 'all'
              ? 'border-primary bg-primary/10'
              : 'border-base-300 bg-base-100/80 hover:border-base-content/30'
          }`}
        >
          <input
            type="radio"
            name="pm-bulk-scope"
            className="radio radio-primary radio-sm"
            checked={effectiveScope === 'all'}
            onChange={() => setScope('all')}
          />
          <Layers size={18} className="text-primary shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-base-content">รวมบอร์ด AOI ทั้งหมด (All AOI Boards)</div>
            <div className="text-xs text-base-content/70">
              รวมทุกรายการในระบบ AOI ทุกโซน ทุกสถานะลงในเอกสารชุดเดียว
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-mono text-sm font-bold text-base-content">{allCount} รายการ</div>
            <div className="text-[11px] text-base-content/65">{pageCountOf(allCount)} ใบกระดาษ</div>
          </div>
        </label>

        <label
          className={`flex items-center gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
            effectiveScope === 'action_needed'
              ? 'border-warning bg-warning/10'
              : 'border-base-300 bg-base-100/80 hover:border-base-content/30'
          }`}
        >
          <input
            type="radio"
            name="pm-bulk-scope"
            className="radio radio-warning radio-sm"
            checked={effectiveScope === 'action_needed'}
            onChange={() => setScope('action_needed')}
          />
          <BellRing size={18} className="text-warning shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold text-base-content">เฉพาะรายการที่ต้องทำ / ล่วงหน้า ≤ 7 วัน</div>
            <div className="text-xs text-base-content/70">
              เลยกำหนด + ถึงรอบเดือนนี้ + แจ้งเตือนล่วงหน้า 7 วัน
            </div>
          </div>
          <div className="text-right shrink-0">
            <div className="font-mono text-sm font-bold text-base-content">{actionCount} รายการ</div>
            <div className="text-[11px] text-base-content/65">{pageCountOf(actionCount)} ใบกระดาษ</div>
          </div>
        </label>

        {filtered ? (
          <label
            className={`flex items-center gap-3 rounded-2xl border p-3.5 cursor-pointer transition-colors ${
              effectiveScope === 'filtered'
                ? 'border-info bg-info/10'
                : 'border-base-300 bg-base-100/80 hover:border-base-content/30'
            }`}
          >
            <input
              type="radio"
              name="pm-bulk-scope"
              className="radio radio-info radio-sm"
              checked={effectiveScope === 'filtered'}
              onChange={() => setScope('filtered')}
            />
            <Filter size={18} className="text-info shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-base-content">ตามตัวกรองที่เลือกอยู่บนหน้าจอ</div>
              <div className="text-xs text-base-content/70">
                เฉพาะรายการที่ตรงกับคำค้นหา / โซน / สถานะ / เดือนปัจจุบัน
              </div>
            </div>
            <div className="text-right shrink-0">
              <div className="font-mono text-sm font-bold text-base-content">{filteredTotal} รายการ</div>
              <div className="text-[11px] text-base-content/65">{pageCountOf(filteredTotal)} ใบกระดาษ</div>
            </div>
          </label>
        ) : null}
      </div>

      <div className="rounded-xl border border-base-300 bg-base-100/75 px-3.5 py-2.5 text-xs text-base-content/80 flex flex-wrap items-center justify-between gap-2">
        <span>
          ฟอร์มต้นฉบับ: <strong className="font-mono">QF-P1-PDS-1277 REV.1</strong> (A4 Portrait · 33 แถว/ใบ)
        </span>
        <span className="font-mono font-bold text-primary" data-testid="pm-bulk-summary">
          {selectedCount} รายการ → {selectedPages} ใบ
        </span>
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="btn btn-sm btn-ghost">
          ยกเลิก
        </button>
        <a
          href={downloadHref}
          download
          onClick={onClose}
          data-testid="pm-bulk-download-link"
          className="btn btn-sm btn-success gap-1.5"
        >
          <FileSpreadsheet size={15} />
          <span>ดาวน์โหลด .xlsx ({selectedPages} ใบ)</span>
        </a>
      </div>
    </ModalShell>
  );
}
