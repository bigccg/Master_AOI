import { useState } from 'react';
import { BellRing, FileSpreadsheet, RefreshCw } from 'lucide-react';
import { usePmBootstrap } from '@/aoi/BootstrapContext';
import type { PmRow } from '@/aoi/types';
import PmBulkExportModal from '../components/PmBulkExportModal';
import PmCommandBar from '../components/PmCommandBar';
import PmCompleteModal from '../components/PmCompleteModal';
import PmExportModal from '../components/PmExportModal';
import PmHistoryModal from '../components/PmHistoryModal';
import PmKpiCards from '../components/PmKpiCards';
import PmTable from '../components/PmTable';
import { hasActiveFilter } from '../hooks/pmQuery';
import { usePmState } from '../hooks/usePmState';

const PmPage = () => {
  const { data: boot, refresh } = usePmBootstrap();
  const s = usePmState(boot, refresh);

  const [completeRow, setCompleteRow] = useState<PmRow | null>(null);
  const [historyRow, setHistoryRow] = useState<PmRow | null>(null);
  const [exportRow, setExportRow] = useState<PmRow | null>(null);
  const [bulkExportOpen, setBulkExportOpen] = useState(false);
  const [bannerMsg, setBannerMsg] = useState<string>('');

  const actionNeeded = s.kpi?.action_needed ?? 0;

  return (
    <div className="flex flex-col gap-4 text-base-content">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-base-content/70">
          คำนวณรอบ PM ทุกๆ <strong>3 เดือน</strong> แบบเดือนต่อเดือนจากเดือนสร้างบอร์ด · แจ้งเตือนและเปิดปุ่ม Export ล่วงหน้า{' '}
          <strong>7 วัน</strong>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setBulkExportOpen(true)}
            data-testid="pm-bulk-export-btn"
            className="btn btn-sm btn-success shadow-sm gap-1.5"
            title="Export เอกสาร PM รวมเป็นไฟล์ Excel ฟอร์ม QF-P1-PDS-1277 REV.1 (ขึ้นใบใหม่อัตโนมัติทุก 33 รายการ)"
          >
            <FileSpreadsheet size={15} aria-hidden="true" />
            <span>Export เอกสารรวม (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={s.reload}
            className="btn btn-sm border-base-300 bg-base-100 shadow-sm gap-1.5"
            title="รีเฟรชข้อมูล PM ล่าสุด"
          >
            <RefreshCw size={14} className={s.view.status === 'loading' ? 'animate-spin' : ''} aria-hidden="true" />
            <span>รีเฟรช / Refresh</span>
          </button>
        </div>
      </div>

      {actionNeeded > 0 ? (
        <div
          role="status"
          className={`alert py-3 text-sm shadow-sm ${
            (s.kpi?.overdue ?? 0) > 0 ? 'alert-error' : 'alert-warning'
          }`}
        >
          <BellRing size={18} className="shrink-0" />
          <div className="flex-1">
            <strong>แจ้งเตือนรอบ PM บอร์ด AOI:</strong> มี{' '}
            <span className="font-mono font-bold">{actionNeeded}</span> รายการที่ต้องดำเนินการหรือเข้าช่วงล่วงหน้า 7 วัน
            (เลยกำหนด {s.kpi?.overdue ?? 0} · ถึงรอบเดือนนี้ {s.kpi?.due_this_month ?? 0} · ใกล้ถึงรอบ ≤ 7 วัน{' '}
            {s.kpi?.due_soon ?? 0})
          </div>
          {s.query.status !== 'ACTION_NEEDED' ? (
            <button
              type="button"
              onClick={() => s.setStatus('ACTION_NEEDED')}
              className="btn btn-xs btn-neutral"
            >
              ดูเฉพาะที่แจ้งเตือน
            </button>
          ) : null}
        </div>
      ) : null}

      {bannerMsg ? (
        <div role="status" className="alert alert-success py-2.5 text-sm">
          <span>{bannerMsg}</span>
          <button type="button" onClick={() => setBannerMsg('')} className="btn btn-xs btn-ghost">
            ปิด
          </button>
        </div>
      ) : null}

      <PmKpiCards kpi={s.kpi} activeStatus={s.query.status} onSelectStatus={s.setStatus} />

      <PmCommandBar
        query={s.query}
        searchInput={s.searchInput}
        onSearchInput={s.setSearchInput}
        topology={boot.topology}
        dueMonths={s.dueMonths}
        actionNeededCount={actionNeeded}
        onZone={s.setZone}
        onStatus={s.setStatus}
        onDueMonth={s.setDueMonth}
        onSort={s.setSort}
        onToggleDir={s.toggleSortDir}
        onPageSize={s.setPageSize}
        onClear={s.clearFilters}
      />

      <PmTable
        view={s.view}
        page={s.query.page}
        pageSize={s.query.pageSize}
        filtered={hasActiveFilter(s.query)}
        isAdmin={boot.isAdmin}
        onPage={s.goToPage}
        onRetry={s.reload}
        onClear={s.clearFilters}
        onExport={setExportRow}
        onComplete={setCompleteRow}
        onHistory={setHistoryRow}
      />

      <PmCompleteModal
        row={completeRow}
        today={s.today}
        operators={s.operators}
        isAdmin={boot.isAdmin}
        onClose={() => setCompleteRow(null)}
        onSubmit={async (payload) => {
          const res = await s.completePm(payload);
          setBannerMsg(res.message ?? 'บันทึกการทำ PM เรียบร้อยแล้ว');
        }}
      />

      <PmHistoryModal
        row={historyRow}
        isAdmin={boot.isAdmin}
        onClose={() => setHistoryRow(null)}
        onUndoLog={async (logId) => {
          const res = await s.undoPmLog(logId);
          setBannerMsg(res.message ?? 'ยกเลิกรายการ PM ล่าสุดเรียบร้อยแล้ว');
        }}
      />

      <PmExportModal row={exportRow} onClose={() => setExportRow(null)} />

      <PmBulkExportModal
        open={bulkExportOpen}
        query={s.query}
        globalKpi={boot.pmSummary ?? null}
        currentKpi={s.kpi}
        filteredTotal={s.view.total}
        onClose={() => setBulkExportOpen(false)}
      />
    </div>
  );
};

export default PmPage;
