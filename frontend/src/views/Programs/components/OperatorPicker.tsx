// Technician picker: AOI table.js openOperatorDropdown() — searchable list of
// the operator options (bootstrap / api answers), "ไม่ระบุ / ล้างค่า",
// typing a new name offers "เพิ่ม … และระบุ" (assign) or "เก็บไว้" (save the
// option only); each option has a separate delete button that asks first
// (confirmDeleteOperator: Cancel has focus). ↑↓ move, Enter picks, Esc closes.
// MUI Popover + Dialog.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import Popover from '@mui/material/Popover';
import { Check, CircleCheck, CircleX, Info, Lightbulb, Plus, Save, Search, Trash2, User, UserRoundX, UserRoundCog, X } from 'lucide-react';
import type { OperatorOption, ProgramRow } from '@/aoi/types';

type Props = {
  anchor: HTMLElement | null;
  row: ProgramRow | null;
  operators: OperatorOption[];
  onAssign: (owner: string, isNew: boolean) => void;
  onSaveOnly: (name: string) => Promise<boolean>;
  onDelete: (name: string) => Promise<void>;
  onClose: () => void;
};

type Target = { kind: 'create' | 'item'; value: string };

const AVATAR = ['bg-primary/15 text-primary', 'bg-secondary/15 text-secondary', 'bg-accent/15 text-accent', 'bg-info/15 text-info', 'bg-success/15 text-success', 'bg-warning/15 text-warning'];
const avatarTone = (name: string) => {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  return AVATAR[hash % 6];
};

export default function OperatorPicker(p: Props) {
  const open = !!p.anchor && !!p.row;
  return (
    <Popover
      open={open}
      anchorEl={p.anchor}
      onClose={p.onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      transformOrigin={{ vertical: 'top', horizontal: 'left' }}
      slotProps={{ paper: { role: 'dialog', 'aria-label': 'เลือกหรือเพิ่มผู้ทำ', sx: { width: 300, maxHeight: 440, display: 'flex', flexDirection: 'column' } } }}
    >
      {open ? <Body {...p} row={p.row!} /> : null}
    </Popover>
  );
}

function Body({ row, operators, onAssign, onSaveOnly, onDelete, onClose }: Props & { row: ProgramRow }) {
  const [q, setQ] = useState('');
  const [hi, setHi] = useState(-1);
  const [del, setDel] = useState<OperatorOption | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const current = (row.owner || '').trim();

  useEffect(() => {
    const t = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(t);
  }, []);

  const term = q.trim();
  const lower = term.toLowerCase();
  const exact = operators.some((o) => o.name.toLowerCase() === lower);
  const filtered = operators.filter((o) => o.name.toLowerCase().includes(lower));
  const showCreate = term !== '' && !exact;
  const showUnassign = !term || 'ยังไม่มอบหมาย'.includes(term) || 'unassigned'.includes(lower) || 'ล้าง'.includes(term);

  // arrow keys visit the select targets only, never the delete buttons
  const targets = useMemo<Target[]>(
    () => [
      ...(showCreate ? [{ kind: 'create' as const, value: term }] : []),
      ...(showUnassign ? [{ kind: 'item' as const, value: '' }] : []),
      ...filtered.map((o) => ({ kind: 'item' as const, value: o.name })),
    ],
    [showCreate, showUnassign, term, filtered],
  );
  const isHi = (t: Target) => hi >= 0 && targets[hi]?.kind === t.kind && targets[hi]?.value === t.value;

  const pick = (t: Target) => (t.kind === 'create' ? onAssign(t.value, true) : onAssign(t.value, false));

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!targets.length) return;
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHi((h) => (h + step + targets.length) % targets.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hi >= 0 && targets[hi]) return pick(targets[hi]);
      if (showCreate) return pick({ kind: 'create', value: term });
      const first = filtered[0];
      pick({ kind: 'item', value: first ? first.name : '' });
    }
  };

  const saveOnly = async () => {
    if (await onSaveOnly(term)) {
      setQ('');
      setHi(-1);
      inputRef.current?.focus();
    }
  };

  const confirmDelete = async (ok: boolean) => {
    const d = del;
    setDel(null);
    if (ok && d) await onDelete(d.name);
    inputRef.current?.focus();
  };

  const isB = String(row.side || '').toUpperCase().startsWith('B');

  return (
    <>
      <div className="flex flex-col gap-1.5 border-b border-base-300 px-3 pb-2 pt-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2 text-sm font-semibold">
            <span className="flex size-6 items-center justify-center rounded-md bg-primary/10 text-primary">
              <UserRoundCog size={14} aria-hidden="true" />
            </span>
            <span>
              ระบุผู้ทำ <em className="text-xs font-normal not-italic text-base-content/60">Technician</em>
            </span>
          </span>
          <button type="button" onClick={onClose} title="ปิด (Esc)" aria-label="ปิด" className="btn btn-ghost btn-xs btn-circle">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="badge badge-sm badge-ghost max-w-[200px] truncate font-mono" title={row.product_model}>
            {row.product_model}
          </span>
          <span className={`badge badge-sm badge-soft ${isB ? 'badge-info' : 'badge-success'}`}>{row.side}</span>
        </div>
      </div>

      <div className="px-3 py-2">
        <label className="input input-sm flex w-full items-center gap-2">
          <Search size={14} className="opacity-50" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="grow"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setHi(-1);
            }}
            onKeyDown={onKey}
            placeholder="ค้นหา หรือพิมพ์ชื่อเพื่อเพิ่มใหม่…"
            autoComplete="off"
            spellCheck={false}
          />
          {q ? (
            <button
              type="button"
              tabIndex={-1}
              title="ล้าง"
              aria-label="ล้าง"
              onClick={() => {
                setQ('');
                inputRef.current?.focus();
              }}
            >
              <CircleX size={14} className="opacity-50" aria-hidden="true" />
            </button>
          ) : null}
        </label>
      </div>

      <div role="listbox" aria-label="ผู้ทำ" className="flex-1 overflow-y-auto px-1.5 pb-1.5">
        {showCreate ? (
          <div className="mb-1 flex items-center gap-1 px-1.5">
            <button
              type="button"
              title="เพิ่มเป็นตัวเลือกใหม่และระบุทันที"
              onClick={() => pick({ kind: 'create', value: term })}
              className={`btn btn-sm btn-ghost flex-1 justify-start border-dashed border-primary/40 text-primary ${isHi({ kind: 'create', value: term }) ? 'bg-base-200' : ''}`}
            >
              <Plus size={14} aria-hidden="true" />
              <span className="truncate">
                เพิ่ม <strong>{`“${term}”`}</strong> และระบุ
              </span>
              <kbd className="kbd kbd-xs ml-auto">↵</kbd>
            </button>
            <button type="button" title="บันทึกชื่อนี้เป็นตัวเลือกเท่านั้น (ยังไม่ระบุในแถวนี้)" onClick={() => void saveOnly()} className="btn btn-sm btn-ghost">
              <Save size={13} aria-hidden="true" />
              <span>เก็บไว้</span>
            </button>
          </div>
        ) : null}

        {showUnassign ? (
          <button
            type="button"
            role="option"
            aria-selected={!current}
            onClick={() => pick({ kind: 'item', value: '' })}
            className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-base-200 ${isHi({ kind: 'item', value: '' }) ? 'bg-base-200' : ''}`}
          >
            <span className="flex size-6 items-center justify-center rounded-full bg-base-200 text-base-content/50">
              <UserRoundX size={13} aria-hidden="true" />
            </span>
            <span className="flex-1">ไม่ระบุ / ล้างค่า</span>
            {!current ? <Check size={14} className="text-success" aria-hidden="true" /> : null}
          </button>
        ) : null}

        {filtered.length > 0 ? (
          <>
            <div className="px-2 pb-0.5 pt-1.5 text-[11px] font-medium text-base-content/50">{`ผู้ทำทั้งหมด · ${filtered.length}`}</div>
            {filtered.map((o) => {
              const sel = o.name === current;
              return (
                <div key={o.name} className={`flex items-center rounded-md ${sel ? 'bg-primary/5' : ''}`}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={sel}
                    onClick={() => pick({ kind: 'item', value: o.name })}
                    className={`flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-base-200 ${isHi({ kind: 'item', value: o.name }) ? 'bg-base-200' : ''}`}
                  >
                    <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone(o.name)}`}>
                      {(o.name.trim().charAt(0) || '?').toUpperCase()}
                    </span>
                    <span className="flex-1 truncate">{o.name}</span>
                    {o.count > 0 ? (
                      <span className="badge badge-ghost badge-xs" title={`ใช้งานอยู่ ${o.count} โปรแกรม`}>
                        {o.count}
                      </span>
                    ) : null}
                    {sel ? <Check size={14} className="text-success" aria-hidden="true" /> : null}
                  </button>
                  <span className="mx-0.5 h-5 w-px bg-base-300" aria-hidden="true" />
                  <button
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.stopPropagation();
                      setDel(o);
                    }}
                    title={`ลบ “${o.name}” ออกจากตัวเลือก`}
                    aria-label={`ลบ ${o.name} ออกจากตัวเลือก`}
                    className="btn btn-ghost btn-xs btn-square text-base-content/40 hover:text-error"
                  >
                    <Trash2 size={13} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </>
        ) : term === '' ? (
          <div className="px-3 py-4 text-center text-xs text-base-content/60">
            ยังไม่มีรายชื่อผู้ทำในระบบ
            <br />
            <span>พิมพ์ชื่อด้านบนเพื่อเพิ่มรายการแรก</span>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-base-300 px-3 py-1.5 text-[11px] text-base-content/60">
        <span className="inline-flex items-center gap-1">
          <Lightbulb size={11} aria-hidden="true" /> เลือกจากรายการ หรือพิมพ์ชื่อใหม่
        </span>
        <span className="inline-flex gap-0.5">
          <kbd className="kbd kbd-xs">↑↓</kbd>
          <kbd className="kbd kbd-xs">↵</kbd>
          <kbd className="kbd kbd-xs">Esc</kbd>
        </span>
      </div>

      <Dialog
        open={del !== null}
        onClose={() => void confirmDelete(false)}
        maxWidth="xs"
        aria-labelledby="prog-op-confirm-title"
        slotProps={{ paper: { role: 'alertdialog' } }}
      >
        {del ? (
          <>
            <DialogContent sx={{ pt: 3, textAlign: 'center' }}>
              <span className="mx-auto mb-2 flex size-11 items-center justify-center rounded-full bg-error/10 text-error">
                <Trash2 size={20} aria-hidden="true" />
              </span>
              <h3 id="prog-op-confirm-title" className="text-base font-semibold">
                ลบผู้ทำออกจากตัวเลือก?
              </h3>
              <div className="mt-2 inline-flex items-center gap-1.5 text-sm font-medium">
                <User size={14} aria-hidden="true" />
                <span>{del.name}</span>
              </div>
              {del.count > 0 ? (
                <div className="alert alert-info alert-soft mt-3 py-2 text-left text-xs">
                  <Info size={14} aria-hidden="true" />
                  <span>
                    มี <strong>{del.count}</strong> โปรแกรมที่ใช้ชื่อนี้อยู่ — ข้อมูลในตารางจะ<strong>ไม่ถูกเปลี่ยน</strong> ลบเฉพาะตัวเลือกใน Dropdown
                  </span>
                </div>
              ) : (
                <div className="alert alert-soft mt-3 py-2 text-left text-xs">
                  <CircleCheck size={14} aria-hidden="true" />
                  <span>ไม่มีโปรแกรมใช้ชื่อนี้อยู่</span>
                </div>
              )}
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 2 }}>
              <Button autoFocus color="inherit" onClick={() => void confirmDelete(false)}>
                ยกเลิก
              </Button>
              <Button variant="contained" color="error" startIcon={<Trash2 size={14} aria-hidden="true" />} onClick={() => void confirmDelete(true)}>
                ลบตัวเลือก
              </Button>
            </DialogActions>
          </>
        ) : null}
      </Dialog>
    </>
  );
}
