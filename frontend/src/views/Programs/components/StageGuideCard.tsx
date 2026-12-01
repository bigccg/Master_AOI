import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Info } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';

const STORAGE_KEY = 'aoiProgGuideCollapsed';

const StageGuideCard: React.FC = () => {
  const { data } = useBootstrap();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next ? '1' : '0');
    } catch {
      // Ignore storage access errors
    }
  };

  const stagesObj = data?.constants?.program_stages ?? {
    1: { key: 'stage_1', short: 'Capture', label: 'Capture P/D', th: 'ถ่ายภาพชิ้นงาน P/D' },
    2: { key: 'stage_2', short: 'Good', label: 'Make Good / Sheet', th: 'สร้างแผ่น Good / Sheet' },
    3: { key: 'stage_3', short: 'G+D', label: 'Master Good+Defect', th: 'รวม Master G+D' },
    4: { key: 'stage_4', short: 'Test', label: 'Run Test Program', th: 'ทดสอบโปรแกรมเสร็จ' },
  };

  const stageEntries = Object.entries(stagesObj).sort(
    (a, b) => Number(a[0]) - Number(b[0]),
  );

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs">
      <div className="card-body p-3 sm:p-4 gap-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-base-content/80">
            <Info size={15} className="text-info" />
            <span>4-Stage AOI Program Pipeline Guide</span>
            <span className="hidden sm:inline font-normal text-base-content/60">
              (คลิกเพื่อสลับสถานะ 0 ↔ 2 หรือคลิกขวาเพื่อเลือก 0 / 1 / 2 / N/A)
            </span>
          </div>
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!collapsed}
            className="btn btn-ghost btn-xs gap-1"
          >
            <span>{collapsed ? 'แสดง' : 'ซ่อน'}</span>
            {collapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
          </button>
        </div>

        {!collapsed ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1">
            {stageEntries.map(([num, meta]) => (
              <div
                key={num}
                className="flex items-start gap-2.5 p-2.5 rounded-xl bg-base-200/60 border border-base-300 text-xs"
              >
                <span className="badge badge-primary font-mono font-bold shrink-0">{num}</span>
                <div className="min-w-0">
                  <div className="font-bold truncate">{meta.label}</div>
                  <div className="text-[11px] text-base-content/65 truncate">{meta.th}</div>
                </div>
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default StageGuideCard;
