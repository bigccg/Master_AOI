import React, { useEffect, useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, RotateCcw, X } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import type { ExportPreviewResponse } from '@/types/board';
import {
  buildExportDownloadUrl,
  fetchExportPreview,
  type ExportFilterParams,
} from '@/utility/Service/API/exportApi';
import type { MasterBoardFilterState } from '../hooks/useMasterBoardState';

export interface ExportStationModalProps {
  open: boolean;
  initialScope: 'boards' | 'matrix';
  currentFilters: MasterBoardFilterState;
  onClose: () => void;
}

const THAI_MONTHS: Array<[string, string]> = [
  ['01', 'ม.ค.'],
  ['02', 'ก.พ.'],
  ['03', 'มี.ค.'],
  ['04', 'เม.ย.'],
  ['05', 'พ.ค.'],
  ['06', 'มิ.ย.'],
  ['07', 'ก.ค.'],
  ['08', 'ส.ค.'],
  ['09', 'ก.ย.'],
  ['10', 'ต.ค.'],
  ['11', 'พ.ย.'],
  ['12', 'ธ.ค.'],
];

const ExportStationModal: React.FC<ExportStationModalProps> = ({
  open,
  initialScope,
  currentFilters,
  onClose,
}) => {
  const { topology } = useBootstrap();

  const [format, setFormat] = useState<'xlsx' | 'csv'>('xlsx');
  const [includeTables, setIncludeTables] = useState<'both' | 'boards' | 'matrix'>('both');
  const [selectedZones, setSelectedZones] = useState<string[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [year, setYear] = useState<string>('ALL');
  const [selectedMonths, setSelectedMonths] = useState<string[]>([]);
  const [otherMode, setOtherMode] = useState<string>('ALL');
  const [statusMode, setStatusMode] = useState<string>('ALL');

  const [preview, setPreview] = useState<ExportPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormat('xlsx');
    setIncludeTables(initialScope === 'matrix' ? 'matrix' : 'both');
    setSelectedZones(
      currentFilters.zone && currentFilters.zone !== 'ALL' ? [currentFilters.zone] : [],
    );
    setSelectedSheets(
      currentFilters.sheet && currentFilters.sheet !== 'ALL' ? [currentFilters.sheet] : [],
    );
    if (currentFilters.period && /^\d{4}-\d{2}$/.test(currentFilters.period)) {
      const [y, m] = currentFilters.period.split('-');
      setYear(y);
      setSelectedMonths([m]);
    } else {
      setYear('ALL');
      setSelectedMonths([]);
    }
    setOtherMode(currentFilters.other !== 'ALL' ? currentFilters.other : 'ALL');
    setStatusMode(currentFilters.status !== 'ALL' ? currentFilters.status : 'ALL');
  }, [open, initialScope, currentFilters]);

  const zonesList = topology.zoneOrder.filter((zk) => Boolean(topology.zones[zk]));
  const availableSheets = useMemo(() => {
    const scopeZones = selectedZones.length > 0 ? selectedZones : zonesList;
    const keys: string[] = [];
    for (const zk of scopeZones) {
      for (const sh of topology.zones[zk]?.sheets ?? []) {
        if (!keys.includes(sh)) keys.push(sh);
      }
    }
    return keys;
  }, [selectedZones, zonesList, topology.zones]);

  useEffect(() => {
    setSelectedSheets((prev) => {
      const next = prev.filter((sh) => availableSheets.includes(sh));
      return next.length === prev.length ? prev : next;
    });
  }, [availableSheets]);

  const effectiveSheets = useMemo(
    () => selectedSheets.filter((sh) => availableSheets.includes(sh)),
    [selectedSheets, availableSheets],
  );

  const queryParams = useMemo<ExportFilterParams>(
    () => ({
      format,
      include_tables: includeTables,
      zones: selectedZones.length > 0 ? selectedZones.join(',') : 'ALL',
      sheets: effectiveSheets.length > 0 ? effectiveSheets.join(',') : 'ALL',
      year,
      months: selectedMonths.length > 0 ? selectedMonths.join(',') : 'ALL',
      other_mode: otherMode,
      status_mode: statusMode,
      q: currentFilters.q || undefined,
      board_type: currentFilters.board_type !== 'ALL' ? currentFilters.board_type : undefined,
      shelf: currentFilters.shelf !== 'ALL' ? currentFilters.shelf : undefined,
    }),
    [
      format,
      includeTables,
      selectedZones,
      effectiveSheets,
      year,
      selectedMonths,
      otherMode,
      statusMode,
      currentFilters.q,
      currentFilters.board_type,
      currentFilters.shelf,
    ],
  );

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setLoadingPreview(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetchExportPreview(queryParams);
        if (!cancelled) setPreview(res);
      } catch {
        // Keep last preview telemetry cleanly if preview request is aborted/offline
      } finally {
        if (!cancelled) setLoadingPreview(false);
      }
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, queryParams]);

  if (!open) return null;

  const toggleItem = (list: string[], val: string, setter: (v: string[]) => void) => {
    setter(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]);
  };

  const resetAll = () => {
    setSelectedZones([]);
    setSelectedSheets([]);
    setYear('ALL');
    setSelectedMonths([]);
    setOtherMode('ALL');
    setStatusMode('ALL');
    setIncludeTables('both');
  };

  const downloadUrl = buildExportDownloadUrl(queryParams);

  const yearEntries = Object.entries(preview?.years ?? {}).sort((a, b) => b[0].localeCompare(a[0]));

  return (
    <dialog
      open
      className="modal modal-open z-[110]"
      onClick={onClose}
      aria-modal="true"
      aria-label="Export Station"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-box max-w-4xl bg-base-100 border border-base-300 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/15 text-primary">
              <FileSpreadsheet size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base">Export Station / ศูนย์ส่งออกข้อมูล Excel & CSV</h3>
              <p className="text-xs text-base-content/65">
                เลือกโซน ขนาดบอร์ด ช่วงเดือน และรูปแบบตารางก่อนดาวน์โหลดไฟล์
              </p>
            </div>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-circle btn-ghost"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div className="p-3 rounded-xl bg-base-200/70 border border-base-300">
            <div className="text-[11px] text-base-content/60 font-semibold">Total Boards</div>
            <div className="text-xl font-bold font-mono text-primary">
              {preview?.total_boards ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-base-200/70 border border-base-300">
            <div className="text-[11px] text-base-content/60 font-semibold">Matrix (D/GD)</div>
            <div className="text-xl font-bold font-mono text-warning">
              {preview?.matrix_rows ?? 0}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-base-200/70 border border-base-300">
            <div className="text-[11px] text-base-content/60 font-semibold">Good (G)</div>
            <div className="text-xl font-bold font-mono text-success">{preview?.cnt_g ?? 0}</div>
          </div>
          <div className="p-3 rounded-xl bg-base-200/70 border border-base-300">
            <div className="text-[11px] text-base-content/60 font-semibold">D / G+D</div>
            <div className="text-xl font-bold font-mono text-error">
              {(preview?.cnt_d ?? 0) + (preview?.cnt_gd ?? 0)}
            </div>
          </div>
          <div className="p-3 rounded-xl bg-base-200/70 border border-base-300 col-span-2 sm:col-span-1">
            <div className="text-[11px] text-base-content/60 font-semibold">Bare / Bad Mark</div>
            <div className="text-xl font-bold font-mono text-info">
              {(preview?.cnt_bare ?? 0) + (preview?.cnt_bad_mark ?? 0)}
            </div>
          </div>
        </div>

        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="font-bold">รูปแบบไฟล์:</span>
              <div className="join">
                <button
                  type="button"
                  onClick={() => setFormat('xlsx')}
                  className={`btn btn-xs sm:btn-sm join-item ${
                    format === 'xlsx' ? 'btn-primary' : 'btn-outline border-base-300'
                  }`}
                >
                  Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setFormat('csv')}
                  className={`btn btn-xs sm:btn-sm join-item ${
                    format === 'csv' ? 'btn-primary' : 'btn-outline border-base-300'
                  }`}
                >
                  CSV (.csv)
                </button>
              </div>
            </div>

            {format === 'xlsx' ? (
              <div className="flex items-center gap-1.5">
                <span className="font-bold">ตารางในไฟล์:</span>
                {[
                  { id: 'both', label: 'ทั้งหมด (Boards + Matrix)' },
                  { id: 'boards', label: 'Master Boards' },
                  { id: 'matrix', label: 'Defect Matrix' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setIncludeTables(opt.id as 'both' | 'boards' | 'matrix')}
                    className={`btn btn-xs ${
                      includeTables === opt.id ? 'btn-secondary' : 'btn-ghost border border-base-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <div>
            <div className="font-bold mb-1.5">โซน (Zones):</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedZones([])}
                className={`btn btn-xs ${
                  selectedZones.length === 0 ? 'btn-primary' : 'btn-ghost border border-base-300'
                }`}
              >
                All Zones
              </button>
              {zonesList.map((zk) => {
                const active = selectedZones.includes(zk);
                const cnt = preview?.zone_counts?.[zk];
                return (
                  <button
                    key={zk}
                    type="button"
                    onClick={() => toggleItem(selectedZones, zk, setSelectedZones)}
                    className={`btn btn-xs gap-1 ${
                      active ? 'btn-primary' : 'btn-ghost border border-base-300'
                    }`}
                  >
                    <span>{topology.zones[zk]?.short || zk}</span>
                    {cnt !== undefined ? <span className="badge badge-xs font-mono">{cnt}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="font-bold mb-1.5">ชั้นวาง / ขนาด (Shelves):</div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedSheets([])}
                className={`btn btn-xs ${
                  selectedSheets.length === 0 ? 'btn-primary' : 'btn-ghost border border-base-300'
                }`}
              >
                All Sizes
              </button>
              {availableSheets.map((sh) => {
                const active = selectedSheets.includes(sh);
                const meta = topology.sheets[sh];
                const cnt = preview?.sheet_counts?.[sh];
                return (
                  <button
                    key={sh}
                    type="button"
                    onClick={() => toggleItem(selectedSheets, sh, setSelectedSheets)}
                    className={`btn btn-xs gap-1 ${
                      active ? 'btn-primary' : 'btn-ghost border border-base-300'
                    }`}
                  >
                    <span>{meta?.label || sh}</span>
                    {cnt !== undefined ? <span className="badge badge-xs font-mono">{cnt}</span> : null}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <div className="font-bold mb-1.5">ปี / เดือน (Year & Months):</div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() => setYear('ALL')}
                  className={`btn btn-xs ${year === 'ALL' ? 'btn-primary' : 'btn-ghost border border-base-300'}`}
                >
                  ทุกปี / All
                </button>
                {yearEntries.map(([yr, c]) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => setYear(yr)}
                    className={`btn btn-xs gap-1 ${
                      year === yr ? 'btn-primary' : 'btn-ghost border border-base-300'
                    }`}
                  >
                    <span>ปี {yr}</span>
                    <span className="badge badge-xs font-mono">{c}</span>
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-1">
                {THAI_MONTHS.map(([mVal, mLabel]) => {
                  const active = selectedMonths.includes(mVal);
                  return (
                    <button
                      key={mVal}
                      type="button"
                      onClick={() => toggleItem(selectedMonths, mVal, setSelectedMonths)}
                      className={`btn btn-xs ${
                        active ? 'btn-accent' : 'btn-ghost border border-base-300'
                      }`}
                    >
                      {mLabel}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div>
                <div className="font-bold mb-1">สถานะบอร์ด (G / D / G+D):</div>
                <select
                  aria-label="Export Status Mode"
                  value={statusMode}
                  onChange={(e) => setStatusMode(e.target.value)}
                  className="select select-bordered select-xs w-full"
                >
                  <option value="ALL">ทุกสถานะ / All Statuses</option>
                  <option value="DEFECT_ALL">เฉพาะที่มี Defect (D + G+D)</option>
                  <option value="G">Good (G)</option>
                  <option value="D">Defect (D)</option>
                  <option value="GD">Mixed (G+D)</option>
                </select>
              </div>
              <div>
                <div className="font-bold mb-1">Other (Bare / Bad Mark):</div>
                <select
                  aria-label="Export Other Mode"
                  value={otherMode}
                  onChange={(e) => setOtherMode(e.target.value)}
                  className="select select-bordered select-xs w-full"
                >
                  <option value="ALL">รวมทุกประเภท / All</option>
                  <option value="Bare">เฉพาะ Bare</option>
                  <option value="Bad Mark">เฉพาะ Bad Mark</option>
                  <option value="BARE_OR_BAD">เฉพาะ Bare & Bad Mark</option>
                  <option value="NONE">ไม่รวม Bare / Bad Mark</option>
                </select>
              </div>
            </div>
          </div>

          {preview?.summary_text ? (
            <div className="p-2.5 rounded-lg bg-base-200 text-[11px] text-base-content/75 font-mono">
              {loadingPreview ? 'กำลังคำนวณ... ' : ''}
              {preview.summary_text}
            </div>
          ) : null}
        </div>

        <div className="modal-action pt-3 border-t border-base-300 justify-between">
          <button type="button" onClick={resetAll} className="btn btn-ghost btn-sm gap-1.5">
            <RotateCcw size={14} />
            รีเซ็ตตัวกรอง / Reset
          </button>
          <div className="flex items-center gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">
              ปิด / Close
            </button>
            <a
              href={downloadUrl}
              target="_self"
              className="btn btn-primary btn-sm gap-1.5"
            >
              <FileDown size={15} />
              ส่งออกไฟล์ / Export {format.toUpperCase()}
            </a>
          </div>
        </div>
      </div>
    </dialog>
  );
};

export default ExportStationModal;
