// Pieces of the MUI theme that Layout.Drawer builds from the daisyUI theme.

// MUI sets its own font on its components (e.g. the DataGrid root), so it
// needs the full stack: Inter, then Prompt for Thai text (loaded by the app's
// CSS; harmless if absent), then the generic family — unquoted, or it is a
// font named "sans-serif" rather than the generic one.
export const MUI_FONT_FAMILY = "'Inter Variable', 'Prompt', sans-serif";

// MUI palette mode for a daisyUI base-100 colour ("#rrggbb", as returned by
// themeUtils.getThemeColors): dark when it is dark, so MUI's own greys
// (dividers, checkboxes, icons, pagination) match dark daisyUI themes.
// Dark below luma 135.
export const muiModeFor = (hex: string | null | undefined): "light" | "dark" => {
  if (!hex || !/^#[0-9a-f]{6}/i.test(hex)) return "light";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 135 ? "dark" : "light";
};
