import { createContext, useContext } from "react";

export const THEME_STORAGE_KEY = "theme";
export const DEFAULT_THEME = "calm-day";

export type ThemeContextValue = {
  theme: string;
  setTheme: (theme: string) => void;
  themes: readonly string[];
};

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
