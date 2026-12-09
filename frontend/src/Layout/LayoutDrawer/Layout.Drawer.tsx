import { useEffect, useMemo, useState, type ReactNode } from "react";
import { BrowserRouter } from "react-router-dom";
import { ThemeProvider } from "next-themes";
import {
  ThemeProvider as MuiThemeProvider,
  createTheme,
} from "@mui/material/styles";
import { getThemeColors, observeThemeChanges } from "@/themeUtils";
import { THEME_STORAGE_KEY, DEFAULT_THEME } from "@/components/Theme/themeStorage";
import Drawer from "./Drawer";
import { MUI_FONT_FAMILY, muiModeFor } from "./muiTheme";
import AppBar from "./AppBar";

// App slots: the app plugs its own parts into the template here.
//  - providers: wraps everything inside the Router (drawer, app bar, page,
//    overlay), so the app's contexts can use useLocation and the app bar
//    can read them.
//  - appBarActions: right side of the app bar, before search/theme.
//  - overlay: rendered outside the main content area (modals, ...).
interface LayoutDrawerProps {
  children?: ReactNode;
  basename?: string;
  providers?: (children: ReactNode) => ReactNode;
  appBarActions?: ReactNode;
  overlay?: ReactNode;
}

// MUI follows the active daisyUI theme: its palette is rebuilt from the
// daisyUI CSS variables whenever <html data-theme> changes.
const useDaisyMuiTheme = () => {
  const [themeColors, setThemeColors] = useState<Record<string, string | null>>({});

  useEffect(() => {
    const update = () => setThemeColors(getThemeColors());
    update();
    const ob = observeThemeChanges(update);
    return () => ob.disconnect();
  }, []);

  return useMemo(
    () =>
      createTheme({
        breakpoints: { values: { xs: 375, sm: 534, md: 640, lg: 1072, xl: 1520 } },
        typography: { fontFamily: MUI_FONT_FAMILY },
        palette: {
          mode: muiModeFor(themeColors["base-100"]),
          primary: { main: themeColors["primary"] || "#007bff" },
          secondary: { main: themeColors["secondary"] || "#6c757d" },
          error: { main: themeColors["error"] || "#dc3545" },
          warning: { main: themeColors["warning"] || "#ffc107" },
          info: { main: themeColors["info"] || "#17a2b8" },
          success: { main: themeColors["success"] || "#28a745" },
          background: {
            default: themeColors["base-100"] || "#ffffff",
            paper: themeColors["base-100"] || "#f5f5f5",
          },
          text: {
            primary: themeColors["base-content"] || "#212529",
            secondary: themeColors["base-content"] || "#212529",
          },
        },
        components: {
          MuiPaper: {
            styleOverrides: {
              root: {
                border: `1px solid ${themeColors["base-300"] || "#e5e7eb"}`,
              },
            },
          },
          MuiSvgIcon: {
            styleOverrides: {
              root: { color: themeColors["primary"] || "inherit" },
            },
          },
        },
      }),
    [themeColors]
  );
};

// The drawer starts open on wide screens (lg breakpoint and up) and closed
// on narrow ones; always open where matchMedia is missing (old test envs).
const startsOpen = (): boolean =>
  typeof window === "undefined" || typeof window.matchMedia !== "function"
    ? true
    : window.matchMedia("(min-width: 1072px)").matches;

const LayoutDrawerContent = ({
  children,
  appBarActions,
  overlay,
}: Pick<LayoutDrawerProps, "children" | "appBarActions" | "overlay">) => {
  const [isOpen, setIsOpen] = useState(startsOpen);
  const toggleDrawer = () => setIsOpen((prev) => !prev);

  return (
    <>
      <div className="flex h-screen overflow-hidden">
        {/* Drawer */}
        <Drawer isOpen={isOpen} toggleDrawer={toggleDrawer} />
        {/* Main Content — min-w-0: a flex item is otherwise at least as wide as
            its content, so a wide table pushed the page off screen and squeezed the drawer */}
        <div className="flex-1 min-w-0 flex flex-col">
          <AppBar actions={appBarActions} />
          <main data-testid="app-main" className="flex-1 min-w-0 overflow-auto p-4 bg-base-200/30">
            {children}
          </main>
        </div>
      </div>
      {overlay}
    </>
  );
};

const MuiThemeBridge = ({ children }: { children?: ReactNode }) => {
  const theme = useDaisyMuiTheme();
  return <MuiThemeProvider theme={theme}>{children}</MuiThemeProvider>;
};

const noProviders = (children: ReactNode) => children;

const LayoutDrawer = ({
  children,
  basename,
  providers = noProviders,
  appBarActions,
  overlay,
}: LayoutDrawerProps) => (
  // storageKey/defaultTheme: also used by the pre-paint script in
  // layouts/SmfLayout.astro (see components/Theme/themeStorage.ts).
  <ThemeProvider attribute="data-theme" storageKey={THEME_STORAGE_KEY} defaultTheme={DEFAULT_THEME}>
    <MuiThemeBridge>
      <BrowserRouter basename={basename}>
        {providers(
          <LayoutDrawerContent appBarActions={appBarActions} overlay={overlay}>
            {children}
          </LayoutDrawerContent>,
        )}
      </BrowserRouter>
    </MuiThemeBridge>
  </ThemeProvider>
);

export default LayoutDrawer;
