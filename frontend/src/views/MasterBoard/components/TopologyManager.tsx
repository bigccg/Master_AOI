// Zone & Shelf manager window (administrators), after AOI components/topology-manager.php +
// assets/js/components/topology-manager.js (list, forms, instant checks, confirm, auth errors).
// Opened by the app bar button / ?manage=1 (aoi/AoiShell.tsx -> adminModalsStore); mounted once
// in the shell overlay. Reads and writes the page's data line (?line=spi -> spi_* tables).
// After a save the bootstrap (zone selector, tabs) is refreshed and emitDataChanged() tells the
// page to reload its table and KPIs.
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowLeft, CircleAlert, Info, Layers, Loader2, LogIn, Network, Pencil, Plus, Power, RotateCw, Save, ToggleRight, Trash2, UserRound, X,
  type LucideIcon,
} from 'lucide-react';
import { closeAdminModal, openAdminModalNow, subscribeAdminModal } from '@/aoi/adminModalsStore';
import { AdminAuthError } from '@/aoi/api/client';
import { getTopologyManager, postTopology } from '@/aoi/api/endpoints';
import { useBootstrapState } from '@/aoi/BootstrapContext';
import { emitDataChanged } from '@/aoi/dataEvents';
import { useDataLine, type DataLine } from '@/aoi/dataLine';
import { openAdminLogin } from '@/aoi/adminLoginStore';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { WriteResult } from '@/aoi/types';
import {
  TM_CONFIRM, TM_COPY, checkField, dotColor, findSheet, findZone, formFields, suggestSheetKey, suggestShelfPrefix, suggestZoneKey,
  tmClean, tmCount, type TmAsk, type TmData, type TmFormKind, type TmValues,
} from '../hooks/topologyForm';
import TopologyConfirm from './TopologyConfirm';

type Phase = 'loading' | 'ready' | 'auth' | 'error';
type FormState = { kind: TmFormKind; key: string | null; zone: string | null };

export default function TopologyManager() {
  const open = useSyncExternalStore(subscribeAdminModal, openAdminModalNow, openAdminModalNow);
  return open === 'topology' ? <TopologyDialog /> : null;
}

// The same manager as a page section (the Administrator page): no overlay, no close button, any data line.
export function TopologyPanel({ line }: { line: DataLine }) {
  return <TopologyDialog embedded line={line} />;
}

const iconBtn =
  'inline-flex h-7 w-7 items-center justify-center rounded-md border border-base-300 bg-base-100 text-base-content/70 transition hover:bg-base-200 aria-disabled:opacity-40 aria-disabled:cursor-not-allowed cursor-pointer';

function IconBtn({ icon: Icon, label, reason, danger, onReason, onClick }: {
  icon: LucideIcon; label: string; reason: string | null; danger?: boolean; onReason: (r: string) => void; onClick: () => void;
}) {
  const id = useId();
  return (
    <>
      <button
        type="button"
        aria-label={label}
        title={reason || label}
        aria-disabled={reason ? true : undefined}
        aria-describedby={reason ? id : undefined}
        onClick={() => (reason ? onReason(reason) : onClick())}
        className={`${iconBtn}${danger ? ' hover:!bg-error/10 hover:!text-error' : ''}`}
      >
        <Icon size={13} aria-hidden="true" />
      </button>
      {reason ? <span id={id} className="sr-only">{reason}</span> : null}
    </>
  );
}

function TopologyDialog({ embedded = false, line: lineProp }: { embedded?: boolean; line?: DataLine }) {
  const ctxLine = useDataLine();
  const line = lineProp ?? ctxLine;
  const { refresh } = useBootstrapState();
  const [data, setData] = useState<TmData | null>(null);
  const [phase, setPhase] = useState<Phase>('loading');
  const [authMsg, setAuthMsg] = useState('');
  const [form, setForm] = useState<FormState | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState('');
  const [ask, setAsk] = useState<{ ask: TmAsk; resolve: (ok: boolean) => void } | null>(null);
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const seq = useRef(0);

  // give focus back to what opened the window
  useEffect(() => {
    if (embedded) return;
    const opener = document.activeElement as HTMLElement | null;
    return () => opener?.focus?.({ preventScroll: true });
  }, [embedded]);

  const load = useCallback(async () => {
    const mine = ++seq.current;
    setPhase('loading');
    setForm(null);
    try {
      const res = await getTopologyManager(line);
      if (mine !== seq.current) return;
      if (!res.success) throw new Error('load');
      setData(res.data as TmData);
      setPhase('ready');
    } catch (err) {
      if (mine !== seq.current) return;
      if (err instanceof AdminAuthError) {
        setAuthMsg(err.message);
        setPhase('auth');
      } else {
        console.error(err);
        setPhase('error');
      }
    }
  }, [line]);

  useEffect(() => {
    void load();
  }, [load]);

  const announce = (text: string) => {
    setLive('');
    setTimeout(() => setLive(text), 30);
  };
  const showNotice = (text: string) => {
    setNotice(text);
    announce(text);
  };

  const onAuth = (msg: string) => {
    setAuthMsg(msg);
    setPhase('auth');
  };

  // after a successful write: new manager data, toast; the page behind catches up
  const wrote = (res: WriteResult) => {
    setData(res.data as TmData);
    showFlash('ok', String(res.message ?? ''));
    announce(String(res.message ?? ''));
    void (async () => {
      try {
        await refresh();
      } catch (err) {
        console.error('Topology: bootstrap refresh failed:', err);
      }
      emitDataChanged();
    })();
  };

  const confirmAsk = (a: TmAsk) => new Promise<boolean>((resolve) => setAsk({ ask: a, resolve }));
  const answer = (ok: boolean) => {
    ask?.resolve(ok);
    setAsk(null);
  };

  const rowAction = async (action: string, key: string) => {
    if (!data || busy) return;
    const [sheet, sheetZone] = action.startsWith('sheet') ? findSheet(data, key) : [null, null];
    const zone = action.startsWith('zone') ? findZone(data, key) : sheetZone;
    if (!zone) return;
    let payload: Record<string, unknown>;
    let name: string;
    let want: TmAsk | null = null;
    switch (action) {
      case 'zone-disable': name = 'zone_update'; payload = { zone_key: key, is_active: 0 }; want = TM_CONFIRM.zoneDisable(key, zone.records); break;
      case 'zone-enable': name = 'zone_update'; payload = { zone_key: key, is_active: 1 }; break;
      case 'zone-delete': name = 'zone_delete'; payload = { zone_key: key }; want = TM_CONFIRM.zoneDelete(key); break;
      case 'sheet-disable': name = 'sheet_update'; payload = { sheet_key: key, is_active: 0 }; want = TM_CONFIRM.sheetDisable(key, sheet?.records ?? 0); break;
      case 'sheet-enable': name = 'sheet_update'; payload = { sheet_key: key, is_active: 1 }; break;
      case 'sheet-delete': name = 'sheet_delete'; payload = { sheet_key: key }; want = TM_CONFIRM.sheetDelete(key); break;
      default: return;
    }
    if (want && !(await confirmAsk(want))) return;
    setBusy(true);
    try {
      const res = await postTopology(name, payload, line);
      if (res.success) {
        wrote(res);
        setNotice('');
        setFocusKey(action.endsWith('delete') ? null : key);
      } else {
        const errs = res.errors?.length ? res.errors : [MSG.networkError];
        showNotice(errs.join(' '));
        showFlash('err', errs[0]);
      }
    } catch (err) {
      if (err instanceof AdminAuthError) onAuth(err.message);
      else {
        console.error(err);
        showNotice(MSG.networkError);
      }
    } finally {
      setBusy(false);
    }
  };

  const backToList = (key: string | null = null) => {
    setForm(null);
    setNotice('');
    setFocusKey(key);
  };

  // focus the row / button the list should land on
  useEffect(() => {
    if (phase !== 'ready' || form) return;
    const t = setTimeout(() => {
      const body = bodyRef.current;
      if (!body) return;
      const rows = [...body.querySelectorAll<HTMLElement>('[data-tm-row]')];
      rows.forEach((r) => (r.tabIndex = -1));
      const target = focusKey ? rows.find((r) => r.dataset.key === focusKey) : null;
      if (target) {
        target.tabIndex = 0;
        target.focus({ preventScroll: false });
      } else {
        if (rows[0]) rows[0].tabIndex = 0;
        if (!body.contains(document.activeElement)) body.querySelector<HTMLElement>('[data-tm-add-zone]')?.focus({ preventScroll: true });
      }
    }, 60);
    return () => clearTimeout(t);
  }, [phase, form, focusKey, data]);

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      if (form && phase === 'ready') backToList(form.key);
      else if (!embedded) closeAdminModal();
      return;
    }
    // arrows move between rows (roving tabindex), Home / End jump, Enter on a row edits it
    const row = (e.target as HTMLElement).closest?.('[data-tm-row]') as HTMLElement | null;
    if (!row || form || !bodyRef.current) return;
    const rows = [...bodyRef.current.querySelectorAll<HTMLElement>('[data-tm-row]')];
    const idx = rows.indexOf(row);
    let next = -1;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') next = Math.min(rows.length - 1, idx + 1);
    else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') next = Math.max(0, idx - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = rows.length - 1;
    else if ((e.key === 'Enter' || e.key === ' ') && e.target === row) {
      e.preventDefault();
      setNotice('');
      setForm({ kind: row.dataset.kind as TmFormKind, key: row.dataset.key ?? null, zone: null });
      return;
    }
    if (next < 0) return;
    e.preventDefault();
    rows.forEach((r) => (r.tabIndex = -1));
    rows[next].tabIndex = 0;
    rows[next].focus();
  };

  const inForm = phase === 'ready' && !!form;
  const modeText = inForm ? (form.key ? 'EDIT' : 'NEW') : 'ADMIN';
  const info = inForm ? `${form.kind} → ${form.key || 'new'}` : data && phase === 'ready' ? `${data.totals.zones} zones · ${data.totals.sheets} sheets` : '…';

  return (
    <>
      <div
        className={embedded ? 'w-full' : 'gm-overlay no-print fixed inset-0 z-[1200] flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm'}
        role="presentation"
        onMouseDown={(e) => {
          if (!embedded && e.target === e.currentTarget && !busy) closeAdminModal();
        }}
      >
        <div
          id="tm-window"
          className={
            embedded
              ? 'flex w-full flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-sm'
              : 'gm-window flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl'
          }
          role={embedded ? 'region' : 'dialog'}
          aria-modal={embedded ? undefined : true}
          aria-labelledby="tm-title"
          aria-describedby="tm-subtitle"
          onKeyDown={onKeyDown}
        >
          <header className="flex items-start gap-3 border-b border-base-200 px-5 py-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
              <Network size={18} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <h3 id="tm-title" className="text-base font-bold tracking-tight text-base-content">{TM_COPY.title}</h3>
              <p id="tm-subtitle" className="text-xs text-base-content/60">{TM_COPY.subtitle}</p>
            </div>
            {embedded ? null : (
              <button type="button" aria-label={TM_COPY.closeWindow} onClick={() => closeAdminModal()} className="btn btn-ghost btn-sm btn-square">
                <X size={16} aria-hidden="true" />
              </button>
            )}
          </header>

          <div ref={bodyRef} aria-busy={phase === 'loading' || busy} className={`min-h-0 flex-1 overflow-y-auto px-5 py-4${busy ? ' pointer-events-none opacity-60' : ''}`}>
            {phase === 'loading' ? (
              <State kind="loading" title={TM_COPY.loading} />
            ) : phase === 'error' ? (
              <State kind="error" title={TM_COPY.loadError} text={TM_COPY.loadErrorHint}>
                <button type="button" className="btn btn-ghost btn-sm gap-1.5 text-xs" onClick={() => void load()}>
                  <RotateCw size={13} aria-hidden="true" />
                  {TM_COPY.retry}
                </button>
              </State>
            ) : phase === 'auth' ? (
              <State kind="error" title={TM_COPY.authError} text={authMsg}>
                <button
                  type="button"
                  className="btn btn-sm gap-1.5 border-0 bg-success text-xs text-success-content hover:brightness-90"
                  onClick={() => void openAdminLogin().then((ok) => {
                    if (ok) void load();
                  })}
                >
                  <LogIn size={13} aria-hidden="true" />
                  {TM_COPY.signIn}
                </button>
              </State>
            ) : data && form ? (
              <TmForm
                key={`${form.kind}:${form.key ?? form.zone ?? 'new'}`}
                data={data}
                form={form}
                line={line}
                onBack={() => backToList(form.key)}
                onSaved={(res, key) => {
                  wrote(res);
                  backToList(key);
                }}
                onAuth={onAuth}
              />
            ) : data ? (
              <TmList
                data={data}
                notice={notice}
                onReason={showNotice}
                onAddZone={() => { setNotice(''); setForm({ kind: 'zone', key: null, zone: null }); }}
                onEditZone={(k) => { setNotice(''); setForm({ kind: 'zone', key: k, zone: null }); }}
                onAddSheet={(zk) => { setNotice(''); setForm({ kind: 'sheet', key: null, zone: zk }); }}
                onEditSheet={(k) => { setNotice(''); setForm({ kind: 'sheet', key: k, zone: null }); }}
                onAction={(a, k) => void rowAction(a, k)}
              />
            ) : null}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-base-200 px-5 py-2.5">
            {inForm ? (
              <>
                <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => backToList(form.key)}>{TM_COPY.cancel}</button>
                <FormSubmitSlot />
              </>
            ) : embedded ? null : (
              <button type="button" className="btn btn-ghost btn-sm text-xs" onClick={() => closeAdminModal()}>{TM_COPY.close}</button>
            )}
          </div>

          <footer className="flex items-center justify-between gap-2 border-t border-base-200 px-4 py-1.5 text-[10px] text-base-content/50">
            <span className="inline-flex items-center gap-1 font-semibold">
              <UserRound size={9} aria-hidden="true" />
              <span>{modeText}</span>
            </span>
            <b className="hidden sm:inline">{info}</b>
            <span className="space-x-2">
              <span><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd><kbd>←</kbd> move</span>
              <span><kbd>Enter</kbd> edit</span>
              <span><kbd>Esc</kbd> back</span>
            </span>
          </footer>
          <p className="sr-only" aria-live="polite">{live}</p>
        </div>
      </div>
      {ask ? <TopologyConfirm ask={ask.ask} onAnswer={answer} /> : null}
    </>
  );
}

// The Save button lives in the window footer but submits the form body (form="tm-form").
function FormSubmitSlot() {
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    const on = (e: Event) => setSaving((e as CustomEvent<boolean>).detail);
    window.addEventListener('tm-saving', on);
    return () => window.removeEventListener('tm-saving', on);
  }, []);
  return (
    <button
      type="submit"
      form="tm-form"
      id="tm-submit"
      disabled={saving}
      className="btn btn-sm gap-1.5 border-0 bg-success text-xs font-semibold text-success-content hover:brightness-90"
    >
      {saving ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : <Save size={13} aria-hidden="true" />}
      <span>{saving ? TM_COPY.saving : TM_COPY.save}</span>
      <kbd>Enter ↵</kbd>
    </button>
  );
}

function State({ kind, title, text, children }: { kind: 'loading' | 'error'; title: string; text?: string; children?: React.ReactNode }) {
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className="flex flex-col items-center gap-2 py-10 text-center text-sm">
      {kind === 'loading' ? <Loader2 size={20} className="animate-spin text-success" aria-hidden="true" /> : <CircleAlert size={20} className="text-error" aria-hidden="true" />}
      <b>{title}</b>
      {text ? <span className="max-w-md text-xs text-base-content/60">{text}</span> : null}
      {children}
    </div>
  );
}

// ── list ───────────────────────────────────────────────────────────────

type ListProps = {
  data: TmData;
  notice: string;
  onReason: (r: string) => void;
  onAddZone: () => void;
  onEditZone: (key: string) => void;
  onAddSheet: (zone: string) => void;
  onEditSheet: (key: string) => void;
  onAction: (action: string, key: string) => void;
};

function Chip({ kind, text }: { kind: 'default' | 'on' | 'off'; text: string }) {
  const cls = kind === 'on' ? 'bg-success/10 text-success border-success/30' : kind === 'off' ? 'bg-base-200 text-base-content/60 border-base-300' : 'bg-info/10 text-info border-info/30';
  return <span className={`ml-1.5 rounded border px-1.5 py-0.5 text-[10px] font-medium ${cls}`}>{text}</span>;
}

function TmList({ data: d, notice, onReason, onAddZone, onEditZone, onAddSheet, onEditSheet, onAction }: ListProps) {
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-xs font-medium text-base-content/70">
          {`${d.totals.zones} โซน · ${d.totals.sheets} Shelf · ${d.totals.records} รายการ / ${d.totals.zones} zones · ${d.totals.sheets} shelves · ${d.totals.records} records`}
        </p>
        <button type="button" data-tm-add-zone className="btn btn-ghost btn-sm gap-1.5 border border-base-300 text-xs" onClick={onAddZone}>
          <Plus size={13} aria-hidden="true" />
          {TM_COPY.addZone}
        </button>
      </div>
      <div role="status" hidden={!notice} className="mb-3 flex items-start gap-2 rounded-lg border border-info/30 bg-info/10 p-2.5 text-xs text-info">
        <Info size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span>{notice}</span>
      </div>
      <ul className="space-y-3" aria-label="โซนและ Shelf / Zones and shelves">
        {d.zones.map((z) => (
          <li key={z.key} className={`rounded-xl border border-base-300 ${z.is_active ? '' : 'bg-base-200/40'}`}>
            <div
              data-tm-row
              data-kind="zone"
              data-key={z.key}
              tabIndex={-1}
              role="group"
              aria-label={`โซน ${z.label} (${z.key}) · ${z.sheets.length} Shelf · ${z.records} รายการ · ${z.is_active ? TM_COPY.active : TM_COPY.disabled}`}
              className="flex items-center gap-3 rounded-t-xl px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-base-200 text-base-content/60" aria-hidden="true">
                <Layers size={15} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">
                  <span className="tm-label">{z.label}</span>
                  {z.is_default ? <Chip kind="default" text={TM_COPY.isDefault} /> : null}
                  <Chip kind={z.is_active ? 'on' : 'off'} text={z.is_active ? TM_COPY.active : TM_COPY.disabled} />
                </p>
                <p className="text-[11px] text-base-content/60">
                  <code>{z.key}</code>
                  {` · ${tmCount(z.sheets.length, 'Shelf', 'shelves')} · ${tmCount(z.records, 'รายการ', 'records')} · ลำดับ / order ${z.sort_order}`}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  title={z.is_active ? TM_COPY.addSheet : TM_COPY.addSheetOff}
                  aria-disabled={z.is_active ? undefined : true}
                  onClick={() => (z.is_active ? onAddSheet(z.key) : onReason(TM_COPY.addSheetOff))}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-base-300 bg-base-100 px-2 text-[11px] hover:bg-base-200 aria-disabled:opacity-40 aria-disabled:cursor-not-allowed cursor-pointer"
                >
                  <Plus size={12} aria-hidden="true" />
                  <span>{TM_COPY.addSheet}</span>
                </button>
                <IconBtn icon={Pencil} label={`แก้ไขโซน ${z.key} / Edit zone ${z.key}`} reason={null} onReason={onReason} onClick={() => onEditZone(z.key)} />
                {z.is_active ? (
                  <IconBtn icon={Power} label={`ปิดใช้งานโซน ${z.key} / Disable zone ${z.key}`} reason={z.guards.deactivate} onReason={onReason} onClick={() => onAction('zone-disable', z.key)} />
                ) : (
                  <IconBtn icon={ToggleRight} label={`เปิดใช้งานโซน ${z.key} / Enable zone ${z.key}`} reason={z.guards.activate} onReason={onReason} onClick={() => onAction('zone-enable', z.key)} />
                )}
                <IconBtn icon={Trash2} danger label={`ลบโซน ${z.key} / Delete zone ${z.key}`} reason={z.guards.delete} onReason={onReason} onClick={() => onAction('zone-delete', z.key)} />
              </div>
            </div>
            <ul className="border-t border-base-200 px-3 py-1" aria-label={`Shelf ในโซน ${z.key} / Shelves in ${z.key}`}>
              {z.sheets.length === 0 ? (
                <li className="py-2 text-xs text-base-content/60">
                  <b className="mr-1.5">{TM_COPY.noSheets}</b>
                  {TM_COPY.noSheetsHint}
                </li>
              ) : (
                z.sheets.map((s) => (
                  <li key={s.key}>
                    <div
                      data-tm-row
                      data-kind="sheet"
                      data-key={s.key}
                      tabIndex={-1}
                      role="group"
                      aria-label={`Shelf ${s.label} (${s.key}) · ${s.records} รายการ · ${s.is_active ? TM_COPY.active : TM_COPY.disabled}`}
                      className={`flex items-center gap-3 rounded-md px-1 py-1.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500${s.is_active ? '' : ' opacity-60'}`}
                    >
                      <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: dotColor(s.dot) }} aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[13px] font-medium">
                          <span className="tm-label">{s.label}</span>
                          {s.is_active ? null : <Chip kind="off" text={TM_COPY.disabled} />}
                        </p>
                        <p className="text-[11px] text-base-content/60">
                          <code>{s.key}</code>
                          {' · Shelf '}
                          <b>{s.prefix}</b>
                          {`1… · ${tmCount(s.records, 'รายการ', 'records')} · ${s.magazines} Mag`}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <IconBtn icon={Pencil} label={`แก้ไข Shelf ${s.key} / Edit shelf ${s.key}`} reason={null} onReason={onReason} onClick={() => onEditSheet(s.key)} />
                        {s.is_active ? (
                          <IconBtn icon={Power} label={`ปิดใช้งาน Shelf ${s.key} / Disable shelf ${s.key}`} reason={s.guards.deactivate} onReason={onReason} onClick={() => onAction('sheet-disable', s.key)} />
                        ) : (
                          <IconBtn icon={ToggleRight} label={`เปิดใช้งาน Shelf ${s.key} / Enable shelf ${s.key}`} reason={s.guards.activate} onReason={onReason} onClick={() => onAction('sheet-enable', s.key)} />
                        )}
                        <IconBtn icon={Trash2} danger label={`ลบ Shelf ${s.key} / Delete shelf ${s.key}`} reason={s.guards.delete} onReason={onReason} onClick={() => onAction('sheet-delete', s.key)} />
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── forms ──────────────────────────────────────────────────────────────

export type FormProps = {
  data: TmData;
  // every change of the fields (the Administrator console redraws the rack from it)
  onValues?: (v: TmValues, dirty: boolean) => void;
  form: FormState;
  line: ReturnType<typeof useDataLine>;
  onBack: () => void;
  onSaved: (res: WriteResult, key: string) => void;
  onAuth: (message: string) => void;
};

function Field({ k, id, label, en, required, error, hint, children, badge }: {
  k: string; id: string; label: string; en: string; required?: boolean; error?: string; hint: string; children: React.ReactNode; badge?: string;
}) {
  return (
    <div className="mb-3">
      <label htmlFor={id} className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-base-content/80">
        <span className="rounded bg-base-200 px-1 font-mono text-[10px] text-base-content/50">{k}</span>
        <span>
          {label} <span className="font-normal text-base-content/50">({en})</span>
          {required ? <span className="text-error"> *</span> : null}
        </span>
        {badge ? <span className="ml-1 rounded border border-success/30 bg-success/10 px-1.5 py-0.5 text-[10px] font-normal text-success">{badge}</span> : null}
      </label>
      {children}
      <p id={`${id}-hint`} className="mt-1 text-[11px] text-base-content/50">{hint}</p>
      {error ? <p id={`${id}-err`} className="mt-1 text-[11px] font-semibold text-error">{error}</p> : null}
    </div>
  );
}

export function TmForm({ data, form, line, onBack, onSaved, onAuth, onValues }: FormProps) {
  const { kind } = form;
  const isNew = !form.key;
  const [sheet, sheetZone] = kind === 'sheet' ? (form.key ? findSheet(data, form.key) : [null, findZone(data, form.zone) ?? data.zones[0]]) : [null, null];
  const zone = kind === 'zone' && form.key ? findZone(data, form.key) : null;
  const moveWhy = sheet?.guards.move ?? null;

  const initial = (): TmValues => {
    if (kind === 'zone') {
      return { label: zone?.label ?? '', short_label: zone?.short_label ?? '', zone_key: isNew ? suggestZoneKey(data, '') : (zone?.key ?? ''), sheet_key: '', shelf_prefix: '', dot_color: '' };
    }
    const z = sheetZone!;
    const used = new Set(z.sheets.map((x) => x.dot));
    return {
      label: sheet?.label ?? '',
      short_label: '',
      zone_key: z.key,
      sheet_key: isNew ? suggestSheetKey(data, '') : (sheet?.key ?? ''),
      shelf_prefix: isNew ? suggestShelfPrefix('') : (sheet?.prefix ?? ''),
      dot_color: sheet?.dot ?? (data.palette.find((p) => !used.has(p.value)) ?? data.palette[0]).value,
    };
  };
  const [values, setValues] = useState<TmValues>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof TmValues, string>>>({});
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const autoPrefix = useRef(true);
  const first = useRef(values);
  useEffect(() => {
    onValues?.(values, (Object.keys(values) as (keyof TmValues)[]).some((k) => values[k] !== first.current[k]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values]);

  useEffect(() => {
    const t = setTimeout(() => {
      const el = (isNew && document.getElementById('tm-f-label')) || document.querySelector<HTMLElement>('#tm-form input:not([readonly]):not([type="radio"]), #tm-form select:not([disabled])');
      el?.focus({ preventScroll: true });
    }, 60);
    return () => clearTimeout(t);
  }, [isNew]);

  const change = (name: keyof TmValues, value: string) => {
    const next: TmValues = { ...values, [name]: value };
    if (name === 'label' && isNew) {
      if (kind === 'zone') next.zone_key = suggestZoneKey(data, value);
      else {
        next.sheet_key = suggestSheetKey(data, value);
        if (autoPrefix.current) next.shelf_prefix = suggestShelfPrefix(value);
      }
    }
    if (name === 'shelf_prefix') autoPrefix.current = value.trim() === '';
    setValues(next);
    setErrors((e) => ({ ...e, [name]: checkField(data, kind, isNew, name, next) }));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    let v = values;
    if (isNew) {
      if (kind === 'zone') {
        if (!v.zone_key.trim() && v.label.trim()) v = { ...v, zone_key: suggestZoneKey(data, v.label) };
      } else {
        if (!v.sheet_key.trim() && v.label.trim()) v = { ...v, sheet_key: suggestSheetKey(data, v.label) };
        if (!v.shelf_prefix.trim()) v = { ...v, shelf_prefix: suggestShelfPrefix(v.label) };
      }
      setValues(v);
    }
    const names = formFields(kind, isNew);
    const found: Partial<Record<keyof TmValues, string>> = {};
    let firstBad: keyof TmValues | null = null;
    for (const n of names) {
      const msg = checkField(data, kind, isNew, n, v);
      found[n] = msg;
      if (msg && !firstBad) firstBad = n;
    }
    setErrors(found);
    setFormErrors([]);
    if (firstBad) {
      const el = document.getElementById(`tm-f-${firstBad}`);
      (el && (el as HTMLInputElement).type !== 'hidden' ? el : document.getElementById('tm-f-label'))?.focus();
      return;
    }

    const payload: Record<string, unknown> = {};
    for (const n of names) {
      if (n === 'zone_key' && kind === 'sheet' && moveWhy) continue; // disabled select is not sent
      payload[n] = n === 'shelf_prefix' ? v.shelf_prefix.trim().toUpperCase() : v[n];
    }
    if (!isNew) payload[kind === 'zone' ? 'zone_key' : 'sheet_key'] = form.key;
    const key = form.key || String((kind === 'zone' ? payload.zone_key : payload.sheet_key) ?? '').trim();

    setBusy(true);
    window.dispatchEvent(new CustomEvent('tm-saving', { detail: true }));
    try {
      const res = await postTopology(`${kind}_${isNew ? 'create' : 'update'}`, payload, line);
      if (res.success) {
        onSaved(res, key);
        return;
      }
      // field errors next to their field; anything else (state rules, network) in the box above the form
      const fe = (res.field_errors ?? {}) as Record<string, string>;
      const slots: string[] = kind === 'zone' ? ['label', 'short_label'] : ['zone_key', 'label', 'shelf_prefix', 'dot_color'];
      const inlineEntries = Object.entries(fe).filter(([n]) => slots.includes(n));
      setErrors((prev) => ({ ...prev, ...Object.fromEntries(inlineEntries) }));
      const inline = new Set(inlineEntries.map(([, m]) => m));
      const rest = (res.errors ?? []).filter((m) => !inline.has(m));
      setFormErrors(rest.length || inline.size ? rest : [MSG.networkError]);
      const bad = inlineEntries[0]?.[0];
      document.getElementById(bad ? `tm-f-${bad}` : 'tm-submit')?.focus();
    } catch (err) {
      if (err instanceof AdminAuthError) onAuth(err.message);
      else {
        console.error(err);
        setFormErrors([MSG.networkError]);
      }
    } finally {
      setBusy(false);
      window.dispatchEvent(new CustomEvent('tm-saving', { detail: false }));
    }
  };

  const inputCls = 'input input-sm w-full text-xs';
  const prefix = values.shelf_prefix.trim().toUpperCase();
  const prefixOk = new RegExp(data.rules.prefix_pattern).test(prefix);
  const invalid = (n: keyof TmValues) => (errors[n] ? 'true' : 'false');

  return (
    <form id="tm-form" noValidate onSubmit={submit} aria-labelledby="tm-form-title">
      <div className="mb-3 flex items-center gap-3">
        <button type="button" className="inline-flex items-center gap-1 text-xs text-base-content/60 hover:text-base-content" onClick={onBack}>
          <ArrowLeft size={13} aria-hidden="true" />
          {TM_COPY.back}
        </button>
        <h4 id="tm-form-title" className="text-sm font-bold">
          {kind === 'zone' ? (isNew ? TM_COPY.newZone : TM_COPY.editZone(form.key!)) : isNew ? TM_COPY.newSheet : TM_COPY.editSheet(form.key!)}
        </h4>
      </div>
      {formErrors.length ? (
        <div role="alert" className="mb-3 space-y-1 rounded-lg border border-error/30 bg-error/10 p-2.5 text-xs text-error">
          {formErrors.map((m) => (
            <div key={m} className="flex items-start gap-1.5">
              <CircleAlert size={13} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>{m}</span>
            </div>
          ))}
        </div>
      ) : null}

      {kind === 'sheet' ? (
        <Field k="01" id="tm-f-zone_key" label="โซนที่สังกัด" en="Zone" required error={errors.zone_key} hint={moveWhy || TM_COPY.sheetZoneHint}>
          <select
            id="tm-f-zone_key"
            name="zone_key"
            className="select select-sm w-full text-xs"
            value={values.zone_key}
            disabled={!!moveWhy}
            aria-disabled={moveWhy ? true : undefined}
            aria-invalid={invalid('zone_key')}
            onChange={(e) => change('zone_key', e.target.value)}
          >
            {data.zones
              .filter((z) => z.is_active || z.key === sheetZone!.key)
              .map((z) => (
                <option key={z.key} value={z.key} disabled={!z.is_active}>
                  {`${z.label} (${z.key})${z.is_active ? '' : ' · ' + TM_COPY.disabled}`}
                </option>
              ))}
          </select>
        </Field>
      ) : null}

      <Field
        k={kind === 'sheet' ? '02' : '01'}
        id="tm-f-label"
        label={kind === 'zone' ? 'ชื่อโซนที่แสดง' : 'ชื่อ Shelf ที่แสดง'}
        en={kind === 'zone' ? 'Zone name' : 'Shelf name'}
        required
        error={errors.label}
        hint={kind === 'zone' ? TM_COPY.zoneLabelHint : TM_COPY.sheetLabelHint}
      >
        <input id="tm-f-label" name="label" type="text" className={inputCls} value={values.label} maxLength={data.rules.label_max}
          aria-required="true" aria-invalid={invalid('label')} autoComplete="off" spellCheck={false} onChange={(e) => change('label', e.target.value)} />
      </Field>

      {kind === 'zone' ? (
        <Field k="02" id="tm-f-short_label" label="ชื่อย่อ" en="Short name (optional)" error={errors.short_label} hint={TM_COPY.shortHint}>
          <input id="tm-f-short_label" name="short_label" type="text" className={inputCls} value={values.short_label} maxLength={data.rules.short_max}
            aria-invalid={invalid('short_label')} autoComplete="off" spellCheck={false} onChange={(e) => change('short_label', e.target.value)} />
        </Field>
      ) : (
        <>
          <Field k="03" id="tm-f-shelf_prefix" label="ชื่อย่อใน Rack map" en="Shelf prefix" required error={errors.shelf_prefix} hint={TM_COPY.prefixEditHint(sheet?.records ?? 0)}>
            <input id="tm-f-shelf_prefix" name="shelf_prefix" type="text" className={`${inputCls} uppercase`} value={values.shelf_prefix} maxLength={3}
              aria-required="true" aria-invalid={invalid('shelf_prefix')} autoComplete="off" spellCheck={false} onChange={(e) => change('shelf_prefix', e.target.value)} />
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-base-content/60">
              <span>{TM_COPY.shelfPreview}</span>
              {prefixOk ? (
                <span className="inline-flex items-center gap-1">
                  {[1, 2, 3].map((n) => <span key={n} className="rounded bg-base-200 px-1.5 py-0.5 font-mono">{prefix + n}</span>)}
                  {' … '}
                  <span className="rounded bg-base-200 px-1.5 py-0.5 font-mono">{prefix + data.rules.magazine_size}</span>
                </span>
              ) : <span>—</span>}
            </div>
          </Field>
          <fieldset className="mb-3" aria-describedby={errors.dot_color ? 'tm-f-dot_color-err' : undefined}>
            <legend className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-base-content/80">
              <span className="rounded bg-base-200 px-1 font-mono text-[10px] text-base-content/50">04</span>
              <span>สีของแท็บ <span className="font-normal text-base-content/50">(Tab colour)</span><span className="text-error"> *</span></span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {data.palette.map((p) => (
                <label key={p.value} title={p.label} className={`cursor-pointer rounded-md border-2 p-1 ${values.dot_color === p.value ? 'border-success/20' : 'border-transparent'}`}>
                  <input type="radio" name="dot_color" value={p.value} className="sr-only" checked={values.dot_color === p.value} onChange={() => change('dot_color', p.value)} />
                  <span className="block h-4 w-6 rounded-sm" style={{ backgroundColor: dotColor(p.value) }} aria-hidden="true" />
                  <span className="sr-only">{p.label}</span>
                </label>
              ))}
            </div>
            {errors.dot_color ? <p id="tm-f-dot_color-err" className="mt-1 text-[11px] font-semibold text-error">{errors.dot_color}</p> : null}
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-base-content/60">
              <span>{TM_COPY.tabPreview}</span>
              <span className="inline-flex items-center gap-1.5 rounded-md border border-base-300 px-2 py-0.5">
                <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: dotColor(values.dot_color) }} aria-hidden="true" />
                <span>{tmClean(values.label) || values.sheet_key || '…'}</span>
              </span>
            </div>
          </fieldset>
        </>
      )}
    </form>
  );
}
