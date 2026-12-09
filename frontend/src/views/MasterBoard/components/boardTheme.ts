// Status colours of the Master Board (rack cells, Defect Matrix bars, legends),
// taken from the MUI theme — which Layout.Drawer builds from the active daisyUI
// theme — so light and dark themes recolour the charts too.
//   G = success, D = error, G+D = warning, Bare = info, Bad Mark = secondary,
//   empty shelf = a faint tint of the text colour.
import { useMemo } from 'react';
import { alpha, useTheme, type Theme } from '@mui/material/styles';

export type SlotStatus = 'G' | 'D' | 'GD' | 'Bare' | 'Bad Mark' | 'empty' | string;

export type StatusColor = { fill: string; text: string };

function statusColors(t: Theme) {
  const p = t.palette;
  const table: Record<string, StatusColor> = {
    G: { fill: p.success.main, text: p.success.contrastText },
    D: { fill: p.error.main, text: p.error.contrastText },
    GD: { fill: p.warning.main, text: p.warning.contrastText },
    Bare: { fill: p.info.main, text: p.info.contrastText },
    'Bad Mark': { fill: p.secondary.main, text: p.secondary.contrastText },
    empty: { fill: alpha(p.text.primary, 0.07), text: alpha(p.text.primary, 0.5) },
  };
  // an occupied shelf whose status is unknown
  const other: StatusColor = { fill: p.grey[600], text: p.getContrastText(p.grey[600]) };
  return {
    of: (status: SlotStatus): StatusColor => table[status] ?? other,
    outline: p.text.primary,
    divider: p.divider,
    muted: p.text.secondary,
  };
}

// same object for the same theme, so memoized charts do not redraw on every page render
export function useStatusColors() {
  const t = useTheme();
  return useMemo(() => statusColors(t), [t]);
}

export const STATUS_LABEL: Record<string, string> = { G: 'G', D: 'D', GD: 'G+D' };
