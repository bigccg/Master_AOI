// Theme persistence shared by next-themes' ThemeProvider
// (Layout/LayoutDrawer/Layout.Drawer.tsx) and the inline pre-paint script in
// layouts/SmfLayout.astro — that script can't import, so it repeats these
// values; themeStorage.test.ts checks they match.
//
// Per-app key: apps on the same host (localhost/master_aoi,
// localhost/aoi_react, ...) share localStorage, so a bare "theme" key would
// carry one app's theme into the other.
export const THEME_STORAGE_KEY = "master_aoi-theme";
export const DEFAULT_THEME = "light";
