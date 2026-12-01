/**
 * Resolves the Apache/Vite subdirectory prefix from a browser pathname.
 * Examples:
 * - "/aoi-web-php/programs.html" -> "/aoi-web-php"
 * - "/index.html" -> ""
 */
export const resolveAppBase = (pathname: string): string => {
  if (!pathname || pathname === '/') return '';
  return pathname.replace(/\/[^/]*$/, '');
};

/** Active mount base derived from the current browser pathname (empty under SSR). */
export const APP_BASE: string =
  typeof window === 'undefined' ? '' : resolveAppBase(window.location.pathname);

/** Builds an app-relative URL preserving any Apache mount prefix without duplicate slashes. */
export const appUrl = (path: string, base: string = APP_BASE): string => {
  const cleanBase = base.replace(/\/+$/, '');
  const cleanPath = path.replace(/^\/+/, '');
  return cleanBase ? `${cleanBase}/${cleanPath}` : `/${cleanPath}`;
};
