import React from 'react';
import { Layers, Info } from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import type { SheetDataPayload } from '@/types/board';
import { ALL_ZONES_KEY, isAllZones } from '@/utility/topologyHelpers';

const DOT_BG: Record<string, string> = {
  emerald: 'bg-emerald-500',
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  purple: 'bg-purple-500',
  cyan: 'bg-cyan-500',
  teal: 'bg-teal-500',
  indigo: 'bg-indigo-500',
  orange: 'bg-orange-500',
  slate: 'bg-slate-400',
};

export interface ZoneShelfSelectorProps {
  zone: string;
  sheet: string;
  sheetData: SheetDataPayload | null;
  onZoneChange: (zone: string) => void;
  onSheetChange: (sheet: string) => void;
}

const ZoneShelfSelector: React.FC<ZoneShelfSelectorProps> = ({
  zone,
  sheet,
  sheetData,
  onZoneChange,
  onSheetChange,
}) => {
  const { topology, zoneOptionLabel } = useBootstrap();
  const allZonesSelected = isAllZones(zone);

  const selectableZoneKeys = topology.zoneOrder.filter(
    (k) => topology.zones[k]?.active || k === zone,
  );

  const tabs = sheetData?.zone_sheets ?? [];
  const totalCount = sheetData?.tab_counts?.ALL ?? 0;

  return (
    <div className="card bg-base-100 border border-base-300 shadow-xs">
      <div className="card-body p-3 sm:p-4 gap-3">
        <div className="flex flex-wrap items-center gap-3 justify-between">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <label
              htmlFor="zone-selector"
              className="text-xs font-bold uppercase tracking-wide text-base-content/70 flex items-center gap-1.5"
            >
              <Layers size={15} className="text-primary" />
              Zone / พื้นที่วาง
            </label>
            <select
              id="zone-selector"
              aria-label="Zone Selector"
              value={zone}
              onChange={(e) => onZoneChange(e.target.value)}
              className="select select-bordered select-sm min-w-60 font-medium text-xs sm:text-sm"
            >
              <option value={ALL_ZONES_KEY}>{zoneOptionLabel(ALL_ZONES_KEY)}</option>
              {selectableZoneKeys.map((zk) => (
                <option key={zk} value={zk}>
                  {zoneOptionLabel(zk)}
                </option>
              ))}
            </select>
          </div>

          {!allZonesSelected && sheetData && !sheetData.has_sheets ? (
            <div className="badge badge-warning badge-sm gap-1 text-xs py-2.5 px-3">
              <Info size={13} />
              ยังไม่มี Shelf ในโซนนี้ / No shelves configured in this zone
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Shelf Tabs">
          <button
            type="button"
            role="tab"
            aria-selected={sheet === 'ALL'}
            onClick={() => onSheetChange('ALL')}
            className={`btn btn-xs sm:btn-sm gap-2 rounded-lg ${
              sheet === 'ALL'
                ? 'btn-primary shadow-xs'
                : 'btn-ghost bg-base-200/70 hover:bg-base-200 border border-base-300'
            }`}
          >
            <span>All Size</span>
            <span
              className={`badge badge-xs font-mono ${
                sheet === 'ALL' ? 'badge-neutral' : 'badge-ghost'
              }`}
            >
              {totalCount}
            </span>
          </button>

          {!allZonesSelected
            ? tabs.map((tab) => {
                const active = sheet === tab.key;
                const dotCls = DOT_BG[tab.dot] || DOT_BG.slate;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onSheetChange(tab.key)}
                    className={`btn btn-xs sm:btn-sm gap-2 rounded-lg ${
                      active
                        ? 'btn-primary shadow-xs'
                        : 'btn-ghost bg-base-200/70 hover:bg-base-200 border border-base-300'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${dotCls} shrink-0`} />
                    <span className="truncate max-w-44">{tab.label}</span>
                    <span
                      className={`badge badge-xs font-mono ${
                        active ? 'badge-neutral' : 'badge-ghost'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })
            : null}
        </div>
      </div>
    </div>
  );
};

export default ZoneShelfSelector;
