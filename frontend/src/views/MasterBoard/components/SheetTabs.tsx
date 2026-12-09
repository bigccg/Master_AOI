// Zone selector + Shelf tabs + disabled zone / shelf notes:
// AOI components/sheet-tabs.php + assets/js/components/sheet-tabs.js
// (renderZoneSelect, renderZoneTabs, renderTabCounts, renderSheetTabNotes;
// switchZone / switchSheet themselves are useBoardState).
// Zone = MUI TextField with a native select; shelves = MUI Tabs, one tab per
// active shelf plus "All Size Magazine" (the only tab, disabled, in All Zones).
import type { ReactNode } from 'react';
import Chip from '@mui/material/Chip';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import { Eye, Info } from 'lucide-react';
import { NO_ACTIVE_SHEET_INSERT_MSG } from '@/aoi/messages';
import type { Topology } from '@/aoi/types';
import {
  ALL_ZONES_KEY,
  isAllZones,
  sheetMeta,
  zoneMeta,
  zoneOptionLabel,
  zoneSheetKeys,
} from '../hooks/topology';

type Props = {
  topology: Topology;
  zone: string;
  sheet: string;
  // api/sheet_data.php tab_counts of the shown zone ({} while it loads)
  tabCounts: Record<string, number>;
  onZone: (zone: string) => void;
  onSheet: (sheet: string) => void;
};

const CONTROLS = 'table-wrapper defect-matrix rack-map';
const ZONE_TITLE =
  'สลับโซนเพื่อกรอง Shelf ตาราง และสรุปผลเฉพาะโซนที่เลือก / Switch zone to filter shelves, records, and metrics';
const SHEET_TITLE = 'สลับ Shelf เพื่อกรองตาราง และสรุปผลเฉพาะ Shelf ที่เลือก / Switch shelf to filter records and metrics';
// One caption style above both controls, so the captions share a line and the
// 40px zone select lines up with the 40px tab bar beside it.
const CAPTION = 'mb-1 block text-[11px] font-semibold uppercase tracking-wider text-base-content/60';
const CONTROL_H = 40;

function Note({ icon, text, title, extra }: { icon: ReactNode; text: string; title: string; extra?: ReactNode }) {
  return (
    <Chip
      role="status"
      title={title}
      size="small"
      color="warning"
      variant="outlined"
      icon={<span className="flex">{icon}</span>}
      label={
        <span className="flex items-center gap-1.5">
          <span>{text}</span>
          {extra}
        </span>
      }
      sx={{ fontWeight: 500, maxWidth: '100%', '& .MuiChip-icon': { color: 'inherit' } }}
    />
  );
}

// renderSheetTabNotes(): disabled zone / no active shelves / disabled shelf
function Notes({ topology: t, zone, sheet, tabCounts }: Omit<Props, 'onZone' | 'onSheet'>) {
  if (isAllZones(zone)) return null;
  const hasSheets = zoneSheetKeys(t, zone, true).length > 0;
  const notes: ReactNode[] = [];
  if (hasSheets && !zoneMeta(t, zone).active) {
    notes.push(
      <Note
        key="zone"
        icon={<Eye size={13} aria-hidden="true" />}
        text="โซนนี้ถูกปิดใช้งาน · ดูได้อย่างเดียว / Zone disabled · view only"
        title="ผู้ดูแลระบบปิดใช้งานโซนนี้ จึงไม่แสดงในตัวเลือกโซนและเพิ่มข้อมูลใหม่ไม่ได้ ข้อมูลเดิมยังดูและส่งออกได้ / An administrator disabled this zone: it is hidden from the zone selector and takes no new records. Existing records can still be viewed and exported."
      />,
    );
  } else if (hasSheets && zoneSheetKeys(t, zone).length === 0) {
    notes.push(
      <Note
        key="noactive"
        icon={<Info size={13} aria-hidden="true" />}
        text="ยังไม่มี Shelf ที่เปิดใช้งาน / No active shelves"
        title={NO_ACTIVE_SHEET_INSERT_MSG}
      />,
    );
  }
  const meta = sheet !== 'ALL' ? sheetMeta(t, sheet) : null;
  if (meta && !meta.active) {
    notes.push(
      <Note
        key="sheet"
        icon={<Eye size={13} aria-hidden="true" />}
        text={`Shelf ${sheet} ถูกปิดใช้งาน · ดูได้อย่างเดียว / Shelf ${sheet} disabled · view only`}
        title="Shelf นี้ไม่แสดงในแท็บและเพิ่มข้อมูลใหม่ไม่ได้ ข้อมูลเดิมยังดู แก้ไข และส่งออกได้ / This shelf is hidden from the tabs and takes no new records; its existing records can still be viewed, edited and exported."
        extra={
          <span className="badge badge-warning badge-xs font-mono" data-sheet-count={sheet}>
            {Number(tabCounts[sheet] ?? 0)}
          </span>
        }
      />,
    );
  }
  return <>{notes}</>;
}

type TabItem = { value: string; label: string };

// renderZoneTabs(): the shelf tabs
function sheetTabs({ topology: t, zone, sheet, tabCounts }: Omit<Props, 'onZone' | 'onSheet'>): TabItem[] {
  const allKeys = zoneSheetKeys(t, zone, true); // disabled sheets have no tab but count toward All Size
  const sheetKeys = zoneSheetKeys(t, zone);
  if (allKeys.length === 0) return [{ value: 'ALL', label: 'ไม่มี Shelf ในโซนนี้ / No shelves' }];
  if (isAllZones(zone)) return [{ value: 'ALL', label: `ทุกขนาด (All Size Magazine) (${tabCounts.ALL ?? 0})` }];
  const allCount = tabCounts.ALL ?? allKeys.reduce((acc, k) => acc + (Number(tabCounts[k]) || 0), 0);
  const tabs: TabItem[] = [{ value: 'ALL', label: `ทุกขนาด (All Size Magazine) (${allCount})` }];
  sheetKeys.forEach((k) => tabs.push({ value: k, label: `${sheetMeta(t, k)?.label || k} (${Number(tabCounts[k] ?? 0)})` }));
  // a disabled shelf opened by a direct link
  if (sheet !== 'ALL' && !sheetKeys.includes(sheet)) {
    tabs.push({
      value: sheet,
      label: `${sheetMeta(t, sheet)?.label || sheet} (ปิดใช้งาน / Disabled) (${Number(tabCounts[sheet] ?? 0)})`,
    });
  }
  return tabs;
}

export default function SheetTabs(props: Props) {
  const { topology: t, zone, sheet, onZone, onSheet } = props;
  const sheetDisabled = zoneSheetKeys(t, zone, true).length === 0 || isAllZones(zone);
  // every enabled zone + the current one while a direct link shows a disabled zone
  const zones = t.zoneOrder.filter((k) => t.zones[k].active || k === zone);
  const tabs = sheetTabs(props);
  const value = sheetDisabled ? 'ALL' : tabs.some((x) => x.value === sheet) ? sheet : 'ALL';

  return (
    <nav
      id="sheet-tabs"
      aria-label="การนำทางโซนและ Shelf / Zone and Shelf Navigation"
      className="card card-border border-base-300 bg-base-100 shadow-sm"
    >
      <div className="flex flex-col gap-3 p-3 md:flex-row md:items-end md:gap-6">
        <div className="flex shrink-0 flex-col">
          <label htmlFor="zone-select" className={CAPTION} title={ZONE_TITLE}>
            โซน / Zone:
          </label>
          <TextField
            id="zone-select"
            select
            size="small"
            value={zone}
            onChange={(e) => onZone(e.target.value)}
            title={ZONE_TITLE}
            sx={{ minWidth: 200 }}
            slotProps={{
              select: { native: true },
              htmlInput: { name: 'zone', 'aria-controls': CONTROLS },
            }}
          >
            <option value={ALL_ZONES_KEY}>{zoneOptionLabel(t, ALL_ZONES_KEY)}</option>
            {zones.map((k) => (
              <option key={k} value={k}>
                {zoneOptionLabel(t, k)}
              </option>
            ))}
          </TextField>
        </div>

        <div className="min-w-0 flex-1">
          <span className={CAPTION} title={SHEET_TITLE}>
            Shelf / ชั้นวาง:
          </span>
          <Tabs
            value={value}
            onChange={(_, v: string) => onSheet(v)}
            variant="scrollable"
            scrollButtons="auto"
            allowScrollButtonsMobile
            aria-label="เลือก Shelf / Select Shelf"
            title={SHEET_TITLE}
            sx={{
              minHeight: CONTROL_H,
              borderBottom: 1,
              borderColor: 'divider',
              '& .MuiTab-root': { minHeight: CONTROL_H, py: 0.5, px: 1.5, textTransform: 'none', fontSize: 13 },
            }}
          >
            {tabs.map((x) => (
              <Tab
                key={x.value}
                value={x.value}
                label={x.label}
                id={`tab-${x.value}`}
                aria-controls={CONTROLS}
                disabled={sheetDisabled}
              />
            ))}
          </Tabs>
        </div>

        <div id="sheet-tabs-notes" className="flex flex-wrap items-center gap-1 md:mb-2">
          <Notes {...props} />
        </div>
      </div>
    </nav>
  );
}
