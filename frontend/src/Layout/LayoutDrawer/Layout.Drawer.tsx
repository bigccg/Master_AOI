import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from 'next-themes';
import { ThemeProvider as MuiThemeProvider, createTheme } from '@mui/material/styles';
import { BootstrapProvider } from '@/context/BootstrapContext';
import { HeaderActionsProvider, useHeaderActions } from '@/context/HeaderActionsContext';
import AdminLoginModal from '@/components/common/AdminLoginModal';
import { getThemeColors, observeThemeChanges } from '@/themeUtils';
import Drawer from './Drawer';
import AppBar from './AppBar';

interface LayoutDrawerProps {
  children?: React.ReactNode;
  basename?: string;
}

function isDarkHex(hex: string | null): boolean {
  if (!hex || !hex.startsWith('#') || hex.length < 7) return false;
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 135;
}

const MuiThemeBridge: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [colors, setColors] = useState(() => getThemeColors());

  useEffect(() => {
    const sync = () => setColors(getThemeColors());
    sync();
    const obs = observeThemeChanges(sync);
    return () => obs.disconnect();
  }, []);

  const muiTheme = useMemo(() => {
    const base100 = colors['base-100'] || '#ffffff';
    const dark = isDarkHex(base100);
    return createTheme({
      breakpoints: { values: { xs: 375, sm: 534, md: 640, lg: 1072, xl: 1520 } },
      palette: {
        mode: dark ? 'dark' : 'light',
        primary: { main: colors.primary || '#16a34a' },
        secondary: { main: colors.secondary || '#64748b' },
        error: { main: colors.error || '#ef4444' },
        warning: { main: colors.warning || '#f59e0b' },
        info: { main: colors.info || '#0ea5e9' },
        success: { main: colors.success || '#22c55e' },
        background: {
          default: base100,
          paper: colors['base-100'] || '#ffffff',
        },
        text: {
          primary: colors['base-content'] || (dark ? '#f1f5f9' : '#1e293b'),
        },
      },
      typography: {
        fontFamily: "'Inter Variable', 'Prompt', sans-serif",
      },
      components: {
        MuiPaper: {
          styleOverrides: {
            root: { backgroundImage: 'none' },
          },
        },
      },
    });
  }, [colors]);

  return <MuiThemeProvider theme={muiTheme}>{children}</MuiThemeProvider>;
};

const LayoutDrawerContent: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const [isOpen, setIsOpen] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1072px)').matches
      : true,
  );
  const { adminModalOpen, closeAdminModal } = useHeaderActions();
  const rootRef = useRef<HTMLDivElement>(null);
  const animTimer = useRef<number | undefined>(undefined);

  const markAnimating = () => {
    const root = rootRef.current;
    if (!root) return;
    root.setAttribute('data-dw-anim', '');
    window.clearTimeout(animTimer.current);
    animTimer.current = window.setTimeout(() => root.removeAttribute('data-dw-anim'), 1100);
  };

  const toggleDrawer = () => {
    markAnimating();
    setIsOpen((prev) => !prev);
  };

  useEffect(() => () => window.clearTimeout(animTimer.current), []);

  return (
    <div
      ref={rootRef}
      className={`dw-root relative flex h-screen overflow-hidden bg-base-200 text-base-content font-sans ${
        isOpen ? '' : 'dw-collapsed'
      }`}
    >
      <Drawer isOpen={isOpen} toggleDrawer={toggleDrawer} />

      <div
        className={`relative flex-1 flex flex-col min-w-0 h-full overflow-hidden bg-base-100 transition-[margin] duration-[460ms] ease-[cubic-bezier(0.16,1,0.3,1)] print:ml-0 ${
          isOpen ? 'ml-[17rem]' : 'ml-20'
        }`}
      >
        <AppBar />
        <main className="flex-1 overflow-auto p-4 bg-base-200/30">
          {children}
        </main>
      </div>

      <AdminLoginModal open={adminModalOpen} onClose={closeAdminModal} />
    </div>
  );
};

const LayoutDrawer: React.FC<LayoutDrawerProps> = ({ children, basename }) => {
  return (
    <ThemeProvider attribute="data-theme" defaultTheme="calm-day">
      <MuiThemeBridge>
        <BootstrapProvider>
          <HeaderActionsProvider>
            <BrowserRouter basename={basename}>
              <LayoutDrawerContent>{children}</LayoutDrawerContent>
            </BrowserRouter>
          </HeaderActionsProvider>
        </BootstrapProvider>
      </MuiThemeBridge>
    </ThemeProvider>
  );
};

export default LayoutDrawer;
