// Table cell renderers, after AOI assets/js/components/data-table/cells.js
// (shared by the data table and the Defect Matrix, as in AOI). MUI Chips in
// theme colours: shelf = info, G = success, D = error, G+D = warning, OK = success.
import Chip from '@mui/material/Chip';
import CircularProgress from '@mui/material/CircularProgress';

export const CellText = ({ v }: { v: unknown }) => (
  <span className="truncate" title={String(v ?? '')}>
    {String(v ?? '')}
  </span>
);

const chipSx = { fontWeight: 600, height: 22, '& .MuiChip-label': { px: 1 } } as const;

export const CellShelf = ({ v }: { v: unknown }) => (
  <Chip
    size="small"
    variant="outlined"
    color="info"
    label={String(v ?? '')}
    sx={{ ...chipSx, fontFamily: '"JetBrains Mono", ui-monospace, monospace' }}
  />
);

const STATUS_COLOR: Record<string, 'success' | 'error' | 'warning'> = { G: 'success', D: 'error', GD: 'warning' };

export function CellStatus({ v }: { v: string }) {
  const color = STATUS_COLOR[v];
  if (!color) return <span>-</span>;
  return <Chip size="small" color={color} label={v === 'GD' ? 'G+D' : v} sx={{ ...chipSx, minWidth: 34 }} />;
}

export function CellPcs({ v }: { v: string | null | undefined }) {
  if (v === null || v === undefined || v === '') return <span>-</span>;
  if (String(v).toUpperCase() === 'OK') {
    return <Chip size="small" variant="outlined" color="success" label="OK" sx={chipSx} />;
  }
  return <CellText v={v} />;
}

// loading state of the table and the Defect Matrix
export const Spinner = () => <CircularProgress size={22} aria-hidden="true" />;
