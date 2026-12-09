// Zone & Shelf manager — data, copy and form rules, after AOI
// assets/js/components/topology-manager.js (TM_COPY, tmMsg, tmSuggest*,
// tmCheckField). Pure: no React. The server re-checks every rule; field rules
// and rule / error copy come from its answer (api/topology.php data.rules / copy).

export type TmGuards = { deactivate: string | null; activate: string | null; delete: string | null; move?: string | null };

export type TmSheet = {
  key: string;
  label: string;
  prefix: string;
  dot: string;
  sort_order: number;
  is_active: boolean;
  records: number;
  magazines: number;
  // shelf numbers that hold a board (api/topology.php topologyOccupiedShelves); absent = unknown
  occupied?: number[];
  guards: TmGuards;
};

export type TmZone = {
  key: string;
  label: string;
  short_label: string;
  sort_order: number;
  is_active: boolean;
  is_default: boolean;
  records: number;
  active_sheets: number;
  sheets: TmSheet[];
  guards: TmGuards;
};

export type TmRules = {
  key_pattern: string;
  prefix_pattern: string;
  label_max: number;
  short_max: number;
  order_max: number;
  reserved_sheet_keys: string[];
  magazine_size: number;
};

export type TmData = {
  zones: TmZone[];
  totals: { zones: number; sheets: number; records: number };
  default_zone: string;
  palette: { value: string; label: string }[];
  rules: TmRules;
  copy: Record<string, string>;
};

// UI copy (Thai / English) — verbatim from AOI TM_COPY, components/topology-manager.php
// (title, subtitle, close) and the form's inline hints (tmZoneFormHtml / tmSheetFormHtml)
export const TM_COPY = {
  title: 'จัดการโซนและ Shelf / Manage Zones & Shelves',
  subtitle: 'เพิ่ม แก้ไข หรือปิดใช้งานโซนและ Shelf · ข้อมูลบอร์ดเดิมไม่ถูกแก้ไข / Add, edit or disable zones and shelves · board records are never changed',
  closeWindow: 'ปิดหน้าต่าง / Close',
  loading: 'กำลังโหลดโซนและ Shelf... / Loading zones and shelves...',
  loadError: 'โหลดรายการโซนและ Shelf ไม่สำเร็จ / Could not load zones and shelves',
  loadErrorHint: 'เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองใหม่ / The server could not be reached. Check the network and retry.',
  authError: 'ต้องเข้าสู่ระบบผู้ดูแลก่อน / Administrator sign-in needed',
  retry: 'ลองโหลดใหม่ / Retry',
  signIn: 'เข้าสู่ระบบอีกครั้ง / Sign in again',
  close: 'ปิด / Close',
  cancel: 'ยกเลิก / Cancel',
  save: 'บันทึก / Save',
  saving: 'กำลังบันทึก / Saving...',
  back: 'กลับไปรายการ / Back to list',
  addZone: 'เพิ่มโซน / Add zone',
  addSheet: 'เพิ่ม Shelf ในโซนนี้ / Add shelf',
  addSheetOff: 'เพิ่ม Shelf ไม่ได้ เพราะโซนนี้ปิดใช้งานอยู่ เปิดใช้งานโซนก่อน / Cannot add a shelf: the zone is disabled. Enable it first.',
  noSheets: 'ยังไม่มี Shelf ในโซนนี้ / No shelves yet',
  noSheetsHint: 'ผู้ใช้จะเห็นข้อความ "ยังไม่มี Shelf ในระบบ" จนกว่าจะเพิ่ม Shelf แรก / Users see "No shelves configured" until the first shelf is added.',
  active: 'เปิดใช้งาน / Active',
  disabled: 'ปิดใช้งาน / Disabled',
  isDefault: 'โซนเริ่มต้น / Default',
  newZone: 'เพิ่มโซนใหม่ / Add zone',
  newSheet: 'เพิ่ม Shelf ใหม่ / Add shelf',
  editZone: (k: string) => `แก้ไขโซน ${k} / Edit zone ${k}`,
  editSheet: (k: string) => `แก้ไข Shelf ${k} / Edit shelf ${k}`,
  prefixEditHint: (n: number) =>
    `1–3 ตัว ขึ้นต้นด้วยตัวอักษรอังกฤษพิมพ์ใหญ่ ตามด้วยตัวอักษรหรือตัวเลขได้ ที่แสดงใน Rack map เช่น AXB → AXB1, AXB2 หรือ A2 → A21, A22${n ? ` · เปลี่ยนแล้วรหัสชั้นวางของ ${n} รายการจะเปลี่ยนตาม` : ''} / 1–3 characters, a capital letter first, shown on the rack map${n ? `; the shelf code of ${n} record(s) follows the change` : ''}`,
  shortHint: 'ไม่บังคับ ใช้ในปุ่มและข้อความสั้น เช่น "สลับไปโซน …" / Optional, used in buttons and short texts',
  zoneLabelHint: 'พิมพ์ชื่อโซน เช่น Line 1 หรือ โรงงาน 2',
  sheetLabelHint: 'พิมพ์ชื่อ Shelf เช่น CD200_Gen, CD250_Gen หรือ A150',
  sheetZoneHint: 'โซนที่ Shelf นี้สังกัดอยู่',
  shelfPreview: 'ตัวอย่าง Shelf / Shelf preview:',
  tabPreview: 'ตัวอย่างแท็บ / Tab preview:',
};

export type TmAsk = {
  title: string;
  mode: string;
  seg: string;
  ok: string;
  before: string;
  key: string;
  after: string;
  en: string;
  danger: 'disable' | 'delete';
};

// Confirm popups (TM_COPY.confirm) — disable / delete ask first
export const TM_CONFIRM = {
  sheetDisable: (k: string, n: number): TmAsk => ({
    title: 'ปิดใช้งาน Shelf / Disable Shelf', mode: 'DISABLE', seg: 'shelf → disable', ok: 'ปิดใช้งาน / Disable', danger: 'disable',
    before: 'ปิดใช้งาน Shelf ', key: k,
    after: ` หรือไม่? Shelf จะหายจากแท็บ และเพิ่มข้อมูลหรือ Magazine ใหม่ไม่ได้ ข้อมูลเดิม ${n} รายการยังอยู่ครบ ดู แก้ไข และส่งออกได้ เปิดใช้งานกลับได้ทุกเมื่อ`,
    en: `Disable shelf ${k}? It leaves the tabs and takes no new records or Magazines. Its ${n} record(s) stay intact and can still be viewed, edited and exported. You can enable it again at any time.`,
  }),
  sheetDelete: (k: string): TmAsk => ({
    title: 'ลบ Shelf ถาวร / Delete Shelf', mode: 'DELETE', seg: 'shelf → delete', ok: 'ลบถาวร / Delete', danger: 'delete',
    before: 'ลบ Shelf ', key: k, after: ' ถาวรหรือไม่? Shelf นี้ยังไม่มีข้อมูลบอร์ด การลบไม่สามารถย้อนกลับได้ (สร้างใหม่ด้วยรหัสเดิมได้)',
    en: `Delete shelf ${k} permanently? It has no board records. This cannot be undone (you can create it again with the same key).`,
  }),
  zoneDisable: (k: string, n: number): TmAsk => ({
    title: 'ปิดใช้งานโซน / Disable Zone', mode: 'DISABLE', seg: 'zone → disable', ok: 'ปิดใช้งาน / Disable', danger: 'disable',
    before: 'ปิดใช้งานโซน ', key: k,
    after: ` หรือไม่? โซนจะหายจากตัวเลือกโซนและเพิ่มข้อมูลใหม่ไม่ได้ ข้อมูลเดิม ${n} รายการยังอยู่ครบ และเปิดดูจากลิงก์เดิมได้ เปิดใช้งานกลับได้ทุกเมื่อ`,
    en: `Disable zone ${k}? It leaves the zone selector and takes no new records. Its ${n} record(s) stay intact and still open from existing links. You can enable it again at any time.`,
  }),
  zoneDelete: (k: string): TmAsk => ({
    title: 'ลบโซนถาวร / Delete Zone', mode: 'DELETE', seg: 'zone → delete', ok: 'ลบถาวร / Delete', danger: 'delete',
    before: 'ลบโซน ', key: k, after: ' ถาวรหรือไม่? โซนนี้ไม่มี Shelf และไม่มีข้อมูลบอร์ด การลบไม่สามารถย้อนกลับได้',
    en: `Delete zone ${k} permanently? It has no shelves and no board records. This cannot be undone.`,
  }),
};

export const tmCount = (n: number, th: string, en: string) => `${n} ${th} / ${n} ${en}`;

// Server copy with {placeholders} (includes/topology-manager.php topologyCopy())
export function tmMsg(data: TmData | null, code: string, params: Record<string, string | number> = {}): string {
  let text = data?.copy?.[code] ?? code;
  for (const [k, v] of Object.entries(params)) text = text.split(`{${k}}`).join(String(v));
  return text;
}

export const findZone = (data: TmData, key: string | null | undefined): TmZone | null =>
  data.zones.find((z) => z.key === key) ?? null;

export function findSheet(data: TmData, key: string): [TmSheet | null, TmZone | null] {
  for (const z of data.zones) {
    const s = z.sheets.find((x) => x.key === key);
    if (s) return [s, z];
  }
  return [null, null];
}

// Tab colours: the palette values are Tailwind classes stored on the server; the page
// draws them with the active theme's tokens (daisyUI colour variables), so light and
// dark themes recolour the dots too — no fixed colours.
const DOT_CSS: Record<string, string> = {
  lime: 'color-mix(in oklab, var(--color-success) 60%, var(--color-warning))',
  yellow: 'var(--color-warning)',
  emerald: 'var(--color-success)',
  amber: 'color-mix(in oklab, var(--color-warning) 65%, var(--color-error))',
  sky: 'var(--color-info)',
  blue: 'var(--color-primary)',
  violet: 'var(--color-secondary)',
  slate: 'color-mix(in oklab, var(--color-base-content) 50%, var(--color-base-100))',
};
// "bg-<hue>-<shade>" -> the theme colour of that hue (unknown hue = slate)
export const dotColor = (cls: string): string => DOT_CSS[cls.split('-')[1] ?? ''] ?? DOT_CSS.slate;

// ── auto-generation & suggestions (tmSuggest*) ──────────────────────────

export function suggestZoneKey(data: TmData, label: string): string {
  const existing = new Set(data.zones.map((z) => z.key.toLowerCase()));
  let clean = String(label || '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (/[A-Za-z]/.test(clean)) {
    clean = clean.slice(0, 26);
    if (!existing.has(clean.toLowerCase())) return clean;
    for (let i = 1; i <= 99; i++) {
      const cand = `${clean}_${i}`.slice(0, 30);
      if (!existing.has(cand.toLowerCase())) return cand;
    }
  }
  for (let i = 1; i <= 999; i++) {
    const cand = `Zone_${i}`;
    if (!existing.has(cand.toLowerCase())) return cand;
  }
  return `Zone_${Date.now().toString(36).slice(-4)}`;
}

export function suggestSheetKey(data: TmData, label: string): string {
  const existing = new Set<string>();
  for (const z of data.zones) for (const s of z.sheets) existing.add(s.key.toLowerCase());
  const reserved = new Set((data.rules.reserved_sheet_keys ?? ['ALL']).map((k) => k.toLowerCase()));
  const free = (k: string) => !existing.has(k.toLowerCase()) && !reserved.has(k.toLowerCase());
  let clean = String(label || '').trim().replace(/[^A-Za-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  if (/[A-Za-z]/.test(clean)) {
    clean = clean.slice(0, 26);
    if (free(clean)) return clean;
    for (let i = 1; i <= 99; i++) {
      const cand = `${clean}_${i}`.slice(0, 30);
      if (free(cand)) return cand;
    }
  }
  for (let i = 1; i <= 999; i++) {
    const cand = `Sheet_${i}`;
    if (free(cand)) return cand;
  }
  return `Sheet_${Date.now().toString(36).slice(-4)}`;
}

export function suggestShelfPrefix(label: string, pattern = '^[A-Z][A-Z0-9]{0,2}$'): string {
  const raw = String(label || '').trim();
  // the part before the first separator, when it is a valid prefix: A2_250 -> A2, B2 -> B2
  const head = raw.split(/[^A-Za-z0-9]/)[0].toUpperCase();
  if (head && new RegExp(pattern).test(head)) return head;
  // else the leading letters: CD300 -> CD, A150_Gen -> A
  const lead = raw.match(/^[A-Za-z]{1,3}/);
  if (lead) return lead[0].toUpperCase();
  const words = raw.toUpperCase().split(/[^A-Z0-9]+/).filter((w) => /^[A-Z]/.test(w));
  if (words.length >= 2) {
    const acronym = words.map((w) => w[0]).join('').slice(0, 3);
    if (acronym.length >= 1) return acronym;
  }
  const letters = raw.toUpperCase().replace(/[^A-Z]/g, '');
  if (letters.length > 0) return letters.slice(0, 2);
  return 'A';
}

// ── instant checks (the same rules and copy as the server; tmCheckField) ──

export const tmClean = (v: string) => String(v || '').replace(/[\u0000-\u001F\u007F]+/g, ' ').replace(/\s+/g, ' ').trim();
const tmLen = (v: string) => [...v].length;

export type TmFormKind = 'zone' | 'sheet';
export type TmValues = {
  label: string;
  short_label: string;
  zone_key: string;
  sheet_key: string;
  shelf_prefix: string;
  dot_color: string;
};

export function checkField(data: TmData, kind: TmFormKind, isNew: boolean, name: keyof TmValues, v: TmValues): string {
  const r = data.rules;
  if (name === 'zone_key' && kind === 'zone' && isNew) {
    const k = v.zone_key.trim();
    if (k === '') return tmMsg(data, 'zone_key_required');
    if (!new RegExp(r.key_pattern).test(k)) return tmMsg(data, 'key_format', { key: k });
    const taken = data.zones.find((z) => z.key.toLowerCase() === k.toLowerCase());
    if (taken) return tmMsg(data, 'zone_key_taken', { key: k, existing: taken.key });
  }
  if (name === 'zone_key' && kind === 'sheet' && v.zone_key === '') return tmMsg(data, 'zone_required');
  if (name === 'sheet_key' && isNew) {
    const k = v.sheet_key.trim();
    if (k === '') return tmMsg(data, 'sheet_key_required');
    if (!new RegExp(r.key_pattern).test(k)) return tmMsg(data, 'key_format', { key: k });
    if (r.reserved_sheet_keys.includes(k.toUpperCase())) return tmMsg(data, 'sheet_key_reserved', { key: k });
    for (const z of data.zones) {
      const s = z.sheets.find((x) => x.key.toLowerCase() === k.toLowerCase());
      if (s) return tmMsg(data, 'sheet_key_taken', { key: k, existing: s.key, zone: z.key });
    }
  }
  if (name === 'shelf_prefix') {
    const p = v.shelf_prefix.trim().toUpperCase();
    if (p === '') return tmMsg(data, 'prefix_required');
    if (!new RegExp(r.prefix_pattern).test(p)) return tmMsg(data, 'prefix_format', { prefix: p });
    // a prefix may be shared by several shelves (CD200_Gen, CD250_Gen, CD300)
  }
  if (name === 'label') {
    const l = tmClean(v.label);
    if (l === '') return tmMsg(data, 'label_required', { max: r.label_max });
    if (tmLen(l) > r.label_max) return tmMsg(data, 'label_too_long', { length: tmLen(l), max: r.label_max });
  }
  if (name === 'short_label') {
    const l = tmClean(v.short_label);
    if (tmLen(l) > r.short_max) return tmMsg(data, 'short_too_long', { length: tmLen(l), max: r.short_max });
  }
  if (name === 'dot_color' && !data.palette.some((p) => p.value === v.dot_color)) return tmMsg(data, 'dot_invalid');
  return '';
}

// Fields a submit checks and sends (tmSubmit `names`)
export const formFields = (kind: TmFormKind, isNew: boolean): (keyof TmValues)[] =>
  kind === 'zone'
    ? isNew
      ? ['label', 'zone_key', 'short_label']
      : ['label', 'short_label']
    : isNew
      ? ['zone_key', 'label', 'sheet_key', 'shelf_prefix', 'dot_color']
      : ['zone_key', 'label', 'shelf_prefix', 'dot_color'];
