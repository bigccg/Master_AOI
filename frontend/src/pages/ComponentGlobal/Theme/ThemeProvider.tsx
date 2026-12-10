import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_THEME, THEME_STORAGE_KEY, ThemeContext } from "./ThemeContext";

/**
 * Client-only theme provider: stores the theme in localStorage and sets
 * <html data-theme="..."> (daisyUI). The initial value is applied before
 * React loads by the inline script in index.html, so there is no flash.
 */
type Props = {
  children: ReactNode;
  themes: readonly string[];
  defaultTheme?: string;
};

function readStoredTheme(themes: readonly string[], fallback: string) {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    if (stored && themes.includes(stored)) return stored;
  } catch {
    /* storage blocked — use fallback */
  }
  return fallback;
}

export function ThemeProvider({ children, themes, defaultTheme = DEFAULT_THEME }: Props) {
  const [theme, setThemeState] = useState(() => readStoredTheme(themes, defaultTheme));

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  // Keep tabs in sync when the theme changes in another tab.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === THEME_STORAGE_KEY) setThemeState(readStoredTheme(themes, defaultTheme));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [themes, defaultTheme]);

  const setTheme = useCallback((next: string) => {
    setThemeState(next);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }, []);

  const value = useMemo(() => ({ theme, setTheme, themes }), [theme, setTheme, themes]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}
