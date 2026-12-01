import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  GripVertical,
  Layers,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useBootstrap } from '@/context/BootstrapContext';
import type {
  TopologyApiResponse,
  TopologyManagerData,
  TopologyManagerSheet,
  TopologyManagerZone,
} from '@/types/topology';
import {
  applyTopologyAction,
  fetchTopologyManager,
  reorderSheets,
} from '@/utility/Service/API/topologyApi';
import { ApiError } from '@/utility/Service/API/apiClient';
import { confirmAction, showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface TopologyManagerModalProps {
  open: boolean;
  onClose: () => void;
  onTopologyChanged: () => Promise<void> | void;
}

type FormState =
  | null
  | {
      kind: 'zone';
      mode: 'create' | 'edit';
      zone_key: string;
      label: string;
      short_label: string;
      sort_order: string;
    }
  | {
      kind: 'sheet';
      mode: 'create' | 'edit';
      sheet_key: string;
      zone_key: string;
      label: string;
      shelf_prefix: string;
      dot_color: string;
      sort_order: string;
      move_blocked_reason?: string | null;
    };

const DOT_SWATCH: Record<string, string> = {
  emerald: 'bg-emerald-500',
  blue: 'bg-blue-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  purple: 'bg-purple-500',
  cyan: 'bg-cyan-500',
  teal: 'bg-teal-500',
  indigo: 'bg-indigo-500',
  orange: 'bg-orange-500',
  slate: 'bg-slate-400',
};

const TopologyManagerModal: React.FC<TopologyManagerModalProps> = ({
  open,
  onClose,
  onTopologyChanged,
}) => {
  const { applyTopology } = useBootstrap();
  const [managerData, setManagerData] = useState<TopologyManagerData | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(null);
  const [formErrors, setFormErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [dragKey, setDragKey] = useState<{ zoneKey: string; sheetKey: string } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetchTopologyManager();
      setManagerData(res.data);
      if (res.topology) applyTopology(res.topology);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'โหลดรายการโซนและ Shelf ไม่สำเร็จ / Failed to load topology',
      );
    } finally {
      setLoading(false);
    }
  }, [applyTopology]);

  useEffect(() => {
    if (!open) return;
    setForm(null);
    setFormErrors([]);
    setFieldErrors({});
    void loadData();
  }, [open, loadData]);

  if (!open) return null;

  const afterMutation = async (res: TopologyApiResponse) => {
    setManagerData(res.data);
    if (res.topology) applyTopology(res.topology);
    await onTopologyChanged();
    if (res.message) void showSuccessToast('สำเร็จ', res.message);
  };

  const handleToggleActive = async (
    kind: 'zone' | 'sheet',
    key: string,
    currentlyActive: boolean,
    reason?: string | null,
  ) => {
    if (reason) {
      await showApiError(new Error(reason), 'ไม่สามารถดำเนินการได้');
      return;
    }
    const confirmed = await confirmAction({
      title: currentlyActive
        ? `ปิดใช้งาน ${kind === 'zone' ? 'โซน' : 'Shelf'} ${key}?`
        : `เปิดใช้งาน ${kind === 'zone' ? 'โซน' : 'Shelf'} ${key}?`,
      text: currentlyActive
        ? 'รายการเดิมยังดู แก้ไข และส่งออกได้ แต่จะซ่อนจากตัวเลือกและเพิ่มรายการใหม่ไม่ได้'
        : 'เปิดให้เลือกและเพิ่มรายการใหม่ได้ตามปกติ',
      confirmButtonText: currentlyActive ? 'ปิดใช้งาน / Disable' : 'เปิดใช้งาน / Enable',
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      const action = kind === 'zone' ? 'zone_update' : 'sheet_update';
      const keyField = kind === 'zone' ? 'zone_key' : 'sheet_key';
      const res = await applyTopologyAction(action, {
        [keyField]: key,
        is_active: currentlyActive ? 0 : 1,
      });
      await afterMutation(res);
    } catch (err) {
      await showApiError(err, 'อัปเดตสถานะไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (
    kind: 'zone' | 'sheet',
    key: string,
    reason?: string | null,
  ) => {
    if (reason) {
      await showApiError(new Error(reason), 'ไม่สามารถลบได้');
      return;
    }
    const confirmed = await confirmAction({
      title: `ลบ ${kind === 'zone' ? 'โซน' : 'Shelf'} ${key} ถาวร?`,
      text: 'ไม่มีข้อมูลบอร์ดผูกอยู่ การลบไม่สามารถย้อนกลับได้',
      icon: 'warning',
      confirmButtonText: 'ลบถาวร / Delete',
    });
    if (!confirmed) return;

    setBusy(true);
    try {
      const action = kind === 'zone' ? 'zone_delete' : 'sheet_delete';
      const keyField = kind === 'zone' ? 'zone_key' : 'sheet_key';
      const res = await applyTopologyAction(action, { [keyField]: key });
      await afterMutation(res);
    } catch (err) {
      await showApiError(err, 'ลบไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const handleReorder = async (zone: TopologyManagerZone, nextOrder: string[]) => {
    setBusy(true);
    try {
      const res = await reorderSheets(zone.key, nextOrder);
      await afterMutation(res);
    } catch (err) {
      await showApiError(err, 'จัดลำดับไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };

  const moveSheet = (zone: TopologyManagerZone, idx: number, dir: -1 | 1) => {
    const keys = zone.sheets.map((s) => s.key);
    const target = idx + dir;
    if (target < 0 || target >= keys.length) return;
    const copy = [...keys];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    void handleReorder(zone, copy);
  };

  const handleDropSheet = (zone: TopologyManagerZone, targetSheetKey: string) => {
    if (!dragKey || dragKey.zoneKey !== zone.key || dragKey.sheetKey === targetSheetKey) {
      setDragKey(null);
      return;
    }
    const keys = zone.sheets.map((s) => s.key);
    const fromIdx = keys.indexOf(dragKey.sheetKey);
    const toIdx = keys.indexOf(targetSheetKey);
    setDragKey(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...keys];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    void handleReorder(zone, copy);
  };

  const openZoneCreate = () => {
    setFormErrors([]);
    setFieldErrors({});
    setForm({
      kind: 'zone',
      mode: 'create',
      zone_key: '',
      label: '',
      short_label: '',
      sort_order: '',
    });
  };

  const openZoneEdit = (z: TopologyManagerZone) => {
    setFormErrors([]);
    setFieldErrors({});
    setForm({
      kind: 'zone',
      mode: 'edit',
      zone_key: z.key,
      label: z.label,
      short_label: z.short_label,
      sort_order: String(z.sort_order),
    });
  };

  const openSheetCreate = (zoneKey: string) => {
    const firstDot = managerData?.palette?.[0]?.value || 'emerald';
    setFormErrors([]);
    setFieldErrors({});
    setForm({
      kind: 'sheet',
      mode: 'create',
      sheet_key: '',
      zone_key: zoneKey,
      label: '',
      shelf_prefix: '',
      dot_color: firstDot,
      sort_order: '',
    });
  };

  const openSheetEdit = (z: TopologyManagerZone, s: TopologyManagerSheet) => {
    setFormErrors([]);
    setFieldErrors({});
    setForm({
      kind: 'sheet',
      mode: 'edit',
      sheet_key: s.key,
      zone_key: z.key,
      label: s.label,
      shelf_prefix: s.prefix,
      dot_color: s.dot,
      sort_order: String(s.sort_order),
      move_blocked_reason: s.guards.move,
    });
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setFormErrors([]);
    setFieldErrors({});
    try {
      const action = `${form.kind}_${form.mode === 'create' ? 'create' : 'update'}` as
        | 'zone_create'
        | 'zone_update'
        | 'sheet_create'
        | 'sheet_update';

      const fields: Record<string, unknown> =
        form.kind === 'zone'
          ? {
              zone_key: form.zone_key.trim(),
              label: form.label.trim(),
              short_label: form.short_label.trim(),
              ...(form.sort_order.trim() !== '' ? { sort_order: Number(form.sort_order) } : {}),
            }
          : {
              zone_key: form.zone_key.trim(),
              sheet_key: form.sheet_key.trim(),
              label: form.label.trim(),
              shelf_prefix: form.shelf_prefix.trim().toUpperCase(),
              dot_color: form.dot_color,
              ...(form.sort_order.trim() !== '' ? { sort_order: Number(form.sort_order) } : {}),
            };

      const res = await applyTopologyAction(action, fields);
      setForm(null);
      await afterMutation(res);
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.fieldErrors ?? {});
        setFormErrors(err.errors);
      } else {
        setFormErrors([err instanceof Error ? err.message : 'Save failed']);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      open
      className="modal modal-open z-[115]"
      onClick={onClose}
      aria-modal="true"
      aria-label="Zone and Sheet Manager"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-box max-w-4xl bg-base-100 border border-base-300 shadow-2xl max-h-[90vh] overflow-y-auto space-y-4"
      >
        <div className="flex items-center justify-between pb-3 border-b border-base-300">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-primary/15 text-primary">
              <Layers size={20} />
            </div>
            <div>
              <h3 className="font-bold text-base">
                Zone & Shelf Manager / จัดการโซนและชั้นวาง
              </h3>
              {managerData ? (
                <p className="text-xs text-base-content/65 font-mono">
                  {managerData.totals.zones} zones · {managerData.totals.sheets} shelves ·{' '}
                  {managerData.totals.records.toLocaleString()} records
                </p>
              ) : null}
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading || busy}
              className="btn btn-ghost btn-xs gap-1"
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn btn-sm btn-circle btn-ghost"
              aria-label="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {loading && !managerData ? (
          <div className="py-12 flex justify-center">
            <span className="loading loading-spinner loading-lg text-primary" />
          </div>
        ) : loadError ? (
          <div role="alert" className="alert alert-error text-xs justify-between">
            <span>{loadError}</span>
            <button type="button" onClick={() => void loadData()} className="btn btn-xs">
              ลองใหม่ / Retry
            </button>
          </div>
        ) : form ? (
          <form onSubmit={handleFormSubmit} className="space-y-4 p-4 rounded-xl bg-base-200/50 border border-base-300">
            <div className="flex items-center justify-between">
              <h4 className="font-bold text-sm">
                {form.kind === 'zone'
                  ? form.mode === 'create'
                    ? 'เพิ่มโซนใหม่ / Add Zone'
                    : `แก้ไขโซน ${form.zone_key}`
                  : form.mode === 'create'
                    ? `เพิ่ม Shelf ใหม่ในโซน ${form.zone_key}`
                    : `แก้ไข Shelf ${form.sheet_key}`}
              </h4>
              <button
                type="button"
                onClick={() => setForm(null)}
                className="btn btn-xs btn-ghost"
              >
                กลับรายการ / Back
              </button>
            </div>

            {formErrors.length > 0 ? (
              <div role="alert" className="alert alert-error text-xs">
                <ul className="list-disc pl-4">
                  {formErrors.map((msg, idx) => (
                    <li key={idx}>{msg}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {form.kind === 'zone' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="form-control">
                  <span className="label-text text-xs font-semibold mb-1">Zone Key *</span>
                  <input
                    type="text"
                    required
                    disabled={form.mode === 'edit'}
                    value={form.zone_key}
                    onChange={(e) => setForm({ ...form, zone_key: e.target.value })}
                    placeholder="Plant2_SMT"
                    className="input input-bordered input-sm font-mono"
                  />
                  {fieldErrors.zone_key ? (
                    <span className="text-error mt-1">{fieldErrors.zone_key}</span>
                  ) : null}
                </label>

                <label className="form-control">
                  <span className="label-text text-xs font-semibold mb-1">Display Label *</span>
                  <input
                    type="text"
                    required
                    value={form.label}
                    onChange={(e) => setForm({ ...form, label: e.target.value })}
                    className="input input-bordered input-sm"
                  />
                  {fieldErrors.label ? <span className="text-error mt-1">{fieldErrors.label}</span> : null}
                </label>

                <label className="form-control">
                  <span className="label-text text-xs font-semibold mb-1">Short Label</span>
                  <input
                    type="text"
                    value={form.short_label}
                    onChange={(e) => setForm({ ...form, short_label: e.target.value })}
                    className="input input-bordered input-sm"
                  />
                  {fieldErrors.short_label ? (
                    <span className="text-error mt-1">{fieldErrors.short_label}</span>
                  ) : null}
                </label>

                <label className="form-control">
                  <span className="label-text text-xs font-semibold mb-1">Sort Order</span>
                  <input
                    type="number"
                    min={0}
                    max={managerData?.rules?.order_max ?? 9999}
                    value={form.sort_order}
                    onChange={(e) => setForm({ ...form, sort_order: e.target.value })}
                    className="input input-bordered input-sm font-mono"
                  />
                </label>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="form-control">
                    <span className="label-text text-xs font-semibold mb-1">Zone *</span>
                    <select
                      value={form.zone_key}
                      disabled={Boolean(form.move_blocked_reason)}
                      onChange={(e) => setForm({ ...form, zone_key: e.target.value })}
                      className="select select-bordered select-sm"
                    >
                      {(managerData?.zones ?? [])
                        .filter((z) => z.is_active || z.key === form.zone_key)
                        .map((z) => (
                          <option key={z.key} value={z.key}>
                            {z.label} ({z.key})
                          </option>
                        ))}
                    </select>
                  </label>

                  <label className="form-control">
                    <span className="label-text text-xs font-semibold mb-1">Sheet Key *</span>
                    <input
                      type="text"
                      required
                      disabled={form.mode === 'edit'}
                      value={form.sheet_key}
                      onChange={(e) => setForm({ ...form, sheet_key: e.target.value })}
                      placeholder="D400_Gen"
                      className="input input-bordered input-sm font-mono"
                    />
                    {fieldErrors.sheet_key ? (
                      <span className="text-error mt-1">{fieldErrors.sheet_key}</span>
                    ) : null}
                  </label>

                  <label className="form-control">
                    <span className="label-text text-xs font-semibold mb-1">Tab Label *</span>
                    <input
                      type="text"
                      required
                      value={form.label}
                      onChange={(e) => setForm({ ...form, label: e.target.value })}
                      className="input input-bordered input-sm"
                    />
                    {fieldErrors.label ? (
                      <span className="text-error mt-1">{fieldErrors.label}</span>
                    ) : null}
                  </label>

                  <label className="form-control">
                    <span className="label-text text-xs font-semibold mb-1">
                      Shelf Prefix (1-3 Uppercase) *
                    </span>
                    <input
                      type="text"
                      required
                      maxLength={3}
                      value={form.shelf_prefix}
                      onChange={(e) =>
                        setForm({ ...form, shelf_prefix: e.target.value.toUpperCase() })
                      }
                      placeholder="B"
                      className="input input-bordered input-sm font-mono uppercase"
                    />
                    {fieldErrors.shelf_prefix ? (
                      <span className="text-error mt-1">{fieldErrors.shelf_prefix}</span>
                    ) : null}
                  </label>
                </div>

                <div>
                  <span className="label-text text-xs font-semibold block mb-1.5">Dot Color</span>
                  <div className="flex flex-wrap gap-2">
                    {(managerData?.palette ?? []).map((p) => (
                      <label
                        key={p.value}
                        className={`btn btn-xs gap-1.5 ${
                          form.dot_color === p.value
                            ? 'btn-primary'
                            : 'btn-ghost border border-base-300'
                        }`}
                      >
                        <input
                          type="radio"
                          name="dot_color"
                          className="sr-only"
                          checked={form.dot_color === p.value}
                          onChange={() => setForm({ ...form, dot_color: p.value })}
                        />
                        <span
                          className={`w-2.5 h-2.5 rounded-full ${
                            DOT_SWATCH[p.value] || DOT_SWATCH.slate
                          }`}
                        />
                        <span>{p.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setForm(null)} className="btn btn-sm btn-ghost">
                ยกเลิก / Cancel
              </button>
              <button type="submit" disabled={busy} className="btn btn-sm btn-primary gap-1.5">
                {busy ? <span className="loading loading-spinner loading-xs" /> : <Save size={14} />}
                บันทึก / Save
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button type="button" onClick={openZoneCreate} className="btn btn-primary btn-sm gap-1.5">
                <Plus size={14} />
                เพิ่มโซน / Add Zone
              </button>
            </div>

            {(managerData?.zones ?? []).map((z) => (
              <div
                key={z.key}
                className="rounded-xl border border-base-300 bg-base-200/35 p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm">{z.label}</span>
                    <span className="badge badge-ghost badge-sm font-mono">{z.key}</span>
                    {z.is_default ? (
                      <span className="badge badge-info badge-sm">Default</span>
                    ) : null}
                    <span
                      className={`badge badge-sm ${
                        z.is_active ? 'badge-success' : 'badge-warning'
                      }`}
                    >
                      {z.is_active ? 'Active' : 'Disabled'}
                    </span>
                    <span className="text-xs font-mono text-base-content/60">
                      {z.records} records
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      disabled={!z.is_active || busy}
                      title={!z.is_active ? 'เปิดใช้งานโซนก่อนเพิ่ม Shelf' : 'Add Shelf'}
                      onClick={() => openSheetCreate(z.key)}
                      className="btn btn-xs btn-primary btn-outline gap-1"
                    >
                      <Plus size={12} /> Add Shelf
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => openZoneEdit(z)}
                      className="btn btn-xs btn-ghost gap-1"
                    >
                      <Pencil size={12} /> Edit
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      title={z.is_active ? z.guards.deactivate || 'Disable zone' : z.guards.activate || 'Enable zone'}
                      onClick={() =>
                        void handleToggleActive(
                          'zone',
                          z.key,
                          z.is_active,
                          z.is_active ? z.guards.deactivate : z.guards.activate,
                        )
                      }
                      className={`btn btn-xs gap-1 ${
                        (z.is_active ? z.guards.deactivate : z.guards.activate)
                          ? 'btn-ghost opacity-50'
                          : 'btn-ghost'
                      }`}
                    >
                      <Power size={12} /> {z.is_active ? 'Disable' : 'Enable'}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      title={z.guards.delete || 'Delete zone'}
                      onClick={() => void handleDelete('zone', z.key, z.guards.delete)}
                      className={`btn btn-xs text-error gap-1 ${
                        z.guards.delete ? 'btn-ghost opacity-45' : 'btn-ghost'
                      }`}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {z.sheets.length === 0 ? (
                  <p className="text-xs text-base-content/60 pl-1">
                    ยังไม่มี Shelf ในโซนนี้ / No shelves yet
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {z.sheets.map((s, idx) => (
                      <div
                        key={s.key}
                        draggable={!busy}
                        onDragStart={() => setDragKey({ zoneKey: z.key, sheetKey: s.key })}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => handleDropSheet(z, s.key)}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-base-100 border border-base-300 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <GripVertical size={14} className="opacity-45 cursor-grab shrink-0" />
                          <span
                            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                              DOT_SWATCH[s.dot] || DOT_SWATCH.slate
                            }`}
                          />
                          <span className="font-semibold truncate">{s.label}</span>
                          <span className="badge badge-ghost badge-xs font-mono">
                            {s.key} ({s.prefix}*)
                          </span>
                          <span className="text-[11px] font-mono text-base-content/60">
                            {s.records} rec · {s.magazines} Mag
                          </span>
                          {!s.is_active ? (
                            <span className="badge badge-warning badge-xs">Disabled</span>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            disabled={idx === 0 || busy}
                            onClick={() => moveSheet(z, idx, -1)}
                            title="Move Up"
                            className="btn btn-ghost btn-xs btn-square"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === z.sheets.length - 1 || busy}
                            onClick={() => moveSheet(z, idx, 1)}
                            title="Move Down"
                            className="btn btn-ghost btn-xs btn-square"
                          >
                            <ArrowDown size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => openSheetEdit(z, s)}
                            title="Edit Shelf"
                            className="btn btn-ghost btn-xs"
                          >
                            <Pencil size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            title={
                              s.is_active
                                ? s.guards.deactivate || 'Disable shelf'
                                : s.guards.activate || 'Enable shelf'
                            }
                            onClick={() =>
                              void handleToggleActive(
                                'sheet',
                                s.key,
                                s.is_active,
                                s.is_active ? s.guards.deactivate : s.guards.activate,
                              )
                            }
                            className={`btn btn-ghost btn-xs ${
                              (s.is_active ? s.guards.deactivate : s.guards.activate)
                                ? 'opacity-45'
                                : ''
                            }`}
                          >
                            <Power size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            title={s.guards.delete || 'Delete shelf'}
                            onClick={() => void handleDelete('sheet', s.key, s.guards.delete)}
                            className={`btn btn-ghost btn-xs text-error ${
                              s.guards.delete ? 'opacity-45' : ''
                            }`}
                          >
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </dialog>
  );
};

export default TopologyManagerModal;
