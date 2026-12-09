// Zone / shelf helpers, after AOI assets/js/core/state.js (which mirrors the
// PHP helpers in config/database.php): direct links accept disabled zones /
// sheets, the selectors list enabled ones only. Every function takes the
// topology (bootstrap's window.TOPOLOGY) instead of reading a global.
import {
  ALL_SIZE_INSERT_MSG,
  ALL_ZONES_INSERT_MSG,
  EMPTY_ZONE_INSERT_MSG,
  INACTIVE_SHEET_INSERT_MSG,
  INACTIVE_ZONE_INSERT_MSG,
  NO_ACTIVE_SHEET_INSERT_MSG,
} from '@/aoi/messages';
import type { Topology, TopologySheet, TopologyZone } from '@/aoi/types';

// "ทุกโซน / All Zones": a view-only pseudo zone (?zone=ALL), ALL_ZONES in config/database.php
export const ALL_ZONES_KEY = 'ALL';
export const isAllZones = (z: string): boolean => z === ALL_ZONES_KEY;

const hasOwn = (obj: object, key: string) => Object.prototype.hasOwnProperty.call(obj, key);

export const defaultZone = (t: Topology): string => t.defaultZone;

export function normalizeZone(t: Topology, z: string | null | undefined): string {
  const key = String(z ?? '').trim();
  if (isAllZones(key)) return key;
  return hasOwn(t.zones, key) ? key : defaultZone(t);
}

// Zones listed by the All Zones view, in zone order: enabled zones with at least one sheet (allZonesWithSheets())
export const allZonesWithSheets = (t: Topology): string[] =>
  t.zoneOrder.filter((k) => t.zones[k] && t.zones[k].active && t.zones[k].sheets.length > 0);

export function zoneMeta(t: Topology, z: string): TopologyZone {
  const key = normalizeZone(t, z);
  if (isAllZones(key)) {
    return {
      label: 'ทุกโซน / All Zones',
      short: 'All Zones',
      active: true,
      sheets: allZonesWithSheets(t).flatMap((k) => t.zones[k].sheets),
    };
  }
  return t.zones[key] ?? { label: key, short: key, active: false, sheets: [] };
}

export const sheetMeta = (t: Topology, sh: string): TopologySheet | null => (hasOwn(t.sheets, sh) ? t.sheets[sh] : null);

// Sheet keys of a zone in tab order: enabled only (selector), or incl. disabled ones
export const zoneSheetKeys = (t: Topology, z: string, includeDisabled = false): string[] =>
  zoneMeta(t, z).sheets.filter((k) => includeDisabled || sheetMeta(t, k)?.active);

// Does the zone have sheets whose records can be shown (enabled or disabled)?
export const zoneHasSheets = (t: Topology, z: string): boolean => zoneSheetKeys(t, z, true).length > 0;

export function resolveSheetInZone(t: Topology, z: string, sh: string | null | undefined): string {
  if (!sh || sh === 'ALL' || isAllZones(z)) return 'ALL';
  return zoneSheetKeys(t, z, true).includes(sh) ? sh : 'ALL';
}

// Same order and messages as insertBlockedReason() in PHP; '' = a new record may be added
export function insertBlockedReason(t: Topology, z: string, sh: string): string {
  if (isAllZones(z)) return ALL_ZONES_INSERT_MSG;
  const zone = zoneMeta(t, z);
  if (zoneSheetKeys(t, z, true).length === 0) return EMPTY_ZONE_INSERT_MSG;
  if (!zone.active) return INACTIVE_ZONE_INSERT_MSG;
  if (zoneSheetKeys(t, z).length === 0) return NO_ACTIVE_SHEET_INSERT_MSG;
  if (zoneSheetKeys(t, z, true).includes(sh) && !sheetMeta(t, sh)?.active) return INACTIVE_SHEET_INSERT_MSG;
  if (!sh || sh === 'ALL' || !zoneSheetKeys(t, z).includes(sh)) return ALL_SIZE_INSERT_MSG;
  return '';
}

// Zone selector text, zoneOptionLabel() in PHP
export function zoneOptionLabel(t: Topology, z: string): string {
  if (isAllZones(z)) return `ทุกโซน / All Zones (${allZonesWithSheets(t).length} โซน)`;
  const zone = t.zones[z];
  if (!zone) return String(z);
  const enabled = zoneSheetKeys(t, z).length;
  let suffix: string;
  if (!zone.active) suffix = ' (ปิดใช้งาน / Disabled)';
  else if (enabled > 0) suffix = ` (${enabled} Shelf)`;
  else
    suffix =
      zoneSheetKeys(t, z, true).length > 0
        ? ' (ไม่มี Shelf ที่เปิดใช้งาน / No active shelves)'
        : ' (ยังไม่มี Shelf / No shelves)';
  return zone.label + suffix;
}

// core/utils.js ordinal()
export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
