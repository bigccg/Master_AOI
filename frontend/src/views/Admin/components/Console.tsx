// Administrator console — zones and shelves on one screen (replaces the list-then-form window on the
// Administrator page): the tree on the left, the Rack Map of the zone in view in the middle, the edit form
// on the right with what saving will change, and a Ctrl/⌘+K palette for every action.
// It talks to the same service as the Zone & Shelf window — api/topology.php through postTopology, the same
// TmForm (instant checks, server field errors, CSRF / sign-in handling) and the same confirm popups — so
// anything saved here shows up on the Master Board, SPI and Dummy pages exactly as before.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleAlert, Command as CommandIcon, Loader2, LogIn, Power, RotateCw, Save, Trash2 } from 'lucide-react';
import { openAdminLogin } from '@/aoi/adminLoginStore';
import type { DataLine } from '@/aoi/dataLine';
import type { WriteResult } from '@/aoi/types';
import { TmForm } from '@/views/MasterBoard/components/TopologyManager';
import TopologyConfirm from '@/views/MasterBoard/components/TopologyConfirm';
import { TM_COPY, findSheet, findZone, type TmValues } from '@/views/MasterBoard/hooks/topologyForm';
import { buildCommands, contextZone, selId, sheetImpact, validSel, zoneImpact, type Sel } from '../hooks/adminModel';
import { useTopologyAdmin } from '../hooks/useTopologyAdmin';
import CommandPalette from './CommandPalette';
import RackPane from './RackPane';
import ZoneTree from './ZoneTree';

type Props = {
  line: DataLine;
  onLine: (l: DataLine) => void;
  onBackup: () => void;
  onSignOut: () => void;
};

// a plain string, so Tailwind's scanner sees the whole arbitrary-value class
const GRID = 'grid gap-4 lg:grid-cols-[13rem_minmax(0,1fr)_21rem]';

const DISCARD = 'มีการแก้ไขที่ยังไม่บันทึก ทิ้งการแก้ไขนี้หรือไม่? / Discard unsaved changes?';

export default function Console({ line, onLine, onBackup, onSignOut }: Props) {
  const { data, phase, authMsg, busy, ask, answer, act, load, wrote, onAuth } = useTopologyAdmin(line);
  const [rawSel, setRawSel] = useState<Sel | null>(null);
  const [lastZone, setLastZone] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [preview, setPreview] = useState<TmValues | null>(null);
  const [palette, setPalette] = useState(false);

  const sel = data ? validSel(data, rawSel) : null;
  const zone = data ? contextZone(data, sel, lastZone) : null;
  const zoneKey = zone?.key ?? null;

  // keep "the zone in view" when the selection is cleared
  useEffect(() => {
    if (zoneKey) setLastZone(zoneKey);
  }, [zoneKey]);

  const select = useCallback(
    (next: Sel | null) => {
      if (dirty && selId(next) !== selId(sel) && !window.confirm(DISCARD)) return;
      setDirty(false);
      setPreview(null);
      setRawSel(next);
    },
    [dirty, sel],
  );

  // Ctrl/⌘+K, or "/" outside a field, opens the palette
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      const typing = !!t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
      const kbar = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k';
      const slash = e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing;
      if (kbar || slash) {
        e.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const commands = useMemo(
    () =>
      data
        ? buildCommands(data, line, {
            select,
            action: (a, k) => void act(a, k).then((ok) => ok && a.endsWith('delete') && setRawSel(null)),
            setLine: onLine,
            openBackup: onBackup,
            signOut: onSignOut,
          })
        : [],
    [data, line, select, act, onLine, onBackup, onSignOut],
  );

  if (phase === 'loading' && !data) {
    return (
      <p role="status" className="flex items-center justify-center gap-2 p-10 text-xs text-base-content/60">
        <Loader2 size={15} className="animate-spin" aria-hidden="true" />
        {TM_COPY.loading}
      </p>
    );
  }
  if (phase === 'error' || phase === 'auth' || !data || !zone) {
    const auth = phase === 'auth';
    return (
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-2 p-10 text-center">
        <CircleAlert size={22} className="text-error" aria-hidden="true" />
        <h2 className="text-sm font-bold">{auth ? TM_COPY.authError : TM_COPY.loadError}</h2>
        <p className="text-xs text-base-content/60">{auth ? authMsg : TM_COPY.loadErrorHint}</p>
        {auth ? (
          <button type="button" className="btn btn-sm gap-1.5 border-0 bg-success text-xs text-success-content hover:brightness-90" onClick={() => void openAdminLogin().then((ok) => ok && void load())}>
            <LogIn size={13} aria-hidden="true" />
            {TM_COPY.signIn}
          </button>
        ) : (
          <button type="button" className="btn btn-ghost btn-sm gap-1.5 text-xs" onClick={() => void load()}>
            <RotateCw size={13} aria-hidden="true" />
            {TM_COPY.retry}
          </button>
        )}
      </div>
    );
  }

  const [curSheet] = sel?.kind === 'sheet' ? findSheet(data, sel.key) : [null];
  const curZone = sel?.kind === 'zone' ? findZone(data, sel.key) : null;
  const impact = !preview || !sel
    ? []
    : sel.kind === 'sheet' || sel.kind === 'newsheet'
      ? sheetImpact(curSheet, zone, preview, data)
      : zoneImpact(curZone, preview);

  const formState = !sel ? null
    : sel.kind === 'sheet' ? { kind: 'sheet' as const, key: sel.key, zone: null }
    : sel.kind === 'newsheet' ? { kind: 'sheet' as const, key: null, zone: sel.zone }
    : sel.kind === 'zone' ? { kind: 'zone' as const, key: sel.key, zone: null }
    : { kind: 'zone' as const, key: null, zone: null };

  const saved = (res: WriteResult, key: string) => {
    wrote(res);
    setDirty(false);
    setPreview(null);
    setRawSel(formState?.kind === 'zone' ? { kind: 'zone', key } : { kind: 'sheet', key });
  };

  const target = curSheet ?? curZone;
  const isSheet = !!curSheet;
  const toggle = target && (target.is_active ? target.guards.deactivate : target.guards.activate);
  const del = target?.guards.delete ?? null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] text-base-content/60">
          {data.totals.zones} โซน · {data.totals.sheets} Shelf · {data.totals.records} รายการ
        </p>
        <button type="button" aria-haspopup="dialog" onClick={() => setPalette(true)} className="btn btn-ghost btn-sm gap-1.5 border border-base-300 text-xs">
          <CommandIcon size={13} aria-hidden="true" />
          คำสั่ง
          <kbd className="kbd kbd-xs">Ctrl K</kbd>
        </button>
      </div>

      <div aria-busy={busy} className={`${GRID} ${busy ? 'pointer-events-none opacity-70' : ''}`}>
        <aside className="rounded-2xl border border-base-300 bg-base-100/70 p-2 backdrop-blur lg:sticky lg:top-2 lg:self-start">
          <ZoneTree data={data} sel={sel} onPick={select} />
        </aside>

        <RackPane data={data} zone={zone} sel={sel} preview={preview} onPick={select} />

        <aside aria-label="แก้ไข / Edit" className="rounded-2xl border border-base-300 bg-base-100/70 p-4 backdrop-blur lg:sticky lg:top-2 lg:self-start">
          {formState ? (
            <>
              <TmForm
                key={`${formState.kind}:${formState.key ?? formState.zone ?? 'new'}`}
                data={data}
                form={formState}
                line={line}
                onBack={() => select(null)}
                onSaved={saved}
                onAuth={onAuth}
                onValues={(v, d) => {
                  setPreview(v);
                  setDirty(d);
                }}
              />
              {impact.length ? (
                <section aria-label="ผลกระทบ / Impact" className="mb-3 rounded-lg border border-base-300 bg-base-200/50 p-2.5">
                  <h3 className="mb-1 text-[11px] font-bold">สิ่งที่จะเปลี่ยนเมื่อบันทึก</h3>
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px] text-base-content/70">
                    {impact.map((t) => <li key={t}>{t}</li>)}
                  </ul>
                </section>
              ) : null}
              <div className="flex justify-end gap-2">
                <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => select(null)}>{TM_COPY.cancel}</button>
                <button id="tm-submit" type="submit" form="tm-form" disabled={busy} className="btn btn-sm gap-1.5 border-0 bg-success text-xs text-success-content hover:brightness-90">
                  <Save size={13} aria-hidden="true" />
                  {TM_COPY.save}
                </button>
              </div>
              {target ? (
                <section aria-label="พื้นที่อันตราย / Danger zone" className="mt-4 border-t border-base-300 pt-3">
                  <h3 className="mb-2 text-[11px] font-bold text-error">พื้นที่อันตราย / Danger zone</h3>
                  <div className="flex flex-col gap-1.5">
                    <button
                      type="button"
                      aria-disabled={toggle ? true : undefined}
                      title={toggle ?? undefined}
                      className="btn btn-ghost btn-sm justify-start gap-1.5 border border-base-300 text-xs aria-disabled:opacity-40"
                      onClick={() => !toggle && void act(`${isSheet ? 'sheet' : 'zone'}-${target.is_active ? 'disable' : 'enable'}`, target.key)}
                    >
                      <Power size={13} aria-hidden="true" />
                      {target.is_active ? 'ปิดใช้งาน / Disable' : 'เปิดใช้งาน / Enable'}
                    </button>
                    {toggle ? <p className="text-[11px] text-base-content/60">{toggle}</p> : null}
                    <button
                      type="button"
                      aria-disabled={del ? true : undefined}
                      title={del ?? undefined}
                      className="btn btn-ghost btn-sm justify-start gap-1.5 border border-error/30 text-xs text-error aria-disabled:opacity-40"
                      onClick={() => !del && void act(`${isSheet ? 'sheet' : 'zone'}-delete`, target.key).then((ok) => ok && setRawSel(null))}
                    >
                      <Trash2 size={13} aria-hidden="true" />
                      ลบถาวร / Delete
                    </button>
                    {del ? <p className="text-[11px] text-base-content/60">{del}</p> : null}
                  </div>
                </section>
              ) : null}
            </>
          ) : (
            <p className="py-8 text-center text-xs text-base-content/60">
              เลือกโซนหรือ Shelf ทางซ้ายหรือบน Rack เพื่อแก้ไข
              <br />
              หรือกด <kbd className="kbd kbd-xs">Ctrl K</kbd> เพื่อสั่งงาน
            </p>
          )}
        </aside>
      </div>

      {palette ? <CommandPalette commands={commands} onClose={() => setPalette(false)} /> : null}
      {ask ? <TopologyConfirm ask={ask.ask} onAnswer={answer} /> : null}
    </div>
  );
}
