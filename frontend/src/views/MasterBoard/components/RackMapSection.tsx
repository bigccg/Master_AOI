import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Boxes, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import type { SheetDataPayload } from '@/types/board';
import { addMagazine } from '@/utility/Service/API/boardsApi';
import { showApiError, showSuccessToast } from '@/utility/Sweet_alert/alerts';

export interface RackMapSectionProps {
  sheetData: SheetDataPayload;
  rackPerPage?: number;
  insertBlockedReason?: string;
  onSelectEmptyShelf: (shelf: string, shelfNo: number) => void;
  onEditBoard: (id: number) => void;
  onMagazineAdded: () => Promise<void> | void;
}

const CELL_STYLES: Record<string, string> = {
  G: 'bg-emerald-600 text-white border-emerald-700',
  D: 'bg-red-600 text-white border-red-700',
  GD: 'bg-amber-400 text-slate-900 border-amber-500',
  Bare: 'bg-sky-500 text-white border-sky-600',
  'Bad Mark': 'bg-violet-600 text-white border-violet-700',
};

const RackMapSection: React.FC<RackMapSectionProps> = ({
  sheetData,
  rackPerPage = 6,
  insertBlockedReason = '',
  onSelectEmptyShelf,
  onEditBoard,
  onMagazineAdded,
}) => {
  const { rack, shelf_prefix: sp, zone, sheet } = sheetData;
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [magPage, setMagPage] = useState(1);

  useEffect(() => {
    setMagPage(1);
    setConfirmOpen(false);
  }, [zone, sheet]);

  const magazines = useMemo(() => rack.magazines ?? [], [rack.magazines]);
  const totalPages = Math.max(1, Math.ceil(magazines.length / rackPerPage));
  const safeMagPage = Math.min(magPage, totalPages);

  const visibleMagazines = useMemo(() => {
    const start = (safeMagPage - 1) * rackPerPage;
    return magazines.slice(start, start + rackPerPage);
  }, [magazines, safeMagPage, rackPerPage]);

  const handleConfirmAddMag = async () => {
    setAdding(true);
    try {
      const res = await addMagazine({
        zone,
        sheet,
        magazines: rack.mag_count,
      });
      setConfirmOpen(false);
      await onMagazineAdded();
      try {
        void showSuccessToast('เพิ่ม Magazine สำเร็จ', res.message || '');
      } catch {
        // Ignore toast errors after mutation succeeds
      }
    } catch (err) {
      await showApiError(err, 'เพิ่ม Magazine ไม่สำเร็จ');
    } finally {
      setAdding(false);
    }
  };

  return (
    <section className="card bg-base-100 border border-base-300 border-t-4 border-t-primary shadow-sm">
      <div className="card-body p-4 gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-base-300">
          <div className="flex items-center gap-2">
            <Boxes size={16} className="text-primary" />
            <h2 className="text-xs font-bold uppercase tracking-wider text-base-content/85">
              Shelf Rack Physical Map: Rack {sp} (ตารางชั้นวางจริงของ Magazine)
            </h2>
            <span className="badge badge-outline badge-sm font-mono">
              {rack.used_shelves}/{rack.capacity}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[11px] text-base-content/70">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-emerald-600" /> Good (G)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-red-600" /> Defect (D)
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-amber-400" /> G+D
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-sky-500" /> Bare
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-violet-600" /> Bad Mark
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded bg-base-200 border border-base-300" /> Empty
            </span>
          </div>
        </div>

        {rack.is_max ? (
          <div
            role="alert"
            className="alert alert-error alert-soft border border-error/30 py-2.5 flex flex-wrap justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle size={16} />
              <span>
                Magazine is Max — ชั้นวาง Shelf {sp}1-{sp}
                {rack.capacity} เต็มทั้งหมดแล้ว กรุณาเพิ่ม Magazine เพื่อเปิดชั้นวางใหม่
              </span>
            </div>

            {rack.can_add_mag ? (
              !confirmOpen ? (
                <button
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  className="btn btn-xs sm:btn-sm btn-error btn-outline gap-1"
                >
                  <Plus size={14} />
                  เพิ่ม Magazine / Add Magazine
                </button>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span>
                    เพิ่ม Magazine #{rack.mag_count + 1} (Shelf {sp}
                    {rack.next_range[0]}-{sp}
                    {rack.next_range[1]})?
                  </span>
                  <button
                    type="button"
                    disabled={adding}
                    onClick={handleConfirmAddMag}
                    className="btn btn-xs btn-error"
                  >
                    {adding ? <span className="loading loading-spinner loading-xs" /> : null}
                    ยืนยัน / Confirm
                  </button>
                  <button
                    type="button"
                    disabled={adding}
                    onClick={() => setConfirmOpen(false)}
                    className="btn btn-xs btn-ghost"
                  >
                    ยกเลิก / Cancel
                  </button>
                </div>
              )
            ) : (
              <span className="opacity-80">{rack.add_mag_note || 'ถึงจำนวนสูงสุดแล้ว'}</span>
            )}
          </div>
        ) : null}

        <div className="grid gap-3 grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3">
          {visibleMagazines.map((mg) => (
            <div
              key={mg.mag}
              className={`rounded-xl border p-3 bg-base-200/35 ${
                mg.full ? 'border-error/40' : 'border-base-300'
              }`}
            >
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold">
                  {mg.title} = {sp}
                  {mg.from}-{sp}
                  {mg.to}
                </h3>
                <span
                  className={`text-[11px] font-mono ${
                    mg.full ? 'text-error font-bold' : 'text-base-content/60'
                  }`}
                >
                  {mg.used}/{mg.to - mg.from + 1}
                  {mg.full ? ' · Full' : ''}
                </span>
              </div>

              <div className="grid grid-cols-10 gap-1 font-mono text-center">
                {mg.shelves.map((slot) => {
                  if (slot.occupied && slot.data) {
                    const cellKey =
                      slot.data.pcs_status === 'Bare' || slot.data.pcs_status === 'Bad Mark'
                        ? slot.data.pcs_status
                        : slot.data.status;
                    const cls = CELL_STYLES[cellKey] || 'bg-slate-600 text-white border-slate-700';
                    const tip = `${slot.shelf} · ${slot.data.code} · ${slot.data.product} · ${cellKey}`;
                    return (
                      <button
                        key={slot.no}
                        type="button"
                        title={tip}
                        onClick={() => onEditBoard(slot.data!.id)}
                        className={`h-7 flex items-center justify-center rounded border text-[11px] font-semibold cursor-pointer hover:ring-2 hover:ring-primary transition ${cls}`}
                      >
                        {slot.shelf}
                      </button>
                    );
                  }
                  const addDisabled = Boolean(insertBlockedReason);
                  return (
                    <button
                      key={slot.no}
                      type="button"
                      disabled={addDisabled}
                      title={addDisabled ? insertBlockedReason : `${slot.shelf} · Empty`}
                      onClick={() => onSelectEmptyShelf(slot.shelf, slot.no)}
                      className={`h-7 flex items-center justify-center rounded text-[11px] bg-base-100 text-base-content/45 border border-base-300 transition ${
                        addDisabled
                          ? 'opacity-60 cursor-not-allowed'
                          : 'hover:border-primary hover:text-primary cursor-pointer'
                      }`}
                    >
                      {slot.shelf}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>

        {totalPages > 1 ? (
          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              disabled={safeMagPage <= 1}
              onClick={() => setMagPage((p) => Math.max(1, p - 1))}
              className="btn btn-xs btn-ghost gap-1"
            >
              <ChevronLeft size={14} /> Prev
            </button>
            <span className="text-xs font-mono">
              Mag Page {safeMagPage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safeMagPage >= totalPages}
              onClick={() => setMagPage((p) => Math.min(totalPages, p + 1))}
              className="btn btn-xs btn-ghost gap-1"
            >
              Next <ChevronRight size={14} />
            </button>
          </div>
        ) : null}
      </div>
    </section>
  );
};

export default RackMapSection;
