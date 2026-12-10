// Add / Edit board modal + side-by-side DefectPanel + DeleteConfirm.
// Mirrors AOI components/board-modal/ (board-modal.php, modal.js, form-submit.js)
// in the template's daisyUI theme tokens.
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  CircleAlert,
  Cpu,
  Layers,
  Pencil,
  Plus,
  Save,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { deleteBoard, saveBoard } from '@/aoi/api/endpoints';
import type { DataLine } from '@/aoi/dataLine';
import { showFlash } from '@/aoi/flash';
import { MSG } from '@/aoi/messages';
import type { BoardRecord, FreeShelf, SheetData } from '@/aoi/types';
import { BOARD_SIDES, BOARD_TYPES, MAGAZINE_SIZE, OTHER_OPTIONS } from '../constants';
import { ordinal } from '../hooks/topology';
import DefectPanel, { parseDefectsString, serializeDefects, type DefectSelection } from './DefectPanel';
import DeleteConfirm from './DeleteConfirm';

export type BoardModalMode =
  | { kind: 'add'; zone: string; sheet: string; initialShelf?: string }
  | { kind: 'edit'; record: BoardRecord; sheetData: SheetData | null };

type Props = {
  mode: BoardModalMode;
  sheetData: SheetData | null;
  nextCode: string;
  defectLabels: Record<string, string>;
  otherNoClass: string[];
  line: DataLine;
  onSaved: (message: string) => Promise<void> | void;
  onDeleted: (message: string) => Promise<void> | void;
  onClose: () => void;
};

type ShelfGroup = {
  label: string;
  items: { shelf: string; label: string }[];
};

const LINE_NAME: Record<DataLine, string> = {
  aoi: 'AOI',
  spi: 'SPI',
  dummy: 'Dummy',
};

function shelfNumberOf(shelf: string): number | null {
  const m = shelf.match(/\d+$/);
  return m ? parseInt(m[0], 10) : null;
}

function buildShelfGroups(
  sd: SheetData | null,
  selectedShelf: string,
  markCurrent: boolean,
): { groups: ShelfGroup[]; isMax: boolean; freeCount: number; capacity: number } {
  const cleanSelected = selectedShelf.trim();
  const capacity = sd?.rack?.capacity ?? 0;
  const freeCount = sd?.free_shelves?.length ?? 0;
  const isMax = Boolean(sd?.rack?.is_max) && !cleanSelected;

  if (isMax) {
    return { groups: [], isMax: true, freeCount, capacity };
  }

  const freeByMag: Record<string, FreeShelf[]> =
    sd && sd.free_by_mag && !Array.isArray(sd.free_by_mag) ? sd.free_by_mag : {};

  const selectedNo = cleanSelected ? shelfNumberOf(cleanSelected) : null;
  const selectedMg = selectedNo && selectedNo > 0 ? Math.floor((selectedNo - 1) / MAGAZINE_SIZE) + 1 : null;

  const magKeys = new Set<number>(
    Object.keys(freeByMag)
      .map((k) => Number(k))
      .filter((n) => Number.isFinite(n) && n > 0),
  );
  if (selectedMg !== null) magKeys.add(selectedMg);

  const sortedMags = Array.from(magKeys).sort((a, b) => a - b);
  const groups: ShelfGroup[] = [];
  let selectedIncluded = false;

  for (const mg of sortedMags) {
    const from = (mg - 1) * MAGAZINE_SIZE + 1;
    const to = mg * MAGAZINE_SIZE;
    const raw: (FreeShelf & { isCurrent?: boolean })[] = Array.isArray(freeByMag[String(mg)])
      ? freeByMag[String(mg)].map((item) => ({ ...item }))
      : [];

    if (cleanSelected && selectedMg === mg && !raw.some((item) => item.shelf === cleanSelected)) {
      raw.push({ no: selectedNo ?? from, shelf: cleanSelected, isCurrent: markCurrent });
    }

    raw.sort((a, b) => {
      const na = typeof a.no === 'number' ? a.no : shelfNumberOf(a.shelf) ?? 0;
      const nb = typeof b.no === 'number' ? b.no : shelfNumberOf(b.shelf) ?? 0;
      return na - nb;
    });

    if (raw.length > 0) {
      groups.push({
        label: `Magazine ${ordinal(mg)} = ${from}-${to}`,
        items: raw.map((item) => {
          const isSel = Boolean(cleanSelected && item.shelf === cleanSelected);
          if (isSel) selectedIncluded = true;
          const showCurrent = markCurrent && (item.isCurrent || isSel);
          return {
            shelf: item.shelf,
            label: showCurrent ? `${item.shelf} (Current)` : item.shelf,
          };
        }),
      });
    }
  }

  if (cleanSelected && !selectedIncluded) {
    groups.push({
      label: markCurrent ? 'Current Shelf' : 'Selected Shelf',
      items: [{ shelf: cleanSelected, label: markCurrent ? `${cleanSelected} (Current)` : cleanSelected }],
    });
  }

  return { groups, isMax: false, freeCount, capacity };
}

export default function BoardModal({
  mode,
  sheetData,
  nextCode,
  defectLabels,
  otherNoClass,
  line,
  onSaved,
  onDeleted,
  onClose,
}: Props) {
  const isEdit = mode.kind === 'edit';
  const targetZone = isEdit ? mode.record.zone : mode.zone;
  const targetSheet = isEdit ? mode.record.sheet : mode.sheet;
  const activeSheetData = isEdit ? (mode.sheetData ?? sheetData) : sheetData;

  const [shelf, setShelf] = useState<string>(() =>
    isEdit ? mode.record.shelf : (mode.initialShelf ?? ''),
  );
  const [product, setProduct] = useState<string>(() => (isEdit ? mode.record.product : ''));
  const [side, setSide] = useState<string>(() => (isEdit ? mode.record.side : ''));
  const [boardType, setBoardType] = useState<string>(() => (isEdit ? mode.record.board_type : ''));
  const [pcs, setPcs] = useState<string>(() => (isEdit ? mode.record.pcs_status : ''));
  const [status, setStatus] = useState<string>(() => {
    if (!isEdit) return '';
    return otherNoClass.includes(mode.record.pcs_status) ? '' : mode.record.status;
  });
  const [defects, setDefects] = useState<DefectSelection>(() => {
    if (!isEdit || otherNoClass.includes(mode.record.pcs_status)) {
      return { codes: [], otherChecked: false, otherText: '' };
    }
    return parseDefectsString(mode.record.defects);
  });

  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const productInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const t = setTimeout(() => productInputRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !confirmDelete && !saving && !deleting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [confirmDelete, saving, deleting, onClose]);

  const classLocked = otherNoClass.includes(pcs);
  const showDefects = !classLocked && (status === 'D' || status === 'GD');

  const initialSelectedShelf = isEdit ? mode.record.shelf : (mode.initialShelf ?? '');
  const shelfInfo = useMemo(
    () => buildShelfGroups(activeSheetData, initialSelectedShelf, isEdit),
    [activeSheetData, initialSelectedShelf, isEdit],
  );

  const handlePcsChange = (nextPcs: string) => {
    setPcs(nextPcs);
    if (otherNoClass.includes(nextPcs)) {
      setStatus('');
      setDefects({ codes: [], otherChecked: false, otherText: '' });
    }
  };

  const handleStatusChange = (nextStatus: string) => {
    setStatus(nextStatus);
    if (nextStatus === 'G') {
      setDefects({ codes: [], otherChecked: false, otherText: '' });
    }
  };

  const requiredTotal = classLocked ? 4 : 5;
  const requiredDone =
    (shelf.trim() ? 1 : 0) +
    (product.trim() ? 1 : 0) +
    (side.trim() ? 1 : 0) +
    (boardType.trim() ? 1 : 0) +
    (!classLocked && status ? 1 : 0);
  const progressPct = Math.round((requiredDone / requiredTotal) * 100);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (saving) return;
    setErrors([]);
    setSaving(true);

    const fd = new FormData();
    fd.set('action', 'save');
    fd.set('zone', targetZone);
    fd.set('sheet', targetSheet);
    fd.set('id', isEdit ? String(mode.record.id) : '0');
    fd.set('code', isEdit ? mode.record.code : (activeSheetData?.next_code || nextCode || ''));
    fd.set('shelf', shelf);
    fd.set('product', product);
    fd.set('side', side);
    fd.set('board_type', boardType);
    fd.set('board_status', classLocked ? '' : status);
    fd.set('pcs', pcs);
    fd.set('defects', showDefects ? serializeDefects(defects) : '');

    try {
      const res = await saveBoard(fd, line);
      if (res.success) {
        await onSaved(res.message || 'บันทึกข้อมูลเรียบร้อยแล้ว / Record saved.');
        onClose();
      } else {
        const list =
          Array.isArray(res.errors) && res.errors.length > 0
            ? res.errors.map(String)
            : [res.error || res.message || 'บันทึกไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่ / Save failed.'];
        setErrors(list);
      }
    } catch {
      setErrors(['เชื่อมต่อเซิร์ฟเวอร์ไม่ได้ กรุณาตรวจสอบเครือข่ายแล้วลองอีกครั้ง / Network error while saving.']);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!isEdit || deleting) return;
    setDeleting(true);
    try {
      const res = await deleteBoard(mode.record.id, line);
      if (res.success) {
        setConfirmDelete(false);
        await onDeleted(res.message || 'ลบรายการเรียบร้อยแล้ว / Record deleted.');
        onClose();
      } else {
        setConfirmDelete(false);
        showFlash('err', res.message || MSG.deleteFailed);
      }
    } catch {
      setConfirmDelete(false);
      showFlash('err', MSG.networkError);
    } finally {
      setDeleting(false);
    }
  };

  const lineName = LINE_NAME[line];
  const titleText = isEdit
    ? `Edit ${lineName} Board Record / แก้ไขข้อมูลบอร์ด`
    : `Add New ${lineName} Board Record / บันทึกข้อมูลบอร์ดใหม่`;
  const submitLabel = isEdit
    ? 'บันทึกการแก้ไข / Update Record'
    : `บันทึกลง ${targetSheet} / Save to ${targetSheet}`;
  const deleteCode = isEdit ? mode.record.code || `#${mode.record.id}` : '';

  return (
    <>
      <div
        id="add-entry-modal"
        className="no-print fixed inset-0 z-[1300] flex items-center justify-center overflow-y-auto bg-base-content/40 p-4 backdrop-blur-sm"
        role="presentation"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget && !saving && !deleting) onClose();
        }}
      >
        <div
          id="gm-stage"
          className="my-auto flex w-full max-w-5xl flex-col items-stretch justify-center gap-4 lg:flex-row lg:items-start"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving && !deleting) onClose();
          }}
        >
          <div
            id="gm-window"
            role="dialog"
            aria-modal="true"
            aria-labelledby="modal-title-text"
            className="flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 text-base-content shadow-2xl"
          >
            {/* Header */}
            <header className="flex items-center justify-between gap-3 border-b border-base-300 bg-base-200/60 px-5 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
                    isEdit ? 'bg-warning/15 text-warning' : 'bg-success/15 text-success'
                  }`}
                  aria-hidden="true"
                >
                  {isEdit ? <Pencil size={17} /> : <Plus size={18} />}
                </span>
                <div className="min-w-0">
                  <h3 id="modal-title-text" className="truncate text-sm font-bold text-base-content sm:text-base">
                    {titleText}
                  </h3>
                  {isEdit && mode.record.code ? (
                    <p className="font-mono text-xs text-base-content/60">{mode.record.code}</p>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                disabled={saving || deleting}
                aria-label="ปิดหน้าต่าง / Close"
                className="btn btn-ghost btn-sm btn-circle"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </header>

            {/* Form */}
            <form id="board-form" onSubmit={handleSubmit} autoComplete="off" className="flex flex-col">
              <div className="flex flex-col gap-4 p-5">
                {errors.length > 0 ? (
                  <div
                    id="modal-error-box"
                    role="alert"
                    className="flex flex-col gap-1.5 rounded-xl border border-error/40 bg-error/10 p-3 text-xs text-error"
                  >
                    {errors.map((err, i) => (
                      <div key={i} className="flex items-start gap-2">
                        <CircleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                        <span className="leading-relaxed">{err}</span>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Row 1: Shelf Slot + Product Model */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="modal-shelf" className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                      <span className="badge badge-neutral badge-xs font-mono">01</span>
                      <span>
                        Shelf Slot <span className="font-normal text-base-content/60">(ตำแหน่งชั้น)</span>
                        <span className="ml-0.5 text-error">*</span>
                      </span>
                    </label>
                    <select
                      id="modal-shelf"
                      name="shelf"
                      required
                      disabled={shelfInfo.isMax}
                      value={shelf}
                      onChange={(e) => setShelf(e.target.value)}
                      className={`select select-bordered select-sm h-10 w-full rounded-xl font-mono text-sm ${
                        shelfInfo.isMax ? 'border-error/50 text-error' : ''
                      }`}
                    >
                      {shelfInfo.isMax ? (
                        <option value="">Magazine is Max</option>
                      ) : (
                        <>
                          <option value="" disabled>
                            เลือก Shelf...
                          </option>
                          {shelfInfo.groups.map((g) => (
                            <optgroup key={g.label} label={g.label}>
                              {g.items.map((item) => (
                                <option key={item.shelf} value={item.shelf}>
                                  {item.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </>
                      )}
                    </select>
                    <p id="modal-shelf-info" className="text-[11px] text-base-content/60">
                      {shelfInfo.isMax ? (
                        <span className="font-semibold text-error">
                          Magazine is Max — เพิ่ม Magazine ได้ที่ Rack Map (กด Confirm)
                        </span>
                      ) : (
                        `แสดงเฉพาะ Shelf ว่าง (${shelfInfo.freeCount}/${shelfInfo.capacity})`
                      )}
                    </p>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="modal-product" className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                      <span className="badge badge-neutral badge-xs font-mono">02</span>
                      <span>
                        Product Model<span className="ml-0.5 text-error">*</span>
                      </span>
                    </label>
                    <div className="relative">
                      <Cpu
                        size={15}
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base-content/50"
                        aria-hidden="true"
                      />
                      <input
                        ref={productInputRef}
                        id="modal-product"
                        name="product"
                        type="text"
                        required
                        maxLength={40}
                        placeholder="NKGZ-248MS-0A"
                        spellCheck={false}
                        value={product}
                        onChange={(e) => setProduct(e.target.value)}
                        className="input input-bordered input-sm h-10 w-full rounded-xl pl-9 font-mono text-sm"
                      />
                    </div>
                  </div>
                </div>

                {/* Row 2: Side + Board Type */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="modal-side" className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                      <span className="badge badge-neutral badge-xs font-mono">03</span>
                      <span>
                        Side<span className="ml-0.5 text-error">*</span>
                      </span>
                    </label>
                    <select
                      id="modal-side"
                      name="side"
                      required
                      value={side}
                      onChange={(e) => setSide(e.target.value)}
                      className="select select-bordered select-sm h-10 w-full rounded-xl text-sm"
                    >
                      <option value="">เลือก Side...</option>
                      {BOARD_SIDES.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="modal-board-type" className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                      <span className="badge badge-neutral badge-xs font-mono">04</span>
                      <span>
                        Board Type<span className="ml-0.5 text-error">*</span>
                      </span>
                    </label>
                    <select
                      id="modal-board-type"
                      name="board_type"
                      required
                      value={boardType}
                      onChange={(e) => setBoardType(e.target.value)}
                      className="select select-bordered select-sm h-10 w-full rounded-xl text-sm"
                    >
                      <option value="">เลือก Board Type...</option>
                      {BOARD_TYPES.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 3: Board Classification */}
                <div className="flex flex-col gap-1.5">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                    <span className="badge badge-neutral badge-xs font-mono">05</span>
                    <span>
                      Board Classification <span className="font-normal text-base-content/60">(ประเภทของงาน)</span>
                      <span className="ml-0.5 text-error">*</span>
                    </span>
                  </span>
                  <div
                    role="radiogroup"
                    aria-label="Board Classification"
                    className={`grid grid-cols-3 gap-2 ${classLocked ? 'opacity-50' : ''}`}
                  >
                    <label
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        classLocked
                          ? 'cursor-not-allowed border-base-300 bg-base-200/60 text-base-content/50'
                          : status === 'G'
                            ? 'border-success bg-success text-success-content shadow-sm'
                            : 'border-base-300 bg-base-100 text-base-content hover:border-success/60 hover:bg-success/10'
                      }`}
                    >
                      <input
                        type="radio"
                        name="board_status"
                        value="G"
                        required={!classLocked}
                        disabled={classLocked}
                        checked={status === 'G'}
                        onChange={() => handleStatusChange('G')}
                        className="sr-only"
                      />
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>Master [G]</span>
                    </label>

                    <label
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        classLocked
                          ? 'cursor-not-allowed border-base-300 bg-base-200/60 text-base-content/50'
                          : status === 'D'
                            ? 'border-error bg-error text-error-content shadow-sm'
                            : 'border-base-300 bg-base-100 text-base-content hover:border-error/60 hover:bg-error/10'
                      }`}
                    >
                      <input
                        type="radio"
                        name="board_status"
                        value="D"
                        required={!classLocked}
                        disabled={classLocked}
                        checked={status === 'D'}
                        onChange={() => handleStatusChange('D')}
                        className="sr-only"
                      />
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>Master [D]</span>
                    </label>

                    <label
                      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border px-3 py-2.5 text-xs font-semibold transition-colors ${
                        classLocked
                          ? 'cursor-not-allowed border-base-300 bg-base-200/60 text-base-content/50'
                          : status === 'GD'
                            ? 'border-warning bg-warning text-warning-content shadow-sm'
                            : 'border-base-300 bg-base-100 text-base-content hover:border-warning/60 hover:bg-warning/10'
                      }`}
                    >
                      <input
                        type="radio"
                        name="board_status"
                        value="GD"
                        required={!classLocked}
                        disabled={classLocked}
                        checked={status === 'GD'}
                        onChange={() => handleStatusChange('GD')}
                        className="sr-only"
                      />
                      <Layers size={14} aria-hidden="true" />
                      <span>[G+D] Mixed</span>
                    </label>
                  </div>
                  {classLocked ? (
                    <p className="text-[11px] font-medium text-warning">
                      ล็อกไว้ — ไม่ต้องเลือกเมื่อ Other เป็น {otherNoClass.join(' / ')}
                    </p>
                  ) : null}
                </div>

                {/* Row 4: Other */}
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="modal-pcs" className="flex items-center gap-1.5 text-xs font-semibold text-base-content">
                    <span className="badge badge-neutral badge-xs font-mono">06</span>
                    <span>Other</span>
                  </label>
                  <select
                    id="modal-pcs"
                    name="pcs"
                    value={pcs}
                    onChange={(e) => handlePcsChange(e.target.value)}
                    className="select select-bordered select-sm h-10 w-full rounded-xl text-sm"
                  >
                    <option value="">เลือก Other...</option>
                    {OTHER_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-base-300 bg-base-200/40 px-5 py-3">
                {isEdit ? (
                  <button
                    id="modal-delete-btn"
                    type="button"
                    disabled={saving || deleting}
                    onClick={() => setConfirmDelete(true)}
                    className="btn btn-error btn-outline btn-sm mr-auto gap-1.5 text-xs font-semibold"
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    <span>ลบรายการ / Delete</span>
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={saving || deleting}
                  onClick={onClose}
                  className="btn btn-ghost btn-sm text-xs"
                >
                  ยกเลิก / Cancel
                </button>
                <button
                  id="modal-submit-btn"
                  type="submit"
                  disabled={saving || deleting || shelfInfo.isMax}
                  className="btn btn-success btn-sm gap-1.5 text-xs font-semibold"
                >
                  <Save size={14} aria-hidden="true" />
                  <span id="modal-submit-label">{saving ? 'กำลังบันทึก / Saving...' : submitLabel}</span>
                </button>
              </div>
            </form>

            {/* Footer status bar */}
            <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-base-200 bg-base-200/60 px-5 py-2 text-[11px] text-base-content/60">
              <div className="flex items-center gap-3">
                <span className={`font-mono font-bold ${isEdit ? 'text-warning' : 'text-success'}`}>
                  {isEdit ? 'EDIT' : 'INSERT'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Table2 size={11} aria-hidden="true" />
                  <b className="font-mono text-base-content">{`${targetZone} · ${targetSheet}`}</b>
                </span>
              </div>
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-1.5 w-14 overflow-hidden rounded-full bg-base-300">
                    <span
                      className="block h-full bg-success transition-all"
                      style={{ width: `${progressPct}%` }}
                    />
                  </span>
                  <b className="font-mono text-base-content">{`${requiredDone}/${requiredTotal}`}</b>
                </span>
                <span className="hidden sm:inline">
                  <kbd className="kbd kbd-xs">Esc</kbd> close
                </span>
              </div>
            </footer>
          </div>

          {showDefects ? (
            <DefectPanel defectLabels={defectLabels} selection={defects} onChange={setDefects} />
          ) : null}
        </div>
      </div>

      {confirmDelete ? (
        <DeleteConfirm
          code={deleteCode}
          busy={deleting}
          onConfirm={handleConfirmDelete}
          onClose={() => setConfirmDelete(false)}
        />
      ) : null}
    </>
  );
}
