import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import type { BoardRecord, SheetDataPayload } from '@/types/board';
import {
  deleteBoard,
  fetchBoardById,
  fetchSheetData,
  saveBoard,
} from '@/utility/Service/API/boardsApi';
import { ApiError } from '@/utility/Service/API/apiClient';
import { confirmAction, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface BoardFormModalProps {
  open: boolean;
  mode: 'add' | 'edit';
  editId?: number;
  initialShelf?: string;
  zone: string;
  sheet: string;
  sheetData: SheetDataPayload | null;
  onClose: () => void;
  onSaved: () => Promise<void> | void;
  onDeleted: () => Promise<void> | void;
}

function parseDefectsString(raw: string): {
  codes: number[];
  otherChecked: boolean;
  otherText: string;
} {
  const trimmed = (raw || '').trim();
  if (!trimmed) return { codes: [], otherChecked: false, otherText: '' };

  let rest = trimmed;
  let otherChecked = false;
  let otherText = '';

  const match = rest.match(/(?:^|,)OTHER:(.*)$/s);
  if (match && typeof match.index === 'number') {
    otherChecked = true;
    otherText = match[1].trim();
    rest = rest.slice(0, match.index);
  }

  const codes: number[] = [];
  for (const part of rest.split(',')) {
    const p = part.trim();
    if (!p) continue;
    if (p === 'OTHER') {
      otherChecked = true;
    } else if (p.startsWith('OTHER:')) {
      otherChecked = true;
      otherText = p.slice(6).trim();
    } else {
      const n = Number(p);
      if (Number.isInteger(n) && n > 0 && !codes.includes(n)) {
        codes.push(n);
      }
    }
  }
  return { codes, otherChecked, otherText };
}

function serializeDefects(
  codes: number[],
  otherChecked: boolean,
  otherText: string,
): string {
  const parts: string[] = [...codes].sort((a, b) => a - b).map(String);
  if (otherChecked) {
    const note = otherText.trim();
    parts.push(note ? `OTHER:${note}` : 'OTHER');
  }
  return parts.join(',');
}

const BoardFormModal: React.FC<BoardFormModalProps> = ({
  open,
  mode,
  editId,
  initialShelf = '',
  zone,
  sheet,
  sheetData,
  onClose,
  onSaved,
  onDeleted,
}) => {
  const { data: bootstrapData } = useBootstrap();

  const [activeZone, setActiveZone] = useState(zone);
  const [activeSheet, setActiveSheet] = useState(sheet);
  const [localSheetData, setLocalSheetData] = useState<SheetDataPayload | null>(sheetData);

  const [code, setCode] = useState('');
  const [shelf, setShelf] = useState(initialShelf);
  const [product, setProduct] = useState('');
  const [side, setSide] = useState('');
  const [boardType, setBoardType] = useState('');
  const [status, setStatus] = useState('');
  const [pcsStatus, setPcsStatus] = useState('');
  const [selectedDefects, setSelectedDefects] = useState<number[]>([]);
  const [otherDefectChecked, setOtherDefectChecked] = useState(false);
  const [otherDefectText, setOtherDefectText] = useState('');

  const [loadingRecord, setLoadingRecord] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const constants = bootstrapData?.constants;
  const boardSides = constants?.board_sides ?? ['F-Side', 'B-Side'];
  const boardTypes = constants?.board_types ?? ['ES3261A', 'Aluminum', 'L67068'];
  const otherOptions = constants?.other_options ?? ['Bare', 'Bad Mark'];
  const otherNoClass = constants?.other_no_class ?? ['Bare', 'Bad Mark'];
  const defectLabels = useMemo(
    () =>
      Object.entries(constants?.defect_labels ?? sheetData?.defect_labels ?? {})
        .map(([k, v]) => [Number(k), String(v)] as [number, string])
        .filter(([k]) => Number.isFinite(k))
        .sort((a, b) => a[0] - b[0]),
    [constants?.defect_labels, sheetData?.defect_labels],
  );

  useEffect(() => {
    if (!open) return undefined;
    let cancelled = false;
    setErrors([]);

    if (mode === 'add') {
      setActiveZone(zone);
      setActiveSheet(sheet);
      setLocalSheetData(sheetData);
      setCode(sheetData?.next_code || bootstrapData?.next_code || '');
      const firstFree = sheetData?.free_shelves?.[0];
      const sp = sheetData?.shelf_prefix || '';
      setShelf(initialShelf || (firstFree ? `${sp}${firstFree}` : ''));
      setProduct('');
      setSide('');
      setBoardType('');
      setStatus('');
      setPcsStatus('');
      setSelectedDefects([]);
      setOtherDefectChecked(false);
      setOtherDefectText('');
      setLoadingRecord(false);
      return undefined;
    }

    if (!editId) return undefined;
    setLoadingRecord(true);
    void (async () => {
      try {
        const rec: BoardRecord = await fetchBoardById(editId);
        if (cancelled) return;
        setActiveZone(rec.zone || zone);
        setActiveSheet(rec.sheet || sheet);
        setCode(rec.code || '');
        setShelf(rec.shelf || '');
        setProduct(rec.product || '');
        setSide(rec.side || '');
        setBoardType(rec.board_type || '');
        setStatus(rec.status || '');
        setPcsStatus(rec.pcs_status || '');
        const parsed = parseDefectsString(rec.defects || '');
        setSelectedDefects(parsed.codes);
        setOtherDefectChecked(parsed.otherChecked);
        setOtherDefectText(parsed.otherText);

        if (rec.sheet && (rec.sheet !== sheetData?.sheet || rec.zone !== sheetData?.zone)) {
          try {
            const shRes = await fetchSheetData({ zone: rec.zone, sheet: rec.sheet });
            if (!cancelled && shRes.data) setLocalSheetData(shRes.data);
          } catch {
            if (!cancelled) setLocalSheetData(sheetData);
          }
        } else {
          setLocalSheetData(sheetData);
        }
      } catch (err) {
        if (!cancelled) {
          setErrors([
            err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลบอร์ดได้ / Failed to load record',
          ]);
        }
      } finally {
        if (!cancelled) setLoadingRecord(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, mode, editId, initialShelf, zone, sheet, sheetData, bootstrapData?.next_code]);

  if (!open) return null;

  const isClassLocked = otherNoClass.includes(pcsStatus);
  const showDefectPanel = !isClassLocked && (status === 'D' || status === 'GD');
  const freeByMag = localSheetData?.free_by_mag ?? {};
  const hasFreeShelves = (localSheetData?.free_shelves?.length ?? 0) > 0;
  const isMaxAdd = mode === 'add' && !hasFreeShelves && !initialShelf;

  const handleOtherChange = (nextVal: string) => {
    setPcsStatus(nextVal);
    if (otherNoClass.includes(nextVal)) {
      setStatus('');
      setSelectedDefects([]);
      setOtherDefectChecked(false);
      setOtherDefectText('');
    }
  };

  const toggleDefect = (defectCode: number) => {
    setSelectedDefects((prev) =>
      prev.includes(defectCode) ? prev.filter((c) => c !== defectCode) : [...prev, defectCode],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors([]);
    setSubmitting(true);
    try {
      const defectsPayload = showDefectPanel
        ? serializeDefects(selectedDefects, otherDefectChecked, otherDefectText)
        : '';

      const res = await saveBoard({
        id: mode === 'edit' ? editId : undefined,
        zone: activeZone,
        sheet: activeSheet,
        code: code.trim(),
        shelf: shelf.trim(),
        product: product.trim().toUpperCase(),
        side,
        board_type: boardType,
        status: isClassLocked ? '' : status,
        pcs_status: pcsStatus,
        defects: defectsPayload,
      });
      await onSaved();
      void showSuccessToast('บันทึกข้อมูลสำเร็จ', res.message || '');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
      } else {
        setErrors([err instanceof Error ? err.message : 'เกิดข้อผิดพลาดในการบันทึก / Save failed']);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!editId) return;
    const confirmed = await confirmAction({
      title: 'ลบรายการบอร์ด / Delete Board Record',
      text: `ต้องการลบรายการ ${code || shelf} ถาวรหรือไม่? การลบไม่สามารถย้อนกลับได้`,
      icon: 'warning',
      confirmButtonText: 'ยืนยันการลบ / Delete',
    });
    if (!confirmed) return;
    setSubmitting(true);
    try {
      const res = await deleteBoard(editId);
      await onDeleted();
      void showSuccessToast('ลบรายการสำเร็จ', res.message || '');
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
      } else {
        setErrors([err instanceof Error ? err.message : 'ลบรายการไม่สำเร็จ / Delete failed']);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const defectCount = selectedDefects.length + (otherDefectChecked ? 1 : 0);

  return (
    <dialog
      open
      className="modal modal-open z-[110]"
      onClick={onClose}
      aria-modal="true"
      aria-label={mode === 'edit' ? 'Edit Board Record' : 'Add Board Record'}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`modal-box bg-base-100 border border-base-300 shadow-2xl transition-all max-h-[92vh] overflow-y-auto ${
          showDefectPanel ? 'max-w-5xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div>
            <div className="flex items-center gap-2">
              <span className={`badge badge-sm font-mono ${mode === 'edit' ? 'badge-warning' : 'badge-primary'}`}>
                {mode === 'edit' ? 'EDIT' : 'INSERT'}
              </span>
              <h3 className="font-bold text-base">
                {mode === 'edit'
                  ? `แก้ไขข้อมูลบอร์ด / Edit Board (${code})`
                  : 'บันทึกข้อมูลบอร์ดใหม่ / Add New AOI Board'}
              </h3>
            </div>
            <p className="text-xs text-base-content/65 font-mono mt-0.5">
              {activeZone} / {activeSheet}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-circle btn-ghost"
            onClick={onClose}
            aria-label="Close"
          >
            <X size={16} />
          </button>
        </div>

        {loadingRecord ? (
          <div className="py-12 flex justify-center">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {errors.length > 0 ? (
              <div role="alert" className="alert alert-error text-xs items-start">
                <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                <ul className="list-disc pl-4 space-y-0.5">
                  {errors.map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className={`grid gap-5 ${showDefectPanel ? 'md:grid-cols-[1.15fr_0.85fr]' : 'grid-cols-1'}`}>
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="form-control w-full">
                    <span className="label-text text-xs font-semibold mb-1">
                      Number Code {mode === 'edit' ? '(แก้ไขได้ / Editable)' : '(Auto-Generated)'}
                    </span>
                    <input
                      type="text"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      readOnly={mode === 'add'}
                      className={`input input-bordered input-sm font-mono ${
                        mode === 'add' ? 'bg-base-200/70' : ''
                      }`}
                    />
                  </label>

                  <label className="form-control w-full">
                    <span className="label-text text-xs font-semibold mb-1">Shelf Slot *</span>
                    <select
                      aria-label="Shelf Slot"
                      value={shelf}
                      onChange={(e) => setShelf(e.target.value)}
                      required
                      disabled={isMaxAdd}
                      className="select select-bordered select-sm font-mono"
                    >
                      {isMaxAdd ? (
                        <option value="">Magazine is Max</option>
                      ) : (
                        <>
                          {shelf &&
                          !Object.values(freeByMag).some((list) =>
                            list.some((item) => item.shelf === shelf),
                          ) ? (
                            <option value={shelf}>{shelf} (Current / Selected)</option>
                          ) : null}
                          {Object.entries(freeByMag).map(([mg, items]) => (
                            <optgroup key={mg} label={`Magazine #${mg}`}>
                              {items.map((item) => (
                                <option key={item.shelf} value={item.shelf}>
                                  {item.shelf}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </>
                      )}
                    </select>
                  </label>
                </div>

                <label className="form-control w-full">
                  <span className="label-text text-xs font-semibold mb-1">Product Model *</span>
                  <input
                    type="text"
                    required
                    maxLength={40}
                    value={product}
                    onChange={(e) => setProduct(e.target.value)}
                    placeholder="NKGZ-248MS-0A"
                    className="input input-bordered input-sm font-mono uppercase"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="form-control w-full">
                    <span className="label-text text-xs font-semibold mb-1">Side *</span>
                    <select
                      aria-label="Side"
                      required
                      value={side}
                      onChange={(e) => setSide(e.target.value)}
                      className="select select-bordered select-sm"
                    >
                      <option value="">เลือก Side...</option>
                      {boardSides.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="form-control w-full">
                    <span className="label-text text-xs font-semibold mb-1">Board Type *</span>
                    <select
                      aria-label="Board Type"
                      required
                      value={boardType}
                      onChange={(e) => setBoardType(e.target.value)}
                      className="select select-bordered select-sm"
                    >
                      <option value="">เลือก Board Type...</option>
                      {boardTypes.map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="form-control">
                  <span className="label-text text-xs font-semibold mb-1">
                    Board Classification (ประเภทของงาน) *
                  </span>
                  <div className="grid grid-cols-3 gap-2" role="radiogroup">
                    {[
                      { val: 'G', label: 'Master [G]', tone: 'peer-checked:btn-success' },
                      { val: 'D', label: 'Master [D]', tone: 'peer-checked:btn-error' },
                      { val: 'GD', label: '[G+D] Mixed', tone: 'peer-checked:btn-warning' },
                    ].map((opt) => (
                      <label key={opt.val} className="cursor-pointer">
                        <input
                          type="radio"
                          name="board_status"
                          value={opt.val}
                          disabled={isClassLocked}
                          required={!isClassLocked}
                          checked={status === opt.val}
                          onChange={() => setStatus(opt.val)}
                          className="sr-only peer"
                        />
                        <div
                          className={`btn btn-sm w-full border ${
                            status === opt.val
                              ? opt.val === 'G'
                                ? 'btn-success'
                                : opt.val === 'D'
                                  ? 'btn-error'
                                  : 'btn-warning'
                              : 'btn-outline border-base-300'
                          } ${isClassLocked ? 'btn-disabled opacity-50' : ''}`}
                        >
                          {opt.label}
                        </div>
                      </label>
                    ))}
                  </div>
                  {isClassLocked ? (
                    <span className="text-[11px] text-warning mt-1">
                      ล็อกไว้ — ไม่ต้องเลือกเมื่อ Other เป็น {otherNoClass.join(' / ')}
                    </span>
                  ) : null}
                </div>

                <label className="form-control w-full">
                  <span className="label-text text-xs font-semibold mb-1">Other</span>
                  <select
                    aria-label="Other"
                    value={pcsStatus}
                    onChange={(e) => handleOtherChange(e.target.value)}
                    className="select select-bordered select-sm"
                  >
                    <option value="">-- ไม่มี / None --</option>
                    {otherOptions.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {showDefectPanel ? (
                <div className="rounded-xl border border-error/30 bg-error/5 p-3.5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-xs text-error">
                      <Bug size={15} />
                      <span>Select Defects / เลือกข้อบกพร่อง ({defectCount})</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDefects([]);
                        setOtherDefectChecked(false);
                        setOtherDefectText('');
                      }}
                      className="btn btn-ghost btn-xs gap-1"
                    >
                      <RotateCcw size={12} />
                      ล้าง
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-1">
                    {defectLabels.map(([dCode, dLabel]) => {
                      const checked = selectedDefects.includes(dCode);
                      return (
                        <label
                          key={dCode}
                          className={`flex items-center gap-2 p-2 rounded-lg border text-xs cursor-pointer transition ${
                            checked
                              ? 'bg-error/15 border-error/50 font-semibold'
                              : 'bg-base-100 border-base-300 hover:border-base-content/30'
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="checkbox checkbox-xs checkbox-error"
                            checked={checked}
                            onChange={() => toggleDefect(dCode)}
                          />
                          <span className="font-mono font-bold text-error">{dCode}.</span>
                          <span className="truncate">{dLabel}</span>
                        </label>
                      );
                    })}
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-error/20">
                    <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        className="checkbox checkbox-xs checkbox-warning"
                        checked={otherDefectChecked}
                        onChange={(e) => setOtherDefectChecked(e.target.checked)}
                      />
                      <span>OTHER (ข้อบกพร่องอื่นๆ)</span>
                    </label>
                    <textarea
                      rows={2}
                      value={otherDefectText}
                      onChange={(e) => {
                        setOtherDefectText(e.target.value);
                        if (e.target.value.trim() && !otherDefectChecked) {
                          setOtherDefectChecked(true);
                        }
                      }}
                      placeholder="ระบุรายละเอียด Other..."
                      disabled={!otherDefectChecked && !otherDefectText}
                      className="textarea textarea-bordered textarea-xs w-full"
                    />
                  </div>
                </div>
              ) : null}
            </div>

            <div className="modal-action pt-3 border-t border-base-300 justify-between">
              <div>
                {mode === 'edit' ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleDelete}
                    className="btn btn-error btn-outline btn-sm gap-1.5"
                  >
                    <Trash2 size={14} />
                    ลบรายการ / Delete
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-2">
                <button type="button" onClick={onClose} className="btn btn-ghost btn-sm">
                  ยกเลิก / Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || isMaxAdd}
                  className="btn btn-primary btn-sm gap-1.5"
                >
                  {submitting ? (
                    <span className="loading loading-spinner loading-xs" />
                  ) : mode === 'edit' ? (
                    <Save size={14} />
                  ) : (
                    <CheckCircle2 size={14} />
                  )}
                  บันทึก / Save
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </dialog>
  );
};

export default BoardFormModal;
