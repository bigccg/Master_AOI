// Administrator console — the pure model: rack cells, impact lines, palette search.
import { expect, test } from 'vitest';
import topoFx from '@/test/fixtures/topology-manager.json';
import type { TmData, TmValues } from '@/views/MasterBoard/hooks/topologyForm';
import { buildCommands, cellFlags, contextZone, fillPercent, filterCommands, sheetImpact, validSel } from '../hooks/adminModel';

const data = topoFx.data as unknown as TmData;
const cd300 = data.zones[0].sheets[0];
const noop = () => {};
const api = { select: noop, action: noop, setLine: noop, openBackup: noop, signOut: noop };

test('cellFlags: real shelf numbers when sent, else the first `records` cells', () => {
  expect(cellFlags({ magazines: 1, records: 3, occupied: [2, 5] }, 50).flatMap((on, i) => (on ? [i + 1] : []))).toEqual([2, 5]);
  expect(cellFlags({ magazines: 1, records: 3 }, 50).filter(Boolean)).toHaveLength(3);
  expect(cellFlags({ magazines: 2, records: 0, occupied: [] }, 50)).toHaveLength(100);
  // a number past the last Magazine is ignored, never throws
  expect(cellFlags({ magazines: 1, records: 1, occupied: [999] }, 50).some(Boolean)).toBe(false);
});

test('fillPercent counts against the whole Magazine capacity', () => {
  expect(fillPercent({ magazines: 2, records: 50 }, 50)).toBe(50);
});

test('sheetImpact: nothing changed = nothing listed; prefix change names the records that follow', () => {
  const v: TmValues = { label: cd300.label, short_label: '', zone_key: 'General', sheet_key: cd300.key, shelf_prefix: cd300.prefix, dot_color: cd300.dot };
  expect(sheetImpact(cd300, data.zones[0], v, data)).toEqual([]);
  const out = sheetImpact(cd300, data.zones[0], { ...v, shelf_prefix: 'cx' }, data);
  expect(out[0]).toContain('ชื่อย่อ: CD → CX');
  expect(out).toContain(`รหัสชั้นวางของ ${cd300.records} รายการจะเปลี่ยนตาม`);
});

test('validSel drops a selection that no longer exists; contextZone falls back to the first zone', () => {
  expect(validSel(data, { kind: 'sheet', key: 'nope' })).toBeNull();
  expect(validSel(data, { kind: 'sheet', key: cd300.key })).not.toBeNull();
  expect(contextZone(data, null, 'nope')?.key).toBe(data.zones[0].key);
  expect(contextZone(data, { kind: 'sheet', key: cd300.key }, null)?.key).toBe('General');
});

test('palette: every typed word must match; a label hit outranks a keyword-only hit; forbidden commands carry the server reason', () => {
  const all = buildCommands(data, 'aoi', api);
  expect(filterCommands(all, 'ปิด CD300')[0].label).toBe('ปิดใช้งาน Shelf CD300');
  expect(filterCommands(all, 'zzz-nothing')).toEqual([]);
  const del = all.find((c) => c.id === 'rm-s-CD300')!;
  expect(del.reason).toBe(cd300.guards.delete);
  // the current line is not offered as a switch target; backup is AOI data only
  expect(all.some((c) => c.id === 'line-aoi')).toBe(false);
  expect(all.some((c) => c.id === 'backup')).toBe(true);
  expect(buildCommands(data, 'spi', api).some((c) => c.id === 'backup')).toBe(false);
});

// a shelf prefix is 1–3 characters, a letter first; digits allowed (A2 -> A21, A22 …)
test('suggestShelfPrefix: A2_250 -> A2, CD300 -> CD, A150_Gen -> A, no English letters -> A', async () => {
  const { suggestShelfPrefix, checkField } = await import('@/views/MasterBoard/hooks/topologyForm');
  expect(suggestShelfPrefix('A2_250')).toBe('A2');
  expect(suggestShelfPrefix('B2')).toBe('B2');
  expect(suggestShelfPrefix('CD300')).toBe('CD');
  expect(suggestShelfPrefix('A150_Gen')).toBe('A');
  expect(suggestShelfPrefix('ไทย')).toBe('A');
  const v = (shelf_prefix: string): TmValues => ({ label: 'x', short_label: '', zone_key: 'General', sheet_key: 'x', shelf_prefix, dot_color: '' });
  const ok = (p: string) => checkField(data, 'sheet', false, 'shelf_prefix', v(p)) === '';
  expect(data.rules.prefix_pattern).toBe('^[A-Z][A-Z0-9]{0,2}$'); // fixture mirrors the server
  expect([ok('A2'), ok('CD'), ok('A21'), ok('2A'), ok('AB12'), ok('')]).toEqual([true, true, true, false, false, false]);
});
