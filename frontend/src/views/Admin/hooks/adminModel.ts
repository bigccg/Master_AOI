// Administrator console — the pure side: what is selected, which cells of a Magazine hold a board,
// what an edit will change, and the commands of the Ctrl+K palette. No React, no requests.
import type { DataLine } from '@/aoi/dataLine';
import { findSheet, findZone, tmClean, type TmData, type TmSheet, type TmValues, type TmZone } from '@/views/MasterBoard/hooks/topologyForm';

export type Sel =
  | { kind: 'zone'; key: string }
  | { kind: 'sheet'; key: string }
  | { kind: 'newsheet'; zone: string }
  | { kind: 'newzone' };

export const selId = (s: Sel | null): string =>
  !s ? '' : s.kind === 'newsheet' ? `newsheet:${s.zone}` : s.kind === 'newzone' ? 'newzone:' : `${s.kind}:${s.key}`;

// A selection that no longer exists (deleted, other line) is none.
export function validSel(data: TmData, s: Sel | null): Sel | null {
  if (!s) return null;
  if (s.kind === 'zone') return findZone(data, s.key) ? s : null;
  if (s.kind === 'sheet') return findSheet(data, s.key)[0] ? s : null;
  if (s.kind === 'newsheet') return findZone(data, s.zone) ? s : null;
  return s;
}

// The zone the rack shows: the selection's zone, else the last one shown, else the first.
export function contextZone(data: TmData, s: Sel | null, last: string | null): TmZone | null {
  let key: string | null = null;
  if (s?.kind === 'zone') key = s.key;
  else if (s?.kind === 'newsheet') key = s.zone;
  else if (s?.kind === 'sheet') key = findSheet(data, s.key)[1]?.key ?? null;
  else key = last;
  return findZone(data, key) ?? data.zones[0] ?? null;
}

// One flag per cell of a shelf, Magazine after Magazine. Real shelf numbers when the server sent
// them; otherwise the first `records` cells (an older server).
export function cellFlags(sheet: Pick<TmSheet, 'magazines' | 'records' | 'occupied'>, magSize: number): boolean[] {
  const total = Math.max(1, sheet.magazines) * magSize;
  const flags = new Array<boolean>(total).fill(false);
  if (sheet.occupied) {
    for (const n of sheet.occupied) if (n >= 1 && n <= total) flags[n - 1] = true;
  } else {
    for (let i = 0; i < Math.min(sheet.records, total); i++) flags[i] = true;
  }
  return flags;
}

export const fillPercent = (sheet: Pick<TmSheet, 'magazines' | 'records'>, magSize: number): number =>
  Math.round((sheet.records / (Math.max(1, sheet.magazines) * magSize)) * 100);

// What saving the form would change, one line each (empty = nothing).
export function sheetImpact(orig: TmSheet | null, zone: TmZone, v: TmValues, data: TmData): string[] {
  const label = tmClean(v.label);
  const prefix = v.shelf_prefix.trim().toUpperCase();
  const cap = (orig?.magazines ?? 1) * data.rules.magazine_size;
  if (!orig) {
    if (!label) return [];
    return [
      `สร้าง Shelf ${v.sheet_key || '…'} ในโซน ${v.zone_key || zone.key}`,
      `ชื่อย่อ ${prefix || '?'}: ช่อง ${prefix || '?'}1–${prefix || '?'}${data.rules.magazine_size} ใน Magazine แรก`,
      'ยังไม่มีรายการ เริ่มบันทึกบอร์ดได้ทันที',
    ];
  }
  const out: string[] = [];
  if (label !== tmClean(orig.label)) out.push(`ชื่อที่แสดง: ${orig.label} → ${label || '…'}`);
  if (prefix !== orig.prefix) {
    out.push(`ชื่อย่อ: ${orig.prefix} → ${prefix || '?'} (ช่อง ${orig.prefix}1–${orig.prefix}${cap} จะเป็น ${prefix || '?'}1–)`);
    if (orig.records) out.push(`รหัสชั้นวางของ ${orig.records} รายการจะเปลี่ยนตาม`);
  }
  if (v.dot_color !== orig.dot) out.push('สีแท็บและสีบน Rack เปลี่ยน');
  if (v.zone_key && v.zone_key !== zone.key) out.push(`ย้ายไปโซน ${v.zone_key}`);
  return out;
}

export function zoneImpact(orig: TmZone | null, v: TmValues): string[] {
  const label = tmClean(v.label);
  if (!orig) {
    return label ? [`สร้างโซน ${v.zone_key || '…'}`, 'ยังไม่มี Shelf เพิ่มได้หลังบันทึก'] : [];
  }
  const out: string[] = [];
  if (label !== tmClean(orig.label)) out.push(`ชื่อที่แสดง: ${orig.label} → ${label || '…'}`);
  if (tmClean(v.short_label) !== tmClean(orig.short_label)) out.push(`ชื่อย่อ: ${orig.short_label || '—'} → ${tmClean(v.short_label) || '—'}`);
  return out;
}

// ── palette ─────────────────────────────────────────────────────────────

export type Command = { id: string; label: string; hint: string; icon: string; words: string; reason: string | null; run: () => void };

export type CommandApi = {
  select: (s: Sel) => void;
  action: (action: string, key: string) => void;
  setLine: (l: DataLine) => void;
  openBackup: () => void;
  signOut: () => void;
};

const LINE_NAMES: Record<DataLine, string> = { aoi: 'AOI', spi: 'SPI', dummy: 'Dummy' };

export function buildCommands(data: TmData, line: DataLine, api: CommandApi): Command[] {
  const out: Command[] = [];
  const add = (id: string, label: string, hint: string, icon: string, words: string, run: () => void, reason: string | null = null) =>
    out.push({ id, label, hint, icon, words: `${label} ${words}`.toLowerCase(), reason, run });
  for (const z of data.zones) {
    add(`go-z-${z.key}`, `ไปที่โซน ${z.key}`, 'เลือก', 'layers', `go goto open ไป zone โซน ${z.label}`, () => api.select({ kind: 'zone', key: z.key }));
    add(`new-s-${z.key}`, `เพิ่ม Shelf ใน ${z.key}`, 'ใหม่', 'plus', `add new shelf เพิ่ม สร้าง ${z.label}`, () => api.select({ kind: 'newsheet', zone: z.key }), z.is_active ? null : 'โซนนี้ปิดใช้งานอยู่ เปิดใช้งานโซนก่อน / Enable the zone first');
    for (const s of z.sheets) {
      add(`go-s-${s.key}`, `ไปที่ Shelf ${s.key}`, `${s.prefix} · ${s.records}`, 'boxes', `go goto open ไป แก้ไข edit ${s.prefix} ${s.label}`, () => api.select({ kind: 'sheet', key: s.key }));
      const g = s.is_active ? s.guards.deactivate : s.guards.activate;
      add(`tg-s-${s.key}`, `${s.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'} Shelf ${s.key}`, g ?? (s.is_active ? 'disable' : 'enable'), 'power',
        `${s.is_active ? 'disable ปิด ปิดใช้งาน' : 'enable เปิด เปิดใช้งาน'} ${s.prefix}`, () => api.action(s.is_active ? 'sheet-disable' : 'sheet-enable', s.key), g);
      add(`rm-s-${s.key}`, `ลบ Shelf ${s.key}`, s.guards.delete ?? 'delete', 'trash', `delete remove ลบ ${s.prefix}`, () => api.action('sheet-delete', s.key), s.guards.delete);
    }
    const g = z.is_active ? z.guards.deactivate : z.guards.activate;
    add(`tg-z-${z.key}`, `${z.is_active ? 'ปิดใช้งาน' : 'เปิดใช้งาน'}โซน ${z.key}`, g ?? 'โซน', 'power', `${z.is_active ? 'disable ปิด' : 'enable เปิด'} zone โซน`, () => api.action(z.is_active ? 'zone-disable' : 'zone-enable', z.key), g);
    add(`rm-z-${z.key}`, `ลบโซน ${z.key}`, z.guards.delete ?? 'โซน', 'trash', 'delete zone ลบ โซน', () => api.action('zone-delete', z.key), z.guards.delete);
  }
  add('new-z', 'เพิ่มโซนใหม่', 'ใหม่', 'plus', 'add zone new เพิ่ม สร้าง โซน', () => api.select({ kind: 'newzone' }));
  for (const l of Object.keys(LINE_NAMES) as DataLine[]) {
    if (l !== line) add(`line-${l}`, `สลับเป็นชุดข้อมูล ${LINE_NAMES[l]}`, 'ชุดข้อมูล', 'grid', `switch line data ชุดข้อมูล ${LINE_NAMES[l]}`, () => api.setLine(l));
  }
  if (line === 'aoi') add('backup', 'เปิดตัวจัดการสำรอง/ย้อนข้อมูล', 'Backup', 'history', 'backup restore สำรอง ย้อน', api.openBackup);
  add('signout', 'ออกจากระบบ', 'Sign out', 'logout', 'sign out logout ออกจากระบบ', api.signOut);
  return out;
}

// Every word typed must appear somewhere in the command's label or keywords.
export function filterCommands(all: Command[], query: string, max = 40): Command[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = all.filter((c) => tokens.every((t) => c.words.includes(t)));
  // a word found in the command's own label outranks one found only in its keywords
  const inLabel = (c: Command) => tokens.every((t) => c.label.toLowerCase().includes(t));
  return [...hits.filter(inLabel), ...hits.filter((c) => !inLabel(c))].slice(0, max);
}
