// The Master Board part of AOI components/layout/app-header.php: the zone
// badge ("โซน: …") and the page buttons — Export Station and Add Board.
// (The app title and admin control live in the template's app bar;
// "Import Excel" is not carried over: this app has no Import Station.)
// The Add Board button is disabled with AOI's reason (insertBlockedReason)
// wherever a new record would be refused (Review Focus 5).
// Export Station opens in Task 5, the board modal in Task 4 (onExportStation, onAddBoard).
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import { FileSpreadsheet, Layers, Plus } from 'lucide-react';

type Props = {
  zoneLabel: string;
  sheet: string;
  blockedReason: string;
  onExportStation?: () => void;
  onAddBoard?: () => void;
};

export default function BoardHeader({ zoneLabel, sheet, blockedReason, onExportStation, onAddBoard }: Props) {
  const blocked = blockedReason !== '';
  const addTitle = blocked ? blockedReason : `เพิ่มข้อมูลบอร์ดลงใน Shelf ${sheet} / Add board record to ${sheet}`;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Chip
        id="header-zone-badge"
        size="small"
        color="success"
        variant="outlined"
        icon={<Layers size={13} aria-hidden="true" />}
        label={<span id="header-zone-text">{`โซน: ${zoneLabel}`}</span>}
        sx={{ fontWeight: 600, '& .MuiChip-icon': { color: 'inherit' } }}
      />
      <div className="flex items-center gap-2 shrink-0">
        <Button
          id="export-btn"
          size="small"
          variant="outlined"
          color="inherit"
          aria-haspopup="dialog"
          aria-controls="export-station"
          onClick={onExportStation}
          startIcon={<FileSpreadsheet size={15} aria-hidden="true" className="text-success" />}
          title="เปิด Export Station เพื่อกรองและส่งออกไฟล์ Excel (.xlsx) จัดระเบียบตาราง / Open Export Station"
          sx={{ textTransform: 'none', borderColor: 'divider' }}
        >
          Export Station
        </Button>
        {/* a disabled button gets no hover events: the span carries the reason as its tooltip */}
        <span title={addTitle} className={blocked ? 'cursor-not-allowed' : undefined}>
          <Button
            id="new-entry-btn"
            size="small"
            variant="contained"
            color="success"
            disableElevation
            onClick={onAddBoard}
            disabled={blocked}
            aria-disabled={blocked ? 'true' : 'false'}
            title={addTitle}
            startIcon={<Plus size={15} aria-hidden="true" />}
            sx={{ textTransform: 'none', fontWeight: 600 }}
          >
            เพิ่มบอร์ด / Add Board
          </Button>
        </span>
      </div>
    </div>
  );
}
