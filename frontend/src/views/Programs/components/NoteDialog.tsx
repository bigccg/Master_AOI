// Remark editor: AOI table.js edit-note, which asks with prompt(`แก้ไขหมายเหตุ
// สำหรับ <model> (<side>):`, oldNote). Here an MUI Dialog with the same
// question; saving sends the trimmed text (nothing is sent when unchanged —
// useProgramsState.saveNote).
import { useEffect, useState } from 'react';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import TextField from '@mui/material/TextField';
import type { ProgramRow } from '@/aoi/types';

type Props = { row: ProgramRow | null; onSave: (note: string) => void; onClose: () => void };

export default function NoteDialog({ row, onSave, onClose }: Props) {
  const [value, setValue] = useState('');
  useEffect(() => {
    if (row) setValue(row.note || '');
  }, [row]);

  const save = () => {
    onSave(value);
    onClose();
  };

  return (
    <Dialog open={row !== null} onClose={onClose} maxWidth="sm" fullWidth aria-labelledby="prog-note-title">
      {row ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <DialogTitle id="prog-note-title" sx={{ fontSize: 15 }}>
            {`แก้ไขหมายเหตุสำหรับ ${row.product_model} (${row.side}):`}
          </DialogTitle>
          <DialogContent>
            <TextField autoFocus fullWidth size="small" value={value} onChange={(e) => setValue(e.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button color="inherit" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button type="submit" variant="contained">
              บันทึก
            </Button>
          </DialogActions>
        </form>
      ) : null}
    </Dialog>
  );
}
