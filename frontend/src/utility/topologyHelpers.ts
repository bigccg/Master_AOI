import type { SheetMeta, TopologyData, ZoneMeta } from '../types/topology';

export const ALL_ZONES_KEY = 'ALL';

export const EMPTY_TOPOLOGY: TopologyData = {
  defaultZone: 'General',
  zoneOrder: [],
  zones: {},
  sheets: {},
};

export const INSERT_MESSAGES = {
  ALL_SIZE:
    'ไม่สามารถเพิ่มข้อมูลในแท็บรวมทุกขนาดได้ เนื่องจากต้องระบุ Shelf และชั้นวางปลายทาง กรุณาเลือกแท็บ Shelf ด้านบนก่อนกดเพิ่มข้อมูล / Cannot add a record from All Size Magazine because a target shelf is required. Please select a shelf tab first.',
  EMPTY_ZONE:
    'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจากโซนนี้ยังไม่มี Shelf ในระบบ กรุณาสลับไปโซนที่มี Shelf (เช่น General) และเลือก Shelf ก่อน / Cannot add a record because this zone has no shelves configured yet. Please switch to an active zone first.',
  INACTIVE_ZONE:
    'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจากโซนนี้ถูกปิดใช้งานโดยผู้ดูแลระบบ ข้อมูลเดิมยังดูและส่งออกได้ตามปกติ กรุณาสลับไปโซนอื่นที่เปิดใช้งาน / Cannot add a record because an administrator disabled this zone. Existing records can still be viewed and exported. Please switch to an active zone.',
  NO_ACTIVE_SHEET:
    'ไม่สามารถเพิ่มข้อมูลได้ เนื่องจาก Shelf ทั้งหมดในโซนนี้ถูกปิดใช้งาน กรุณาสลับไปโซนที่มี Shelf เปิดใช้งาน หรือติดต่อผู้ดูแลระบบให้เปิดใช้งาน Shelf / Cannot add a record because every shelf in this zone is disabled. Switch to a zone with an active shelf, or ask an administrator to enable one.',
  INACTIVE_SHEET:
    'ไม่สามารถเพิ่มข้อมูลใน Shelf นี้ได้ เนื่องจาก Shelf ถูกปิดใช้งานโดยผู้ดูแลระบบ ข้อมูลเดิมยังดู แก้ไข และส่งออกได้ตามปกติ กรุณาเลือก Shelf อื่นที่เปิดใช้งานจากแท็บด้านบน / Cannot add a record to this shelf because an administrator disabled it. Existing records can still be viewed, edited and exported. Please pick an active shelf tab above.',
  ALL_ZONES:
    'ไม่สามารถเพิ่มข้อมูลในมุมมองทุกโซนได้ เนื่องจากต้องระบุโซนและ Shelf ปลายทาง กรุณาเลือกโซนและ Shelf ด้านบนก่อนกดเพิ่มข้อมูล / Cannot add a record from All Zones because a target zone and shelf are required. Please select a zone and a shelf first.',
} as const;

const hasOwn = (obj: Record<string, unknown>, key: string): boolean =>
  Object.prototype.hasOwnProperty.call(obj, key);

export const isAllZones = (z: string): boolean => z === ALL_ZONES_KEY;

export function normalizeZone(topo: TopologyData, z: string | null | undefined): string {
  const key = String(z || '').trim();
  if (isAllZones(key)) return key;
  return hasOwn(topo.zones, key) ? key : topo.defaultZone;
}

export function allZonesWithSheets(topo: TopologyData): string[] {
  return topo.zoneOrder.filter((k) => Boolean(topo.zones[k]?.active && topo.zones[k].sheets.length > 0));
}

export function zoneMeta(topo: TopologyData, z: string): ZoneMeta {
  const key = normalizeZone(topo, z);
  if (isAllZones(key)) {
    const zones = allZonesWithSheets(topo);
    return {
      label: 'ทุกโซน / All Zones',
      short: 'All Zones',
      active: true,
      sheets: zones.flatMap((k) => topo.zones[k].sheets),
    };
  }
  return topo.zones[key] || { label: key, short: key, active: false, sheets: [] };
}

export function sheetMeta(topo: TopologyData, sh: string): SheetMeta | null {
  return hasOwn(topo.sheets, sh) ? topo.sheets[sh] : null;
}

export function zoneSheets(
  topo: TopologyData,
  z: string,
  includeDisabled = false,
): string[] {
  return zoneMeta(topo, z).sheets.filter((k) => includeDisabled || Boolean(sheetMeta(topo, k)?.active));
}

export function zoneHasSheets(topo: TopologyData, z: string): boolean {
  return zoneSheets(topo, z, true).length > 0;
}

export function defaultSheetForZone(topo: TopologyData, z: string): string {
  return zoneSheets(topo, z, false)[0] || '';
}

export function resolveSheetInZone(
  topo: TopologyData,
  z: string,
  sh: string | null | undefined,
): string {
  const clean = String(sh || '').trim();
  if (!clean || clean === 'ALL' || isAllZones(z)) return 'ALL';
  return zoneSheets(topo, z, true).includes(clean) ? clean : 'ALL';
}

export function insertBlockedReason(topo: TopologyData, z: string, sh: string): string {
  if (isAllZones(z)) return INSERT_MESSAGES.ALL_ZONES;
  const normalized = normalizeZone(topo, z);
  const zone = zoneMeta(topo, normalized);
  if (zoneSheets(topo, normalized, true).length === 0) return INSERT_MESSAGES.EMPTY_ZONE;
  if (!zone.active) return INSERT_MESSAGES.INACTIVE_ZONE;
  if (zoneSheets(topo, normalized, false).length === 0) return INSERT_MESSAGES.NO_ACTIVE_SHEET;
  if (zoneSheets(topo, normalized, true).includes(sh) && !sheetMeta(topo, sh)?.active) {
    return INSERT_MESSAGES.INACTIVE_SHEET;
  }
  if (!sh || sh === 'ALL' || !zoneSheets(topo, normalized, false).includes(sh)) {
    return INSERT_MESSAGES.ALL_SIZE;
  }
  return '';
}

export function zoneOptionLabel(topo: TopologyData, z: string): string {
  if (isAllZones(z)) {
    return `ทุกโซน / All Zones (${allZonesWithSheets(topo).length} โซน)`;
  }
  const zone = topo.zones[z];
  if (!zone) return String(z);
  const enabled = zoneSheets(topo, z, false).length;
  let suffix: string;
  if (!zone.active) {
    suffix = ' (ปิดใช้งาน / Disabled)';
  } else if (enabled > 0) {
    suffix = ` (${enabled} Shelf)`;
  } else {
    suffix =
      zoneSheets(topo, z, true).length > 0
        ? ' (ไม่มี Shelf ที่เปิดใช้งาน / No active shelves)'
        : ' (ยังไม่มี Shelf / No shelves)';
  }
  return zone.label + suffix;
}

const SHEET_DOT_CLASSES: Record<string, string> = {
  'bg-lime-500': 'bg-lime-500',
  'bg-yellow-400': 'bg-yellow-400',
  'bg-emerald-500': 'bg-emerald-500',
  'bg-amber-400': 'bg-amber-400',
  'bg-sky-500': 'bg-sky-500',
  'bg-blue-500': 'bg-blue-500',
  'bg-violet-600': 'bg-violet-600',
  'bg-slate-500': 'bg-slate-500',
  // Legacy short color names
  lime: 'bg-lime-500',
  yellow: 'bg-yellow-400',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-400',
  sky: 'bg-sky-500',
  blue: 'bg-blue-500',
  violet: 'bg-violet-600',
  slate: 'bg-slate-500',
};

/** Resolves a backend SHEET_DOT_PALETTE class (or legacy short color key) to a compiled Tailwind bg-* class. */
export function sheetDotClass(dot: string | null | undefined): string {
  const key = String(dot || '').trim();
  return SHEET_DOT_CLASSES[key] || 'bg-slate-500';
}
