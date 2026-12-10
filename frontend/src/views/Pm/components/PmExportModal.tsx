import { useEffect, useState } from 'react';
import { FileDown, FileSpreadsheet, FileText, TriangleAlert, X } from 'lucide-react';
import { getPmExport, pmBoardExportUrl } from '@/aoi/api/endpoints';
import type { PmExportDocument, PmRow } from '@/aoi/types';
import { ModalShell } from '@/pages/ComponentGlobal/Modal/ModalShell';

type Props = {
  row: PmRow | null;
  onClose: () => void;
};

export default function PmExportModal({ row, onClose }: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [doc, setDoc] = useState<PmExportDocument | null>(null);

  useEffect(() => {
    if (!row) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    setDoc(null);

    getPmExport(row.board_id)
      .then((res) => {
        if (cancelled) return;
        if (!res.success || !res.document) {
          throw new Error(res.errors?.[0] || res.error || res.message || 'ไม่สามารถเตรียมข้อมูลเอกสาร PM ได้');
        }
        setDoc(res.document);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'ไม่สามารถเตรียมข้อมูลเอกสาร PM ได้');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [row]);

  if (!row) return null;

  return (
    <ModalShell titleId="pm-export-title" onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 id="pm-export-title" className="text-lg font-bold text-base-content flex items-center gap-2">
            <FileDown size={20} className="text-primary" />
            <span>Export เอกสารสำหรับเซ็น PM</span>
          </h2>
          <p className="mt-0.5 text-xs text-base-content/75">
            ฟอร์มเอกสารมาตรฐาน QF-P1-PDS-1277 REV.1 (.xlsx) พร้อมพิมพ์สำหรับนำไปเซ็นรับรอง
          </p>
        </div>
        <button type="button" onClick={onClose} className="btn btn-sm btn-circle btn-ghost" aria-label="ปิดหน้าต่าง">
          <X size={16} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-base-content/70">
          <span className="loading loading-spinner loading-sm" />
          <span>กำลังเตรียมข้อมูลเอกสาร...</span>
        </div>
      ) : error ? (
        <div role="alert" className="alert alert-error text-sm">
          <TriangleAlert size={18} />
          <span>{error}</span>
        </div>
      ) : doc ? (
        <div className="flex flex-col gap-3.5">
          <div className="rounded-2xl border border-base-300 bg-base-100 p-4 text-sm">
            <div className="flex items-center justify-between border-b border-base-200 pb-2.5">
              <div className="flex items-center gap-2 font-bold text-base-content">
                <FileText size={16} className="text-primary" />
                <span>QF-P1-PDS-1277 REV.1 — AOI Board PM Sheet</span>
              </div>
              <span className="badge badge-primary font-mono font-bold">Next PM {doc.pm.cycle_display}</span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3">
              <div>
                <div className="text-base-content/60">Number Code</div>
                <div className="font-mono font-bold text-base-content">{doc.board.code}</div>
              </div>
              <div>
                <div className="text-base-content/60">Product Name</div>
                <div className="font-semibold text-base-content">{doc.board.product}</div>
              </div>
              <div>
                <div className="text-base-content/60">Size Board / Shelf</div>
                <div className="font-medium text-base-content">
                  {doc.board.sheet} ({doc.board.shelf})
                </div>
              </div>
              <div>
                <div className="text-base-content/60">Issue Master Date</div>
                <div className="font-medium text-base-content">{doc.board.created_at.slice(0, 10) || '-'}</div>
              </div>
              <div>
                <div className="text-base-content/60">Last PM</div>
                <div className="font-medium text-base-content">
                  {doc.pm.last_pm_at ? `${doc.pm.last_pm_at.slice(0, 10)} (${doc.pm.last_pm_by || '-'})` : 'ยังไม่เคยทำ PM'}
                </div>
              </div>
              <div>
                <div className="text-base-content/60">Process</div>
                <div className="font-medium text-base-content">AOI</div>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex items-center justify-end gap-2 pt-1">
        <button type="button" onClick={onClose} className="btn btn-sm btn-ghost">
          ปิด
        </button>
        {doc ? (
          <a
            href={pmBoardExportUrl(row.board_id)}
            download
            onClick={onClose}
            data-testid="pm-single-download-link"
            className="btn btn-sm btn-success gap-1.5"
          >
            <FileSpreadsheet size={15} />
            <span>ดาวน์โหลด .xlsx (QF-P1-PDS-1277)</span>
          </a>
        ) : null}
      </div>
    </ModalShell>
  );
}
