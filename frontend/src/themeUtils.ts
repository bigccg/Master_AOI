import { oklch, formatHex } from 'culori';

export type ThemeColorKey =
  | 'primary'
  | 'primary-content'
  | 'secondary'
  | 'secondary-content'
  | 'accent'
  | 'accent-content'
  | 'neutral'
  | 'neutral-content'
  | 'base-100'
  | 'base-200'
  | 'base-300'
  | 'base-content'
  | 'info'
  | 'info-content'
  | 'success'
  | 'success-content'
  | 'warning'
  | 'warning-content'
  | 'error'
  | 'error-content';

const COLOR_VARIABLES: readonly ThemeColorKey[] = [
  'primary',
  'primary-content',
  'secondary',
  'secondary-content',
  'accent',
  'accent-content',
  'neutral',
  'neutral-content',
  'base-100',
  'base-200',
  'base-300',
  'base-content',
  'info',
  'info-content',
  'success',
  'success-content',
  'warning',
  'warning-content',
  'error',
  'error-content',
];

const oklchToHex = (oklchColor: string): string | null => {
  try {
    const parsed = oklch(oklchColor);
    if (!parsed) return null;
    return formatHex(parsed) ?? null;
  } catch {
    return null;
  }
};

/** Reads current DaisyUI v5 theme CSS variables as hex strings (null when absent). */
export const getThemeColors = (): Record<ThemeColorKey, string | null> => {
  const colors = COLOR_VARIABLES.reduce(
    (acc, key) => {
      acc[key] = null;
      return acc;
    },
    {} as Record<ThemeColorKey, string | null>,
  );

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return colors;
  }

  const style = getComputedStyle(document.documentElement);
  for (const key of COLOR_VARIABLES) {
    const raw = style.getPropertyValue(`--color-${key}`).trim();
    colors[key] = raw ? oklchToHex(raw) : null;
  }
  return colors;
};

/** Subscribes to `data-theme` attribute changes on `<html>`. */
export const observeThemeChanges = (callback: () => void = () => {}): MutationObserver => {
  const observer = new MutationObserver(callback);
  if (typeof document !== 'undefined') {
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  }
  return observer;
};
